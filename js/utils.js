/* =============================================
   UTILS.JS - Core utility functions
   ============================================= */

// ---- Constants ----
const TILE_SIZE = 32;
const MAP_WIDTH = 80;
const MAP_HEIGHT = 60;
const TILE_TYPES = {
    GRASS: 0,
    TREE: 1,
    DENSE_TREE: 2,
    WATER: 3,
    ROCK: 4,
    PATH: 5,
    CLEARING: 6,
    CAVE: 7,
    BUSH: 8,
    MUD: 9,
    BERRIES: 10,
    EXIT: 11
};

const DIRECTIONS = {
    N:  { x: 0, y: -1 },
    NE: { x: 1, y: -1 },
    E:  { x: 1, y: 0 },
    SE: { x: 1, y: 1 },
    S:  { x: 0, y: 1 },
    SW: { x: -1, y: 1 },
    W:  { x: -1, y: 0 },
    NW: { x: -1, y: -1 }
};

// ---- Random Helpers ----
function rand(min, max) {
    return Math.random() * (max - min) + min;
}

function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
}

function randChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function randChance(probability) {
    return Math.random() < probability;
}

function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function weightedChoice(items, weights) {
    const total = weights.reduce((s, w) => s + w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
    }
    return items[items.length - 1];
}

// ---- Math Helpers ----
function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function distance(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function manhattanDist(x1, y1, x2, y2) {
    return Math.abs(x2 - x1) + Math.abs(y2 - y1);
}

function angleBetween(x1, y1, x2, y2) {
    return Math.atan2(y2 - y1, x2 - x1);
}

function normalizeAngle(angle) {
    while (angle < -Math.PI) angle += 2 * Math.PI;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    return angle;
}

function isAngleInCone(angle, coneCenter, coneHalfWidth) {
    const diff = normalizeAngle(angle - coneCenter);
    return Math.abs(diff) <= coneHalfWidth;
}

// ---- Vector2 ----
class Vec2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }

    copy() { return new Vec2(this.x, this.y); }

    add(v) { return new Vec2(this.x + v.x, this.y + v.y); }
    sub(v) { return new Vec2(this.x - v.x, this.y - v.y); }
    mul(s) { return new Vec2(this.x * s, this.y * s); }

    length() { return Math.sqrt(this.x * this.x + this.y * this.y); }

    normalize() {
        const len = this.length();
        if (len === 0) return new Vec2(0, 0);
        return new Vec2(this.x / len, this.y / len);
    }

    distanceTo(v) {
        return distance(this.x, this.y, v.x, v.y);
    }

    angle() {
        return Math.atan2(this.y, this.x);
    }

    equals(v) {
        return this.x === v.x && this.y === v.y;
    }

    static fromAngle(angle) {
        return new Vec2(Math.cos(angle), Math.sin(angle));
    }
}

// ---- Simple Noise Function (Value Noise) ----
class SimpleNoise {
    constructor(seed = Math.random() * 65536) {
        this.perm = new Uint8Array(512);
        const p = new Uint8Array(256);
        // Generate permutation table
        for (let i = 0; i < 256; i++) p[i] = i;
        // Shuffle using seed
        let s = seed;
        for (let i = 255; i > 0; i--) {
            s = (s * 16807 + 0) % 2147483647;
            const j = s % (i + 1);
            [p[i], p[j]] = [p[j], p[i]];
        }
        for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    }

    _grad(hash, x, y) {
        const h = hash & 3;
        const u = h < 2 ? x : y;
        const v = h < 2 ? y : x;
        return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
    }

    _fade(t) {
        return t * t * t * (t * (t * 6 - 15) + 10);
    }

    noise2D(x, y) {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        const u = this._fade(xf);
        const v = this._fade(yf);

        const aa = this.perm[this.perm[X] + Y];
        const ab = this.perm[this.perm[X] + Y + 1];
        const ba = this.perm[this.perm[X + 1] + Y];
        const bb = this.perm[this.perm[X + 1] + Y + 1];

        const x1 = lerp(this._grad(aa, xf, yf), this._grad(ba, xf - 1, yf), u);
        const x2 = lerp(this._grad(ab, xf, yf - 1), this._grad(bb, xf - 1, yf - 1), u);

        return (lerp(x1, x2, v) + 1) / 2; // Normalize to 0-1
    }

    // Multi-octave noise
    fbm(x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
        let value = 0;
        let amplitude = 1;
        let frequency = 1;
        let maxValue = 0;

        for (let i = 0; i < octaves; i++) {
            value += this.noise2D(x * frequency, y * frequency) * amplitude;
            maxValue += amplitude;
            amplitude *= gain;
            frequency *= lacunarity;
        }

        return value / maxValue;
    }
}

// ---- Color Helpers ----
function hexToRgb(hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return { r, g, b };
}

function rgbToString(r, g, b, a = 1) {
    return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

function lerpColor(c1, c2, t) {
    return {
        r: lerp(c1.r, c2.r, t),
        g: lerp(c1.g, c2.g, t),
        b: lerp(c1.b, c2.b, t)
    };
}

// ---- Tile Helpers ----
function isWalkable(tileType) {
    return tileType !== TILE_TYPES.WATER &&
           tileType !== TILE_TYPES.ROCK &&
           tileType !== TILE_TYPES.DENSE_TREE;
}

function isTransparent(tileType) {
    return tileType === TILE_TYPES.GRASS ||
           tileType === TILE_TYPES.PATH ||
           tileType === TILE_TYPES.CLEARING ||
           tileType === TILE_TYPES.MUD ||
           tileType === TILE_TYPES.BERRIES ||
           tileType === TILE_TYPES.EXIT;
}

function tileMoveCost(tileType) {
    switch (tileType) {
        case TILE_TYPES.PATH: return 0.7;
        case TILE_TYPES.CLEARING: return 0.8;
        case TILE_TYPES.GRASS: return 1.0;
        case TILE_TYPES.BUSH: return 1.5;
        case TILE_TYPES.TREE: return 2.0;
        case TILE_TYPES.MUD: return 2.5;
        case TILE_TYPES.BERRIES: return 1.0;
        case TILE_TYPES.EXIT: return 0.5;
        default: return Infinity;
    }
}

// ---- Event Emitter ----
class EventEmitter {
    constructor() {
        this._listeners = {};
    }

    on(event, fn) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(fn);
    }

    off(event, fn) {
        if (!this._listeners[event]) return;
        this._listeners[event] = this._listeners[event].filter(f => f !== fn);
    }

    emit(event, ...args) {
        if (!this._listeners[event]) return;
        this._listeners[event].forEach(fn => fn(...args));
    }
}

// ---- Priority Queue (Binary Min-Heap) ----
class PriorityQueue {
    constructor() {
        this.heap = [];
    }

    get size() { return this.heap.length; }

    push(item, priority) {
        this.heap.push({ item, priority });
        this._bubbleUp(this.heap.length - 1);
    }

    pop() {
        if (this.heap.length === 0) return null;
        const top = this.heap[0];
        const last = this.heap.pop();
        if (this.heap.length > 0) {
            this.heap[0] = last;
            this._sinkDown(0);
        }
        return top.item;
    }

    _bubbleUp(i) {
        while (i > 0) {
            const parent = Math.floor((i - 1) / 2);
            if (this.heap[i].priority >= this.heap[parent].priority) break;
            [this.heap[i], this.heap[parent]] = [this.heap[parent], this.heap[i]];
            i = parent;
        }
    }

    _sinkDown(i) {
        const len = this.heap.length;
        while (true) {
            let smallest = i;
            const left = 2 * i + 1;
            const right = 2 * i + 2;
            if (left < len && this.heap[left].priority < this.heap[smallest].priority) smallest = left;
            if (right < len && this.heap[right].priority < this.heap[smallest].priority) smallest = right;
            if (smallest === i) break;
            [this.heap[i], this.heap[smallest]] = [this.heap[smallest], this.heap[i]];
            i = smallest;
        }
    }
}

// Global event bus
const GameEvents = new EventEmitter();

console.log('[Utils] Loaded utilities, constants, Vec2, SimpleNoise, PriorityQueue');
