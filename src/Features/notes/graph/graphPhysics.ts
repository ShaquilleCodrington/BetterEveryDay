// ======================================================
// graphPhysics.ts               (added 2026-11-29)
// ------------------------------------------------------
// The graph's starting physics. Every number to tune is in
// PHYSICS. The simulation itself is d3-force, which comes
// with react-force-graph.
// ======================================================

export const PHYSICS = {
    // How hard nodes push apart (more negative = harder),
    // and how far that push reaches.
    repel: -180,
    repelRange: 450,

    // The resting length of each kind of line. Subnodes sit
    // closest to their parents.
    length: { child: 55, related: 90, backlink: 120 },

    // The pull toward the middle, so unconnected groups
    // don't drift away.
    gravity: 0.06,

    // The closest two node centers can sit.
    spacing: 26,

    // Friction (0-1): higher settles sooner with less swing.
    damping: 0.3,

    // How fast the layout cools and stops (higher = sooner).
    cooling: 0.02,

    // 2026-12-16: the fastest a node may move in one step, so dragging
    // one far away doesn't fling the others around the screen.
    maxSpeed: 14,
};

export interface Moving {
    x?: number;
    y?: number;
    vx?: number;
    vy?: number;
}

// A d3 force that pulls every node toward the middle.
export function gravityForce(strength: number) {
    let nodes: Moving[] = [];

    const force = (alpha: number) => {
        for (const node of nodes) {
            node.vx = (node.vx ?? 0) - (node.x ?? 0) * strength * alpha;
            node.vy = (node.vy ?? 0) - (node.y ?? 0) * strength * alpha;
        }
    };

    force.initialize = (all: Moving[]) => { nodes = all; };
    return force;
}

// A d3 force that keeps two nodes from sitting on top of each other.
export function spacingForce(distance: number) {
    let nodes: Moving[] = [];

    const force = () => {
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = nodes[i];
                const b = nodes[j];
                const dx = (b.x ?? 0) - (a.x ?? 0) || 0.01;
                const dy = (b.y ?? 0) - (a.y ?? 0);
                const gap = Math.hypot(dx, dy);

                if (gap >= distance) continue;

                const push = (distance - gap) / gap * 0.25;
                a.vx = (a.vx ?? 0) - dx * push;
                a.vy = (a.vy ?? 0) - dy * push;
                b.vx = (b.vx ?? 0) + dx * push;
                b.vy = (b.vy ?? 0) + dy * push;
            }
        }
    };

    force.initialize = (all: Moving[]) => { nodes = all; };
    return force;
}
// 2026-12-16 (Shaq): a d3 force that caps how fast any node moves, so a
// node dragged far away doesn't send the rest flying.
export function calmForce(maxSpeed: number) {
    let nodes: Moving[] = [];

    const force = () => {
        for (const node of nodes) {
            const speed = Math.hypot(node.vx ?? 0, node.vy ?? 0);
            if (speed <= maxSpeed) continue;
            node.vx = (node.vx ?? 0) / speed * maxSpeed;
            node.vy = (node.vy ?? 0) / speed * maxSpeed;
        }
    };

    force.initialize = (all: Moving[]) => { nodes = all; };
    return force;
}
