/* 
   ANIMALS.JS - Hostile Animal Agents
 */

class Animal extends Agent {
    constructor(x, y, name, type) {
        super(x, y, name, type);
        
        this.homeX = x;
        this.homeY = y;
        this.scout = null; // Reference to target
        
        this.roamRadius = 15;
        this.detectRadius = 8;
        this.attackRadius = 1.5;
        this.damage = 10;
        
        this.state = AGENT_STATES.ROAMING;
        this.actionTimer = 0;
        this.speechCooldown = 0;
    }

    update(dt, game) {
        super.update(dt, game);
        if (!this.alive) return;

        this.actionTimer -= dt;
        this.speechCooldown -= dt;

        if (!this.scout) {
            this.scout = game.agents.find(a => a.type === 'scout');
        }

        // Behavior depends on time of day
        const isNight = game.weather.getTimeOfDay() === TIME_OF_DAY.NIGHT;
        const currentDetectRadius = isNight ? this.detectRadius * 1.5 : this.detectRadius;

        // FSM
        switch (this.state) {
            case AGENT_STATES.ROAMING:
                if (this.actionTimer <= 0 && !this.currentPath) {
                    this._roam(game);
                }
                this.followPath(dt);

                // Check for scout
                if (this.scout && this.isNear(this.scout, currentDetectRadius)) {
                    this._warn(game);
                }
                break;

            case AGENT_STATES.STALKING:
                // Move towards scout slowly
                if (this.scout) {
                    this.moveToward(this.scout.x, this.scout.y, dt * 0.5); // Move slowly while stalking
                    this.facingAngle = Math.atan2(this.scout.y - this.y, this.scout.x - this.x);

                    const dist = distance(this.x, this.y, this.scout.x, this.scout.y);
                    if (dist > currentDetectRadius * 1.5) {
                        this.setState(AGENT_STATES.ROAMING);
                        this.actionTimer = 2;
                    } else if (dist < this.attackRadius * 2) {
                        this._charge(game);
                    } else if (this.speechCooldown <= 0) {
                        this._makeSound(game, 'stalking');
                        this.speechCooldown = rand(2, 5);
                    }
                }
                break;

            case AGENT_STATES.CHARGING:
                if (this.scout) {
                    this.moveToward(this.scout.x, this.scout.y, dt * 1.5); // Fast charge

                    const dist = distance(this.x, this.y, this.scout.x, this.scout.y);
                    if (dist < this.attackRadius) {
                        // Attack!
                        if (this.actionTimer <= 0) {
                            this.scout.takeDamage(this.damage, this.type);
                            this.actionTimer = 1.0; // Attack cooldown
                        }
                    }

                    if (dist > currentDetectRadius * 2) {
                        // Scout escaped
                        this.setState(AGENT_STATES.ROAMING);
                    }
                }
                break;
        }

        // Occasional ambient sounds
        if (this.state === AGENT_STATES.ROAMING && this.speechCooldown <= 0 && randChance(0.05)) {
            this._makeSound(game, 'idle');
            this.speechCooldown = rand(10, 20);
        }
    }

    _roam(game) {
        // Find a walkable spot near home
        for (let i = 0; i < 5; i++) {
            const tx = clamp(this.homeX + randInt(-this.roamRadius, this.roamRadius), 2, game.world.width - 3);
            const ty = clamp(this.homeY + randInt(-this.roamRadius, this.roamRadius), 2, game.world.height - 3);
            
            if (isWalkable(game.world.getTile(tx, ty))) {
                const path = game.pathfinder.findPath(this.getTileX(), this.getTileY(), tx, ty);
                if (path) {
                    this.setPath(path);
                    this.actionTimer = rand(5, 15);
                    return;
                }
            }
        }
        this.actionTimer = 2; // Try again soon
    }

    _warn(game) {
        this.setState(AGENT_STATES.STALKING);
        this._makeSound(game, 'warning');
        this.speechCooldown = 2;
        
        // Emit sound event for scout to hear
        game.activeSounds.push({
            type: 'animal_warning',
            x: this.x,
            y: this.y,
            volume: 1.0,
            source: this
        });
    }

    _charge(game) {
        this.setState(AGENT_STATES.CHARGING);
        this._makeSound(game, 'charging');
        
        game.activeSounds.push({
            type: 'animal_charge',
            x: this.x,
            y: this.y,
            volume: 1.5,
            source: this
        });
    }

    _makeSound(game, behavior) {
        const sound = game.communication.getAnimalSound(this.type, behavior);
        if (sound) {
            game.communication.say(this, sound, 'sound', 2);
        }
    }
}

class Bear extends Animal {
    constructor(x, y) {
        super(x, y, 'Bear', 'bear');
        this.color = '#8B4513';
        this.size = 1.2;
        this.moveSpeed = 1.8; // Slow but deadly
        this.damage = 25;
        this.detectRadius = 6;
        this.roamRadius = 8; // Bears stay near den
    }
}

class Wolf extends Animal {
    constructor(x, y) {
        super(x, y, 'Wolf', 'wolf');
        this.color = '#708090';
        this.size = 0.9;
        this.moveSpeed = 3.5; // Fast
        this.damage = 15;
        this.detectRadius = 10; // Good senses
        this.roamRadius = 20; // Wide patrol
    }
}

class Snake extends Animal {
    constructor(x, y) {
        super(x, y, 'Snake', 'snake');
        this.color = '#556B2F';
        this.size = 0.5;
        this.moveSpeed = 1.0; // Slow
        this.damage = 10; // Plus venom? (simplified for now)
        this.detectRadius = 4; // Poor sight
        this.roamRadius = 5; // Very territorial
    }
}

console.log('[Animals] Animal agents loaded');
