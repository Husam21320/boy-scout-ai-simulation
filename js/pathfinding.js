/* =============================================
   PATHFINDING.JS - A* Algorithm Implementation
   ============================================= */

class Pathfinder {
    constructor(world) {
        this.world = world;
    }

    /**
     * A* pathfinding on the tile grid.
     * @param {number} sx - Start tile X
     * @param {number} sy - Start tile Y
     * @param {number} gx - Goal tile X
     * @param {number} gy - Goal tile Y
     * @param {object} options - { avoidSet: Set of "x,y" to avoid, maxSteps: number }
     * @returns {Array|null} Array of {x, y} positions from start to goal, or null if no path
     */
    findPath(sx, sy, gx, gy, options = {}) {
        const { avoidSet = new Set(), maxSteps = 2000, dangerCosts = {} } = options;

        // Bounds check
        if (!this.world.inBounds(sx, sy) || !this.world.inBounds(gx, gy)) return null;
        if (!isWalkable(this.world.getTile(gx, gy))) return null;

        const openSet = new PriorityQueue();
        const cameFrom = {};
        const gScore = {};
        const closedSet = new Set();

        const key = (x, y) => `${x},${y}`;
        const startKey = key(sx, sy);

        gScore[startKey] = 0;
        openSet.push({ x: sx, y: sy }, this._heuristic(sx, sy, gx, gy));

        let steps = 0;

        while (openSet.size > 0 && steps < maxSteps) {
            steps++;
            const current = openSet.pop();
            const ck = key(current.x, current.y);

            if (current.x === gx && current.y === gy) {
                return this._reconstructPath(cameFrom, current);
            }

            closedSet.add(ck);

            // Check all 8 neighbors
            const neighbors = this._getNeighbors(current.x, current.y);

            for (const neighbor of neighbors) {
                const nk = key(neighbor.x, neighbor.y);

                if (closedSet.has(nk)) continue;
                if (avoidSet.has(nk)) continue;
                if (!this.world.inBounds(neighbor.x, neighbor.y)) continue;

                const tile = this.world.getTile(neighbor.x, neighbor.y);
                if (!isWalkable(tile)) continue;

                // Calculate movement cost
                const isDiagonal = neighbor.x !== current.x && neighbor.y !== current.y;
                let moveCost = tileMoveCost(tile) * (isDiagonal ? 1.414 : 1.0);

                // Add danger cost if this tile is known dangerous
                const dangerKey = nk;
                if (dangerCosts[dangerKey]) {
                    moveCost += dangerCosts[dangerKey];
                }

                const tentativeG = gScore[ck] + moveCost;

                if (gScore[nk] === undefined || tentativeG < gScore[nk]) {
                    gScore[nk] = tentativeG;
                    cameFrom[nk] = current;
                    const f = tentativeG + this._heuristic(neighbor.x, neighbor.y, gx, gy);
                    openSet.push({ x: neighbor.x, y: neighbor.y }, f);
                }
            }
        }

        return null; // No path found
    }

    /**
     * Find nearest tile of a given type.
     */
    findNearest(sx, sy, tileType, maxRadius = 30) {
        let best = null;
        let bestDist = Infinity;

        for (let dy = -maxRadius; dy <= maxRadius; dy++) {
            for (let dx = -maxRadius; dx <= maxRadius; dx++) {
                const tx = sx + dx;
                const ty = sy + dy;
                if (!this.world.inBounds(tx, ty)) continue;
                if (this.world.getTile(tx, ty) === tileType) {
                    const d = distance(sx, sy, tx, ty);
                    if (d < bestDist) {
                        bestDist = d;
                        best = { x: tx, y: ty };
                    }
                }
            }
        }

        return best;
    }

    /**
     * Find nearest tile from a set of types.
     */
    findNearestOfTypes(sx, sy, tileTypes, maxRadius = 30) {
        let best = null;
        let bestDist = Infinity;

        for (let dy = -maxRadius; dy <= maxRadius; dy++) {
            for (let dx = -maxRadius; dx <= maxRadius; dx++) {
                const tx = sx + dx;
                const ty = sy + dy;
                if (!this.world.inBounds(tx, ty)) continue;
                if (tileTypes.includes(this.world.getTile(tx, ty))) {
                    const d = distance(sx, sy, tx, ty);
                    if (d < bestDist) {
                        bestDist = d;
                        best = { x: tx, y: ty };
                    }
                }
            }
        }

        return best;
    }

    _heuristic(x1, y1, x2, y2) {
        // Octile distance heuristic
        const dx = Math.abs(x2 - x1);
        const dy = Math.abs(y2 - y1);
        return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    }

    _getNeighbors(x, y) {
        const neighbors = [];
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                // For diagonal movement, ensure adjacent cardinal tiles are walkable
                if (dx !== 0 && dy !== 0) {
                    const t1 = this.world.inBounds(x + dx, y) ? this.world.getTile(x + dx, y) : TILE_TYPES.ROCK;
                    const t2 = this.world.inBounds(x, y + dy) ? this.world.getTile(x, y + dy) : TILE_TYPES.ROCK;
                    if (!isWalkable(t1) || !isWalkable(t2)) continue;
                }
                neighbors.push({ x: x + dx, y: y + dy });
            }
        }
        return neighbors;
    }

    _reconstructPath(cameFrom, current) {
        const path = [{ x: current.x, y: current.y }];
        let ck = `${current.x},${current.y}`;
        while (cameFrom[ck]) {
            const node = cameFrom[ck];
            path.unshift({ x: node.x, y: node.y });
            ck = `${node.x},${node.y}`;
        }
        return path;
    }
}

console.log('[Pathfinding] A* pathfinder loaded');
