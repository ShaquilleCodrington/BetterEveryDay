# 2026-12-29 (Shaq): renders the timer case engraving (case.webp) as real relief:
# a height map of the flowers, acanthus leaves, stems and gold rings, lit once as
# polished metal. Run: python3 render-case.py 2400 big.png, then resize to 1600
# and save as case.webp (quality 82). Needs numpy, scipy, pillow.
import math, re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

S = int(sys.argv[1]) if len(sys.argv) > 1 else 2400
OUT = sys.argv[2] if len(sys.argv) > 2 else "big.png"
k = S / 200.0
C = 100.0
SEG = 12; R_MID = 89.8; SEG_LEN = R_MID * math.pi * 2 / SEG
rng = np.random.default_rng(7)

def at(deg, r):
    a = (deg - 90) * math.pi / 180
    return (C + r * math.cos(a), C + r * math.sin(a))
toDeg = lambda u: u / R_MID * 180 / math.pi
def band(a, u, v): return at(a + toDeg(u), R_MID + v)
def cubic(p0, p1, p2, p3, n=40):
    out = []
    for i in range(n + 1):
        t = i / n; m = 1 - t
        out.append((m*m*m*p0[0] + 3*m*m*t*p1[0] + 3*m*t*t*p2[0] + t*t*t*p3[0],
                    m*m*m*p0[1] + 3*m*m*t*p1[1] + 3*m*t*t*p2[1] + t*t*t*p3[1]))
    return out
def parse(d):
    nums = [float(x) for x in re.findall(r"-?\d*\.?\d+", d)]
    cmds = re.findall(r"[MC]", d)
    pts = []; i = 0; cur = None
    for c in cmds:
        if c == "M": cur = (nums[i], nums[i+1]); i += 2; pts.append(cur)
        else:
            p1 = (nums[i], nums[i+1]); p2 = (nums[i+2], nums[i+3]); p3 = (nums[i+4], nums[i+5]); i += 6
            pts += cubic(cur, p1, p2, p3, 16)[1:]; cur = p3
    return pts

ACANTHUS = parse("M 0 0 C 1 -2 2 -4.6 3.8 -4.4 C 4.6 -4.3 4.4 -3.4 5 -3.3 C 5.8 -5 7.6 -5.4 8.4 -4.2 C 8.8 -3.6 8.2 -3.1 8.9 -2.9 C 10.4 -3.2 11.4 -1.6 10.4 -0.6 C 9.8 0 8.9 -0.4 9.2 -1.1 C 7.8 -0.4 6 0 4.4 -0.2 C 2.8 -0.4 1.4 0.6 0 0")
MIDRIB = parse("M 0.6 -0.2 C 3 -1.2 6.4 -1.6 9.2 -1.1")
LOBES = [parse("M 3.9 -1.3 C 4.1 -2.2 4.3 -2.9 4.6 -3.4"), parse("M 7.3 -1.5 C 7.6 -2.4 8 -3.1 8.5 -3.6"),
         parse("M 2.2 -0.9 C 2.4 -1.6 2.6 -2.3 3.0 -2.9")]
PETAL = parse("M 0 -0.6 C -2.3 -1.4 -2.1 -4.6 0 -4.7 C 2.1 -4.6 2.3 -1.4 0 -0.6")

H = np.zeros((S, S), np.float32)        # height, px
GOLD = np.zeros((S, S), np.float32)     # 1 = gold, 0 = silver
SHINE = np.ones((S, S), np.float32)     # 1 = polished, lower = matte

def xf(pts, x, y, rot, sx, sy):
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    return [(x + (px*sx)*c - (py*sy)*s, y + (px*sx)*s + (py*sy)*c) for px, py in pts]

def window(pts, pad):
    xs = [p[0]*k for p in pts]; ys = [p[1]*k for p in pts]
    x0 = max(int(min(xs) - pad), 0); y0 = max(int(min(ys) - pad), 0)
    x1 = min(int(max(xs) + pad) + 1, S); y1 = min(int(max(ys) + pad) + 1, S)
    return x0, y0, x1, y1

def raster(pts, win, poly=True, width=1):
    x0, y0, x1, y1 = win
    im = Image.new("L", (x1 - x0, y1 - y0), 0); d = ImageDraw.Draw(im)
    q = [(p[0]*k - x0, p[1]*k - y0) for p in pts]
    if poly: d.polygon(q, fill=255)
    else: d.line(q, fill=255, width=width, joint="curve")
    return np.asarray(im) > 127

def dist_to(mask_line):
    return nd.distance_transform_edt(~mask_line)

# ---- stems and coils: tubes that taper ----
def tube(pts, r0, r1, gold=1.0, lift=0.0):
    pts_px = [(p[0]*k, p[1]*k) for p in pts]
    n = len(pts_px)
    # resample to ~1px steps
    acc = [pts_px[0]]
    for i in range(1, n):
        a, b = pts_px[i-1], pts_px[i]
        L = math.hypot(b[0]-a[0], b[1]-a[1]); m = max(int(L), 1)
        for j in range(1, m+1): acc.append((a[0]+(b[0]-a[0])*j/m, a[1]+(b[1]-a[1])*j/m))
    N = len(acc)
    for i, (cx, cy) in enumerate(acc):
        t = i / max(N-1, 1)
        r = (r0 + (r1 - r0) * t) * k
        x0, y0 = int(cx - r - 2), int(cy - r - 2); x1, y1 = int(cx + r + 3), int(cy + r + 3)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        d2 = (xx - cx)**2 + (yy - cy)**2
        hh = np.sqrt(np.clip(r*r - d2, 0, None)) * 0.8 + lift * k
        hh = np.where(d2 < r*r, hh, 0)
        sub = H[y0:y1, x0:x1]
        upd = hh > sub
        sub[upd] = hh[upd]; GOLD[y0:y1, x0:x1][upd] = gold

def smooth(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t*t*(3 - 2*t)

# ---- acanthus leaf: dished blade, raised rim, midrib, lobe grooves, curled tip ----
def leaf(x, y, rot, sx, sy):
    pts = xf(ACANTHUS, x, y, rot, sx, sy)
    win = window(pts, 6); x0, y0, x1, y1 = win
    m = raster(pts, win)
    d = nd.distance_transform_edt(m) / k / abs(sx)        # in leaf units
    rib = dist_to(raster(xf(MIDRIB, x, y, rot, sx, sy), win, False, 2)) / k / abs(sx)
    lob = np.full(m.shape, 99.0)
    for L in LOBES: lob = np.minimum(lob, dist_to(raster(xf(L, x, y, rot, sx, sy), win, False, 2)) / k / abs(sx))
    tipx, tipy = xf([(9.7, -1.0)], x, y, rot, sx, sy)[0]
    yy, xx = np.mgrid[y0:y1, x0:x1]
    tip = np.exp(-(((xx - tipx*k)**2 + (yy - tipy*k)**2) / (1.4*k*abs(sx))**2))
    base = np.exp(-(((xx - x*k)**2 + (yy - y*k)**2) / (2.2*k*abs(sx))**2))
    edge = smooth(d, 0, 0.55)                               # rounded edge
    dish = smooth(d, 0.35, 1.3) * 0.32                      # hollow inside the rim
    h = (0.62 * edge - dish + 0.42 * np.exp(-(rib/0.32)**2) - 0.24 * np.exp(-(lob/0.22)**2)
         + 0.55 * tip + 0.25 * base) * (0.75 + 0.25 * (1 - tip))
    h = h * abs(sx) * k * 0.95 + 0.25 * k
    h = np.where(m, h, 0)
    sub = H[y0:y1, x0:x1]; upd = m & (h > sub)
    sub[upd] = h[upd]
    # gold along the rim, fading softly into silver
    g = 1 - smooth(d, 0.12, 0.42)
    GOLD[y0:y1, x0:x1][upd] = g[upd]

# ---- flower: five cupped petals that overlap, centre bead with seeds ----
def flower(x, y, rot, scale):
    for i, r in enumerate([0, 72, 144, 216, 288]):
        pts = xf(PETAL, 0, 0, r, 1, 1)
        pts = xf(pts, x, y, rot, scale, scale)
        win = window(pts, 5); x0, y0, x1, y1 = win
        m = raster(pts, win)
        d = nd.distance_transform_edt(m) / k / scale
        yy, xx = np.mgrid[y0:y1, x0:x1]
        rad = np.hypot(xx - x*k, yy - y*k) / k / scale          # 0 at centre .. 4.7 at tip
        # axis groove
        a = math.radians(rot + r - 90)
        ax, ay = math.cos(a), math.sin(a)
        side = np.abs(-(xx - x*k)*ay + (yy - y*k)*ax) / k / scale
        cup = 0.25 + 0.55 * smooth(rad, 0.6, 4.2) - 0.25 * smooth(rad, 3.9, 4.7)  # rises toward the tip, rolls over
        h = (0.55 * smooth(d, 0, 0.5) + cup - 0.16 * np.exp(-(side/0.35)**2) * smooth(rad, 1.2, 3.8)) 
        h = h * scale * k * 0.8 + (0.3 + 0.08 * i) * k
        h = np.where(m, h, 0)
        sub = H[y0:y1, x0:x1]; upd = m & (h > sub)
        sub[upd] = h[upd]
        g = 1 - smooth(d, 0.1, 0.35)
        GOLD[y0:y1, x0:x1][upd] = g[upd]
    # centre bead
    R = 1.45 * scale * k
    cx, cy = x*k, y*k
    x0, y0, x1, y1 = int(cx-R-2), int(cy-R-2), int(cx+R+3), int(cy+R+3)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    d2 = (xx-cx)**2 + (yy-cy)**2
    h = np.sqrt(np.clip(R*R - d2, 0, None)) * 0.7 + 1.0 * scale * k
    # seeds: small bumps in a ring
    for j in range(7):
        b = 2*math.pi*j/7 + math.radians(rot)
        sx_, sy_ = cx + 0.8*R*math.cos(b), cy + 0.8*R*math.sin(b)
        h += 0.12*R*np.exp(-((xx-sx_)**2 + (yy-sy_)**2)/(0.22*R)**2)
    h = np.where(d2 < R*R, h, 0)
    sub = H[y0:y1, x0:x1]; upd = h > sub
    sub[upd] = h[upd]; GOLD[y0:y1, x0:x1][upd] = 1

# ---- build the band (same layout as v4/v5) ----
seg = 360 / SEG
leaves = []; flowers = []
for kk in range(SEG):
    a = kk * seg; s = 1 if kk % 2 == 0 else -1
    stem = cubic(band(a, 0, 0), band(a, SEG_LEN*0.33, -s*2.2), band(a, SEG_LEN*0.66, s*2.2), band(a, SEG_LEN, 0), 80)
    tube(stem, 0.95, 0.75)
    uc, vc = SEG_LEN*0.5, s*1.7; u0, v0 = SEG_LEN*0.36, 0
    r0 = math.hypot(u0-uc, v0-vc); th0 = math.atan2(v0-vc, u0-uc); turns = 1.6*math.pi*2
    coil = []
    for i in range(121):
        t = turns*i/120; r = r0*(1 - 0.8*t/turns); th = th0 - s*t
        coil.append(band(a, uc + r*math.cos(th), vc + r*math.sin(th)))
    tube(coil, 0.7, 0.32)
    for f in (0.3, 0.5):
        t = turns*f; r = r0*(1-0.8*t/turns); th = th0 - s*t
        p1 = band(a, uc + r*math.cos(th), vc + r*math.sin(th))
        p2 = band(a, uc + r*math.cos(th - s*0.1), vc + r*math.sin(th - s*0.1))
        cen = band(a, uc, vc)
        rot = math.degrees(math.atan2(p2[1]-p1[1], p2[0]-p1[0]))
        cross = (p2[0]-p1[0])*(cen[1]-p1[1]) - (p2[1]-p1[1])*(cen[0]-p1[0])
        sy = 1 if cross > 0 else -1
        leaves.append((p1[0], p1[1], rot, 0.55, 0.55*sy))
    def lf(u, v, side, size, tilt):
        x, y = band(a, u, v); leaves.append((x, y, a + toDeg(u) + tilt*side, size, size*side))
    lf(SEG_LEN*0.12, 0, -s, 1.25, -4); lf(SEG_LEN*0.5, -s*0.6, -s, 1.3, -2); lf(SEG_LEN*0.68, s*0.8, s, 1.1, -10)
    flowers.append((*at(a, R_MID), a))
for L in leaves: leaf(*L)
for (x, y, a) in flowers: flower(x, y, a, 1.35)

yy, xx = np.mgrid[0:S, 0:S]
rr = np.hypot(xx - S/2 + 0.5, yy - S/2 + 0.5) / k          # radius in units
th = (np.degrees(np.arctan2(yy - S/2 + 0.5, xx - S/2 + 0.5)) + 90) % 360

# ---- the ground: a sunken channel with soft punched matting ----
ground = (rr > 82.4) & (rr < 96.6)
noise = nd.gaussian_filter(rng.standard_normal((S, S)).astype(np.float32), 0.9 * k / 6)
chan = -0.35 * k * (smooth(rr, 82.4, 84.2) * (1 - smooth(rr, 94.8, 96.6)))
H += np.where(ground, chan + noise * 0.06 * k, 0) * (H < 0.2 * k)
SHINE = np.where(ground & (H < 0.25 * k), 0.55, SHINE)

# ---- outer ring: twisted rope ----
def ring_dome(r0, w):
    t = np.clip(1 - ((rr - r0) / (w/2))**2, 0, 1); return np.sqrt(t)
ro = (rr >= 96.4) & (rr <= 99.8)
phase = (th / 1.5 + (rr - 98.1) / 3.2 * 0.9) % 1.0
strand = np.sqrt(np.clip(1 - (2*phase - 1)**2, 0, 1))
hro = (0.55 * ring_dome(98.1, 3.4) + 0.45 * strand * ring_dome(98.1, 3.4)) * 1.4 * k + 0.2 * k
H = np.where(ro, np.maximum(H, hro), H); GOLD = np.where(ro, 1, GOLD); SHINE = np.where(ro, 1, SHINE)
# ---- inner ring: reeded ----
ri = (rr >= 79.7) & (rr <= 82.6)
ph2 = (th / 0.9) % 1.0
rib = np.sqrt(np.clip(1 - (2*ph2 - 1)**2, 0, 1))
hri = (0.6 * ring_dome(81.15, 2.9) + 0.4 * rib * ring_dome(81.15, 2.9)) * 1.2 * k + 0.2 * k
H = np.where(ri, np.maximum(H, hri), H); GOLD = np.where(ri, 1, GOLD); SHINE = np.where(ri, 1, SHINE)

alpha = ((rr >= 79.7) & (rr <= 99.8)).astype(np.float32)

# ---- light it as metal ----
Hs = nd.gaussian_filter(H, 0.6 * k / 12 * 1.0 + 0.4)
gy, gx = np.gradient(Hs)
nx, ny, nz = -gx, -gy, np.ones_like(gx)
n = np.sqrt(nx*nx + ny*ny + nz*nz); nx /= n; ny /= n; nz /= n
# reflection of the view direction (0,0,1)
rx, ry, rz = 2*nz*nx, 2*nz*ny, 2*nz*nz - 1
def lobe(dx, dy, dz, p):
    l = math.sqrt(dx*dx + dy*dy + dz*dz); dx, dy, dz = dx/l, dy/l, dz/l
    return np.clip(rx*dx + ry*dy + rz*dz, 0, 1) ** p
# a studio: big soft light top-left, sky above, dark floor below, small rim light bottom-right
env = (0.5 + 0.28 * np.clip(-ry, -1, 1)                    # brighter when reflecting upwards
       + 0.95 * lobe(-0.55, -0.6, 0.58, 6)                  # soft key
       + 0.9 * lobe(-0.45, -0.5, 0.74, 60)                  # its hot spot
       + 0.25 * lobe(0.6, 0.55, 0.58, 10))                  # rim
# matte ground: mostly soft diffuse light, a little reflection
Lx, Ly, Lz = -0.5, -0.55, 0.67
diff = np.clip(nx*Lx + ny*Ly + nz*Lz, 0, 1)
matte = 0.62 + 0.45 * diff + 0.15 * env
env = np.where(SHINE < 1, matte, env)
# cavities: darker where the surface sits below its surroundings
ao = np.clip(1 - 0.9 * (nd.gaussian_filter(H, 1.2 * k) - H) / k, 0.35, 1.0)
env = env * ao
silver = np.stack([0.80, 0.82, 0.88]).reshape(3, 1, 1)
gold_c = np.stack([0.95, 0.70, 0.30]).reshape(3, 1, 1)
G = nd.gaussian_filter(GOLD, 0.6)
col = (silver * (1 - G) + gold_c * G) * env
# highlights go toward white-gold / white rather than clipping to a colour
hot = np.clip(env - 1.0, 0, None)
col = col + hot * np.stack([1.0, 0.95, 0.85]).reshape(3, 1, 1) * 0.6
col = np.clip(col, 0, 1)
rgba = np.concatenate([col, alpha[None]], 0).transpose(1, 2, 0)
img = Image.fromarray((rgba * 255).astype(np.uint8), "RGBA")
img.save(OUT)
print("saved", OUT, img.size)
