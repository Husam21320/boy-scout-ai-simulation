/* =============================================
   MEMORY.JS - Learning & Memory System
   ============================================= */

class Memory {
    constructor() {
        // Visited tiles map: key "x,y" -> { count, lastVisit, type }
        this.visited = {};

        // Known dangers: key "x,y" -> { type, severity, timestamp }
        this.dangers = {};

        // Known safe locations
        this.safeLocations = {};

        // Known resource locations
        this.resources = {
            water: [],
            food: [],
            shelter: []
        };

        // Advice received from hermit
        this.advice = [];

        // Past experiences (for learning)
        this.experiences = [];

        // Fear associations: certain terrain or area associations with danger
        this.fearMap = {}; // "x,y" -> fear level 0-1

        // Things the scout has learned (boolean flags)
        this.learned = {
            riverLeadsSouth: false,
            avoidDenseForestAtNight: false,
            animalsDangerousAtNight: false,
            clearingsGoodForSignaling: false,
            hermitAdviceReceived: false,
            exitDirection: null  // { x, y } approximate direction
        };

        // Exploration tracking
        this.totalTilesExplored = 0;
        this.deadEnds = new Set(); // Paths that led nowhere

        // Mistake tracker: don't repeat the same mistake
        this.mistakes = {};
    }

    /**
     * Mark a tile as visited.
     */
    visit(x, y, tileType, gameTime) {
        const key = `${x},${y}`;
        if (!this.visited[key]) {
            this.visited[key] = { count: 0, firstVisit: gameTime, type: tileType };
            this.totalTilesExplored++;
        }
        this.visited[key].count++;
        this.visited[key].lastVisit = gameTime;
    }

    /**
     * Check if a tile has been visited.
     */
    hasVisited(x, y) {
        return !!this.visited[`${x},${y}`];
    }

    /**
     * Get visit count for a tile.
     */
    getVisitCount(x, y) {
        const entry = this.visited[`${x},${y}`];
        return entry ? entry.count : 0;
    }

    /**
     * Record a danger at a location.
     */
    recordDanger(x, y, type, severity = 1) {
        const key = `${x},${y}`;
        this.dangers[key] = { type, severity, x, y };

        // Spread fear to nearby tiles
        const radius = Math.ceil(severity * 3);
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist <= radius) {
                    const fearKey = `${x + dx},${y + dy}`;
                    const fearLevel = severity * (1 - dist / radius);
                    this.fearMap[fearKey] = Math.max(this.fearMap[fearKey] || 0, fearLevel);
                }
            }
        }

        this.experiences.push({
            type: 'danger',
            description: `Encountered ${type} danger`,
            location: { x, y },
            severity
        });
    }

    /**
     * Record a safe location.
     */
    recordSafe(x, y, type) {
        this.safeLocations[`${x},${y}`] = { type, x, y };
    }

    /**
     * Record a resource location.
     */
    recordResource(x, y, type) {
        const list = this.resources[type];
        if (list && !list.some(r => r.x === x && r.y === y)) {
            list.push({ x, y });
        }
    }

    /**
     * Get the nearest known resource of a type.
     */
    getNearestResource(fromX, fromY, type) {
        const list = this.resources[type];
        if (!list || list.length === 0) return null;

        let best = null;
        let bestDist = Infinity;

        for (const r of list) {
            const d = distance(fromX, fromY, r.x, r.y);
            if (d < bestDist) {
                bestDist = d;
                best = r;
            }
        }

        return best;
    }

    /**
     * Record advice from the hermit.
     */
    recordAdvice(advice) {
        this.advice.push(advice);
        this.learned.hermitAdviceReceived = true;

        if (advice.type === 'exitDirection') {
            this.learned.exitDirection = advice.direction;
        }
        if (advice.type === 'riverAdvice') {
            this.learned.riverLeadsSouth = true;
        }
    }

    /**
     * Record a mistake to avoid repeating.
     */
    recordMistake(type, location) {
        const key = `${type}_${location.x}_${location.y}`;
        this.mistakes[key] = (this.mistakes[key] || 0) + 1;
    }

    /**
     * Check if a mistake was made at this location before.
     */
    hasMadeMistake(type, location) {
        const key = `${type}_${location.x}_${location.y}`;
        return (this.mistakes[key] || 0) > 0;
    }

    /**
     * Mark a path as a dead end.
     */
    markDeadEnd(x, y) {
        this.deadEnds.add(`${x},${y}`);
    }

    /**
     * Check if a position is a known dead end.
     */
    isDeadEnd(x, y) {
        return this.deadEnds.has(`${x},${y}`);
    }

    /**
     * Get fear level at a position.
     */
    getFearLevel(x, y) {
        return this.fearMap[`${x},${y}`] || 0;
    }

    /**
     * Get danger cost for pathfinding at a position.
     */
    getDangerCost(x, y) {
        const fear = this.getFearLevel(x, y);
        const visitCount = this.getVisitCount(x, y);
        const deadEnd = this.isDeadEnd(x, y) ? 5 : 0;

        // Prefer unvisited tiles slightly, but heavily avoid dangers
        return fear * 10 + deadEnd + (visitCount > 3 ? 2 : 0);
    }

    /**
     * Learn from an experience.
     */
    learn(lesson) {
        if (this.learned.hasOwnProperty(lesson)) {
            this.learned[lesson] = true;
        }
        this.experiences.push({
            type: 'learning',
            description: `Learned: ${lesson}`
        });
    }

    /**
     * Get exploration percentage.
     */
    getExplorationPercent(totalTiles) {
        return Math.round((this.totalTilesExplored / totalTiles) * 100);
    }

    /**
     * Get a danger cost map for pathfinding.
     */
    getDangerCostMap() {
        const costs = {};
        for (const key of Object.keys(this.fearMap)) {
            costs[key] = this.getDangerCost(
                parseInt(key.split(',')[0]),
                parseInt(key.split(',')[1])
            );
        }
        for (const key of this.deadEnds) {
            costs[key] = (costs[key] || 0) + 5;
        }
        return costs;
    }
}

console.log('[Memory] Learning & memory system loaded');
