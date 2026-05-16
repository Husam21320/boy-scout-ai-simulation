/* =============================================
   AGENT.JS - Base Agent Class with FSM
   ============================================= */

// Agent states enum
const AGENT_STATES = {
    IDLE: 'idle',
    EXPLORING: 'exploring',
    SEEKING_WATER: 'seekingWater',
    SEEKING_FOOD: 'seekingFood',
    SEEKING_SHELTER: 'seekingShelter',
    FLEEING: 'fleeing',
    HIDING: 'hiding',
    RESTING: 'resting',
    FOLLOWING_ADVICE: 'followingAdvice',
    SIGNALING: 'signaling',
    RESCUED: 'rescued',
    DEAD: 'dead',
    // Animal states
    ROAMING: 'roaming',
    STALKING: 'stalking',
    CHARGING: 'charging',
    // Hermit states
    APPROACHING: 'approaching',
    TALKING: 'talking',
    RETREATING: 'retreating',
    // Helicopter states
    SEARCHING: 'searching',
    HOVERING: 'hovering',
    LANDING: 'landing',
    DEPARTED: 'departed'
};

// Emotions enum
const EMOTIONS = {
    CALM: 'calm',
    ANXIOUS: 'anxious',
    SCARED: 'scared',
    HAPPY: 'happy',
    DESPERATE: 'desperate',
    RELIEVED: 'relieved'
};

class Agent {
    constructor(x, y, name, type) {
        // Position & movement
        this.x = x;
        this.y = y;
        this.prevX = x;
        this.prevY = y;
        this.targetX = x;
        this.targetY = y;
        this.facingAngle = Math.PI / 2; // Facing south by default
        this.moveSpeed = 2; // tiles per second
        this.isMoving = false;

        // Identity
        this.name = name;
        this.type = type; // 'scout', 'bear', 'wolf', 'snake', 'hermit', 'helicopter'

        // State machine
        this.state = AGENT_STATES.IDLE;
        this.previousState = AGENT_STATES.IDLE;
        this.stateTimer = 0;
        this.stateData = {}; // Data for current state

        // Path following
        this.currentPath = null;
        this.pathIndex = 0;

        // Stats
        this.health = 100;
        this.alive = true;

        // Visual
        this.color = '#fff';
        this.size = 1; // tile units
        this.animTimer = 0;
        this.flashTimer = 0;

        // Sounds emitted by this agent
        this.sounds = [];
    }

    /**
     * Change state (FSM transition).
     */
    setState(newState, data = {}) {
        if (this.state === newState) return;

        this.previousState = this.state;
        this.state = newState;
        this.stateTimer = 0;
        this.stateData = data;

        GameEvents.emit('stateChange', {
            agent: this.name,
            from: this.previousState,
            to: newState,
            data: data
        });
    }

    /**
     * Move toward target position smoothly.
     */
    moveToward(tx, ty, dt) {
        const dx = tx - this.x;
        const dy = ty - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 0.1) {
            this.x = tx;
            this.y = ty;
            this.isMoving = false;
            return true; // Reached target
        }

        const speed = this.moveSpeed * dt;
        const moveX = (dx / dist) * Math.min(speed, dist);
        const moveY = (dy / dist) * Math.min(speed, dist);

        this.prevX = this.x;
        this.prevY = this.y;
        this.x += moveX;
        this.y += moveY;
        this.isMoving = true;

        // Update facing angle
        this.facingAngle = Math.atan2(dy, dx);

        return false;
    }

    /**
     * Follow the current path.
     * @returns 'moving' | 'reached' | 'nopath'
     */
    followPath(dt) {
        if (!this.currentPath || this.pathIndex >= this.currentPath.length) {
            this.isMoving = false;
            return 'nopath';
        }

        const target = this.currentPath[this.pathIndex];
        const reached = this.moveToward(target.x + 0.5, target.y + 0.5, dt);

        if (reached) {
            this.pathIndex++;
            if (this.pathIndex >= this.currentPath.length) {
                this.currentPath = null;
                return 'reached';
            }
        }

        return 'moving';
    }

    /**
     * Set a new path to follow.
     */
    setPath(path) {
        this.currentPath = path;
        this.pathIndex = 1; // Skip first node (current position)
    }

    /**
     * Get tile position (integer coordinates).
     */
    getTileX() { return Math.floor(this.x); }
    getTileY() { return Math.floor(this.y); }

    /**
     * Update method (override in subclasses).
     */
    update(dt, game) {
        this.stateTimer += dt;
        this.animTimer += dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;
    }

    /**
     * Check if this agent is near another.
     */
    isNear(other, range = 2) {
        return distance(this.x, this.y, other.x, other.y) <= range;
    }

    /**
     * Get active sounds this agent is producing.
     */
    getSounds() {
        return this.sounds;
    }

    /**
     * Take damage.
     */
    takeDamage(amount, source = 'unknown') {
        this.health -= amount;
        this.flashTimer = 0.3;

        if (this.health <= 0) {
            this.health = 0;
            this.alive = false;
            this.setState(AGENT_STATES.DEAD);
        }

        GameEvents.emit('damage', {
            agent: this.name,
            amount: amount,
            source: source,
            healthRemaining: this.health
        });
    }
}

console.log('[Agent] Base agent class with FSM loaded');
