/* =============================================
   PERCEPTION.JS - Vision Cone & Hearing System
   ============================================= */

class PerceptionSystem {
    constructor() {
        this.BASE_VISION_RANGE = 10; // tiles
        this.BASE_VISION_ANGLE = Math.PI / 2; // 90 degrees cone
        this.BASE_HEARING_RANGE = 15; // tiles
    }

    /**
     * Calculate visible tiles for an agent using cone-of-vision raycasting.
     * @param {object} agent - Agent with x, y, facingAngle properties
     * @param {World} world - The game world
     * @param {WeatherSystem} weather - Current weather
     * @returns {Set} Set of "x,y" keys for visible tiles
     */
    getVisibleTiles(agent, world, weather) {
        const visible = new Set();
        const visionRange = this.getEffectiveVisionRange(weather);
        const halfAngle = this.BASE_VISION_ANGLE / 2;
        const facingAngle = agent.facingAngle || 0;

        // Always see the tile you're on and immediate neighbors
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const tx = Math.floor(agent.x) + dx;
                const ty = Math.floor(agent.y) + dy;
                if (world.inBounds(tx, ty)) {
                    visible.add(`${tx},${ty}`);
                }
            }
        }

        // Cast rays in the vision cone
        const numRays = 60;
        const startAngle = facingAngle - halfAngle;
        const angleStep = this.BASE_VISION_ANGLE / numRays;

        for (let i = 0; i <= numRays; i++) {
            const rayAngle = startAngle + i * angleStep;
            this._castRay(agent.x, agent.y, rayAngle, visionRange, world, visible);
        }

        return visible;
    }

    /**
     * Cast a single ray and collect visible tiles.
     */
    _castRay(ox, oy, angle, maxRange, world, visible) {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const step = 0.5; // Step size

        for (let d = 0; d < maxRange; d += step) {
            const tx = Math.floor(ox + dx * d);
            const ty = Math.floor(oy + dy * d);

            if (!world.inBounds(tx, ty)) break;

            const key = `${tx},${ty}`;
            visible.add(key);

            // Check if this tile blocks vision
            const tile = world.getTile(tx, ty);
            if (!isTransparent(tile)) {
                break; // Vision blocked by trees, rocks, etc.
            }
        }
    }

    /**
     * Get effective vision range after weather/time modifiers.
     */
    getEffectiveVisionRange(weather) {
        return Math.max(3, Math.floor(this.BASE_VISION_RANGE * weather.getVisionModifier()));
    }

    /**
     * Get sounds that an agent can hear.
     * Returns array of { type, x, y, volume, source }
     * @param {object} agent - Agent with x, y
     * @param {Array} sounds - Array of active sound sources
     * @param {WeatherSystem} weather - Current weather
     */
    getAudibleSounds(agent, sounds, weather) {
        const hearingRange = this.BASE_HEARING_RANGE * weather.getHearingModifier();
        const audible = [];

        for (const sound of sounds) {
            const dist = distance(agent.x, agent.y, sound.x, sound.y);
            if (dist <= hearingRange * sound.volume) {
                const perceiveVolume = (1 - dist / (hearingRange * sound.volume)) * sound.volume;
                audible.push({
                    ...sound,
                    perceivedVolume: clamp(perceiveVolume, 0, 1),
                    distance: dist,
                    direction: angleBetween(agent.x, agent.y, sound.x, sound.y)
                });
            }
        }

        // Sort by perceived volume (loudest first)
        audible.sort((a, b) => b.perceivedVolume - a.perceivedVolume);
        return audible;
    }

    /**
     * Check if a specific position is within an agent's vision cone.
     */
    isInVisionCone(agent, targetX, targetY, weather) {
        const dist = distance(agent.x, agent.y, targetX, targetY);
        const visionRange = this.getEffectiveVisionRange(weather);

        if (dist > visionRange) return false;

        const angleToTarget = angleBetween(agent.x, agent.y, targetX, targetY);
        const facingAngle = agent.facingAngle || 0;
        const halfAngle = this.BASE_VISION_ANGLE / 2;

        return isAngleInCone(angleToTarget, facingAngle, halfAngle);
    }

    /**
     * Check if there is line-of-sight between two points.
     */
    hasLineOfSight(x1, y1, x2, y2, world) {
        const dist = distance(x1, y1, x2, y2);
        const dx = (x2 - x1) / dist;
        const dy = (y2 - y1) / dist;
        const step = 0.5;

        for (let d = 1; d < dist; d += step) {
            const tx = Math.floor(x1 + dx * d);
            const ty = Math.floor(y1 + dy * d);

            if (!world.inBounds(tx, ty)) return false;

            const tile = world.getTile(tx, ty);
            if (!isTransparent(tile)) return false;
        }

        return true;
    }
}

console.log('[Perception] Vision cone & hearing system loaded');
