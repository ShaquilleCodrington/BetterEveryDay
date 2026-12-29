# 2026-12-29 (Shaq): crown, stem and side buttons (crown/pusher/stem.webp) in the
# same metal as the case. Run from this folder: python3 render-parts.py
import math, numpy as np
from PIL import Image
from scipy import ndimage as nd
def shade(H, alpha, gold=0.0):
    gy, gx = np.gradient(nd.gaussian_filter(H, 0.7))
    nx, ny, nz = -gx, -gy, np.ones_like(gx)
    n = np.sqrt(nx*nx+ny*ny+nz*nz); nx/=n; ny/=n; nz/=n
    rx, ry, rz = 2*nz*nx, 2*nz*ny, 2*nz*nz-1
    def lobe(dx,dy,dz,p):
        l=math.sqrt(dx*dx+dy*dy+dz*dz); return np.clip(rx*dx/l+ry*dy/l+rz*dz/l,0,1)**p
    env = 0.5+0.28*np.clip(-ry,-1,1)+0.95*lobe(-0.55,-0.6,0.58,6)+0.9*lobe(-0.45,-0.5,0.74,60)+0.25*lobe(0.6,0.55,0.58,10)
    ao = np.clip(1-0.9*(nd.gaussian_filter(H, 4)-H)/12, 0.4, 1)
    env = env*ao*1.25
    c = np.array([0.80,0.82,0.88])*(1-gold)+np.array([0.95,0.70,0.30])*gold
    col = c.reshape(3,1,1)*env
    col = col + np.clip(env-1,0,None)*np.array([1,.95,.85]).reshape(3,1,1)*0.6
    col = np.clip(col,0,1)
    return Image.fromarray((np.concatenate([col, alpha[None]],0).transpose(1,2,0)*255).astype(np.uint8),"RGBA")
def ribbed(w, h, pitch, depth, name, round_top=True):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = (xx+0.5)/w*2-1                       # -1..1 across the cylinder
    cyl = np.sqrt(np.clip(1-u*u, 0, 1))*w*0.35
    ph = (xx/pitch) % 1.0
    rib = np.sqrt(np.clip(1-(2*ph-1)**2,0,1))*depth
    v = (yy+0.5)/h
    ends = np.clip(np.minimum(v, 1-v)/0.18, 0, 1)   # soften top and bottom edges
    Hh = (cyl + rib*np.sqrt(np.clip(1-u*u,0,1)))*np.sqrt(ends)
    alpha = np.ones((h,w), np.float32)
    shade(Hh, alpha).save(f"./{name}.webp", quality=88)
ribbed(132, 72, 7.5, 3.2, "crown")
ribbed(104, 80, 9, 3.0, "pusher")
# the stem: a plain polished cylinder
yy, xx = np.mgrid[0:56, 0:48].astype(np.float32)
u=(xx+0.5)/48*2-1; Hs=np.sqrt(np.clip(1-u*u,0,1))*20
shade(Hs, np.ones((56,48),np.float32)).save("./stem.webp", quality=88)
print("ok")
