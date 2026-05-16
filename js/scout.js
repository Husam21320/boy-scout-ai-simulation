/* =============================================
   SCOUT.JS - Main AI Agent (Boy Scout)
   ============================================= */

class Scout extends Agent {
    constructor(x, y) {
        super(x, y, 'Boy Scout', 'scout');
        
        // Resources
        this.food = 80;
        this.water = 70;
        this.energy = 100;
        this.morale = 80;

        // Visual
        this.color = '#e8d44d';
        this.size = 0.8;
        this.moveSpeed = 3;

        // AI Systems
        this.memory = new Memory();
        this.emotion = EMOTIONS.CALM;
        
        // State variables
        this.fleeTarget = null;
        this.hideTimer = 0;
        this.restTimer = 0;
        this.shelterLocation = null;
        this.visibleTiles = new Set();
        this.audibleSounds = [];
        this.knownThreats = [];

        // Interaction state
        this.lastSpeechTime = 0;
        this.speechCooldown = 0;

        this.setState(AGENT_STATES.EXPLORING);
    }

    update(dt, game) {
        super.update(dt, game);

        if (!this.alive) return;

        // Resource drain
        this._drainResources(dt, game.weather);

        // Update emotion based on resources and environment
        this._updateEmotion(game);

        // Process perception
        this.visibleTiles = game.perception.getVisibleTiles(this, game.world, game.weather);
        this.audibleSounds = game.perception.getAudibleSounds(this, game.activeSounds, game.weather);

        // Learn from environment
        this._processEnvironment(game);

        // Make decisions
        this._decideNextAction(game);

        // Execute current state
        this._executeState(dt, game);

        // Occasional speech
        this._updateSpeech(dt, game);
    }

    _drainResources(dt, weather) {
        // Base drain rates
        let foodDrain = 0.2 * dt;
        let waterDrain = 0.3 * dt;
        let energyDrain = 0.1 * dt;
        let moraleDrain = 0.05 * dt;

        // Modifiers
        if (this.isMoving) {
            energyDrain *= 2;
            waterDrain *= 1.5;
            foodDrain *= 1.2;
        }

        if (this.state === AGENT_STATES.FLEEING) {
            energyDrain *= 4;
            waterDrain *= 3;
            moraleDrain *= 5;
        }

        // Weather modifiers
        if (weather.weather === WEATHER_STATES.RAIN) {
            moraleDrain *= 2;
            energyDrain *= 1.5; // harder to move
        } else if (weather.weather === WEATHER_STATES.STORM) {
            moraleDrain *= 4;
            energyDrain *= 2;
        } else if (weather.weather === WEATHER_STATES.CLEAR && weather.getTimeOfDay() === TIME_OF_DAY.DAY) {
            moraleDrain = -0.5 * dt; // regain morale in nice weather
        }

        // Temperature modifiers
        if (weather.temperature < 10) {
            energyDrain *= 1.5 + (10 - weather.temperature) * 0.1;
            moraleDrain *= 2;
        }

        // Night time fear
        if (weather.getTimeOfDay() === TIME_OF_DAY.NIGHT && this.state !== AGENT_STATES.RESTING) {
            moraleDrain *= 3;
        }

        // Apply drain
        this.food = clamp(this.food - foodDrain, 0, 100);
        this.water = clamp(this.water - waterDrain, 0, 100);
        this.energy = clamp(this.energy - energyDrain, 0, 100);
        this.morale = clamp(this.morale - moraleDrain, 0, 100);

        // Health drain if starving/dehydrated
        if (this.food === 0) this.takeDamage(0.5 * dt, 'starvation');
        if (this.water === 0) this.takeDamage(1.0 * dt, 'dehydration');
        if (this.energy === 0) {
            this.takeDamage(0.2 * dt, 'exhaustion');
            this.moveSpeed = 1.0; // very slow
        } else {
            // Speed based on energy and emotion
            this.moveSpeed = lerp(1.5, 3.5, this.energy / 100);
            if (this.state === AGENT_STATES.FLEEING) this.moveSpeed *= 1.5;
        }

        // Regain health slowly if needs met
        if (this.food > 50 && this.water > 50 && this.energy > 50) {
            this.health = clamp(this.health + 0.1 * dt, 0, 100);
        }
    }

    _updateEmotion(game) {
        const tod = game.weather.getTimeOfDay();
        const prevEmotion = this.emotion;

        if (this.state === AGENT_STATES.FLEEING || this.state === AGENT_STATES.HIDING) {
            this.emotion = EMOTIONS.SCARED;
        } else if (this.health < 30 || (this.food < 10 && this.water < 10)) {
            this.emotion = EMOTIONS.DESPERATE;
        } else if (this.health < 60 || this.food < 30 || this.water < 30 || this.energy < 20) {
            this.emotion = EMOTIONS.ANXIOUS;
        } else if (tod === TIME_OF_DAY.NIGHT && this.state !== AGENT_STATES.RESTING) {
            this.emotion = EMOTIONS.SCARED;
        } else if (game.weather.weather === WEATHER_STATES.STORM) {
            this.emotion = EMOTIONS.ANXIOUS;
        } else if (this.morale > 70 && this.health > 80 && this.food > 50 && this.water > 50) {
            this.emotion = EMOTIONS.HAPPY;
        } else {
            this.emotion = EMOTIONS.CALM;
        }

        // Send state change if emotion changed (for UI update)
        if (prevEmotion !== this.emotion) {
            GameEvents.emit('emotionChange', { agent: this.name, emotion: this.emotion });
        }
    }

    _processEnvironment(game) {
        // Record visited tiles
        this.memory.visit(this.getTileX(), this.getTileY(), game.world.getTile(this.getTileX(), this.getTileY()), game.weather.getElapsedHours());

        // Process visible tiles to find resources, exits, dangers
        let sawExit = false;

        for (const tileKey of this.visibleTiles) {
            const [tx, ty] = tileKey.split(',').map(Number);
            const tileType = game.world.getTile(tx, ty);

            // Record resources
            if (tileType === TILE_TYPES.WATER) {
                this.memory.recordResource(tx, ty, 'water');
            } else if (tileType === TILE_TYPES.BERRIES) {
                this.memory.recordResource(tx, ty, 'food');
            } else if (tileType === TILE_TYPES.CAVE) {
                this.memory.recordResource(tx, ty, 'shelter');
            } else if (tileType === TILE_TYPES.EXIT) {
                sawExit = true;
                if (!this.stateData.foundExit) {
                    this.stateData.foundExit = true;
                    game.communication.say(this, game.communication.getScoutDialogue('foundExit'), 'speech');
                    this._navigateToExit(game, tx, ty);
                }
            }
        }

        // Process entities in vision
        this.knownThreats = [];
        for (const agent of game.agents) {
            if (agent === this) continue;

            const isVisible = this.visibleTiles.has(`${Math.floor(agent.x)},${Math.floor(agent.y)}`);
            
            if (isVisible) {
                if (agent.type === 'bear' || agent.type === 'wolf' || agent.type === 'snake') {
                    this.knownThreats.push(agent);
                    this.memory.recordDanger(Math.floor(agent.x), Math.floor(agent.y), agent.type, 2);
                } else if (agent.type === 'hermit' && !this.memory.learned.hermitAdviceReceived) {
                    // Approach hermit if not fleeing
                    if (this.state !== AGENT_STATES.FLEEING && this.state !== AGENT_STATES.FOLLOWING_ADVICE) {
                        this.setState(AGENT_STATES.FOLLOWING_ADVICE, { target: agent });
                        this._setPathTo(game, Math.floor(agent.x), Math.floor(agent.y));
                    }
                }
            }
        }

        // Process sounds
        for (const sound of this.audibleSounds) {
            if (sound.type === 'animal_warning' || sound.type === 'animal_charge') {
                // Approximate location based on sound
                const approxX = Math.floor(this.x + Math.cos(sound.direction) * sound.distance * 0.8);
                const approxY = Math.floor(this.y + Math.sin(sound.direction) * sound.distance * 0.8);
                this.memory.recordDanger(approxX, approxY, 'unknown_animal', 1);
                
                // Panic if close
                if (sound.distance < 8 && this.state !== AGENT_STATES.FLEEING) {
                    this._fleeFrom(game, approxX, approxY);
                }
            } else if (sound.type === 'helicopter' && this.state !== AGENT_STATES.SIGNALING) {
                this.setState(AGENT_STATES.SIGNALING);
            }
        }
    }

    _decideNextAction(game) {
        // High priority interrupts
        if (this.state === AGENT_STATES.RESCUED || this.state === AGENT_STATES.DEAD) return;

        // Immediate threat -> Flee
        if (this.knownThreats.length > 0 && this.state !== AGENT_STATES.FLEEING) {
            const nearestThreat = this.knownThreats.reduce((prev, curr) => 
                distance(this.x, this.y, prev.x, prev.y) < distance(this.x, this.y, curr.x, curr.y) ? prev : curr
            );
            
            if (distance(this.x, this.y, nearestThreat.x, nearestThreat.y) < 6) {
                this._fleeFrom(game, nearestThreat.x, nearestThreat.y);
                return;
            }
        }

        // If currently executing a critical state, don't interrupt unless necessary
        if (this.state === AGENT_STATES.FLEEING || this.state === AGENT_STATES.HIDING || 
            this.state === AGENT_STATES.SIGNALING || this.stateData.foundExit) {
            return;
        }

        // Utility-based decision making for needs
        const needs = {
            water: { score: (100 - this.water) * 1.5, state: AGENT_STATES.SEEKING_WATER },
            food: { score: (100 - this.food) * 1.2, state: AGENT_STATES.SEEKING_FOOD },
            rest: { score: (100 - this.energy) * 1.0, state: AGENT_STATES.SEEKING_SHELTER },
            shelter: { score: this._getShelterNeed(game), state: AGENT_STATES.SEEKING_SHELTER },
            explore: { score: 60, state: AGENT_STATES.EXPLORING } // Base desire to find way out
        };

        // Find highest need
        let bestNeed = null;
        let maxScore = -1;

        for (const [key, need] of Object.entries(needs)) {
            if (need.score > maxScore) {
                maxScore = need.score;
                bestNeed = need.state;
            }
        }

        // Threshold to switch states to prevent oscillating
        const switchThreshold = 15;

        if (bestNeed !== this.state && maxScore > this._getScoreForState(this.state, needs) + switchThreshold) {
            if (bestNeed === AGENT_STATES.SEEKING_WATER) this._seekResource(game, 'water');
            else if (bestNeed === AGENT_STATES.SEEKING_FOOD) this._seekResource(game, 'food');
            else if (bestNeed === AGENT_STATES.SEEKING_SHELTER) this._seekShelter(game);
            else if (bestNeed === AGENT_STATES.EXPLORING) this._startExploring(game);
        } else if (!this.currentPath && this.state !== AGENT_STATES.RESTING && this.state !== AGENT_STATES.HIDING) {
            // Need a new path for current state
            if (this.state === AGENT_STATES.EXPLORING) this._startExploring(game);
            else if (this.state === AGENT_STATES.SEEKING_WATER) this._seekResource(game, 'water');
            else if (this.state === AGENT_STATES.SEEKING_FOOD) this._seekResource(game, 'food');
            else if (this.state === AGENT_STATES.SEEKING_SHELTER) this._seekShelter(game);
        }
    }

    _getShelterNeed(game) {
        let score = 0;
        const tod = game.weather.getTimeOfDay();
        const w = game.weather.weather;

        if (tod === TIME_OF_DAY.NIGHT) score += 80;
        else if (tod === TIME_OF_DAY.DUSK) score += 40;

        if (w === WEATHER_STATES.STORM) score += 90;
        else if (w === WEATHER_STATES.RAIN) score += 50;

        if (game.weather.temperature < 10) score += 40;

        return score;
    }

    _getScoreForState(state, needs) {
        for (const need of Object.values(needs)) {
            if (need.state === state) return need.score;
        }
        return 0;
    }

    _executeState(dt, game) {
        switch (this.state) {
            case AGENT_STATES.EXPLORING:
            case AGENT_STATES.SEEKING_WATER:
            case AGENT_STATES.SEEKING_FOOD:
                const status = this.followPath(dt);
                if (status === 'reached') {
                    // Reached destination
                    if (this.state === AGENT_STATES.SEEKING_WATER && game.world.getTile(this.getTileX(), this.getTileY()) === TILE_TYPES.WATER || 
                        game.pathfinder.findNearest(this.getTileX(), this.getTileY(), TILE_TYPES.WATER, 1)) {
                        this.water = clamp(this.water + 50, 0, 100);
                        game.communication.say(this, game.communication.getScoutDialogue('foundWater'), 'speech');
                        this.setState(AGENT_STATES.EXPLORING);
                    } else if (this.state === AGENT_STATES.SEEKING_FOOD && game.world.getTile(this.getTileX(), this.getTileY()) === TILE_TYPES.BERRIES) {
                        this.food = clamp(this.food + 40, 0, 100);
                        game.world.setTile(this.getTileX(), this.getTileY(), TILE_TYPES.BUSH); // Consume berries
                        game.communication.say(this, game.communication.getScoutDialogue('foundFood'), 'speech');
                        this.setState(AGENT_STATES.EXPLORING);
                    } else if (this.stateData.foundExit) {
                        // We made it out!
                        this.setState(AGENT_STATES.RESCUED);
                        GameEvents.emit('gameEnd', { reason: 'exit', success: true });
                    } else {
                        // Exploring destination reached, pick new one
                        this._startExploring(game);
                    }
                } else if (status === 'nopath') {
                    this._startExploring(game);
                }
                break;

            case AGENT_STATES.SEEKING_SHELTER:
                const sStatus = this.followPath(dt);
                if (sStatus === 'reached') {
                    const tile = game.world.getTile(this.getTileX(), this.getTileY());
                    if (tile === TILE_TYPES.CAVE) {
                        game.communication.say(this, game.communication.getScoutDialogue('foundShelter'), 'speech');
                        this.setState(AGENT_STATES.RESTING);
                        this.restTimer = 30; // Rest for 30 game seconds
                    } else {
                        // Rest here anyway if no cave found but reached target
                        this.setState(AGENT_STATES.RESTING);
                        this.restTimer = 20;
                    }
                } else if (sStatus === 'nopath') {
                    this.setState(AGENT_STATES.RESTING);
                    this.restTimer = 15;
                }
                break;

            case AGENT_STATES.RESTING:
                this.energy = clamp(this.energy + 5 * dt, 0, 100);
                this.restTimer -= dt;
                
                // Wake up if rested or weather improved
                if (this.restTimer <= 0 || (this.energy > 90 && game.weather.weather === WEATHER_STATES.CLEAR && game.weather.getTimeOfDay() === TIME_OF_DAY.DAY)) {
                    this.setState(AGENT_STATES.EXPLORING);
                }
                
                // Wake up if danger near
                if (this.knownThreats.length > 0) {
                    this.setState(AGENT_STATES.EXPLORING);
                }
                break;

            case AGENT_STATES.FLEEING:
                // Move away from threat
                if (this.fleeTarget) {
                    const dx = this.x - this.fleeTarget.x;
                    const dy = this.y - this.fleeTarget.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    
                    if (dist > 15) {
                        // Escaped
                        this.setState(AGENT_STATES.HIDING);
                        this.hideTimer = 10;
                    } else {
                        // Keep running away
                        const runDirX = this.x + (dx/dist) * 5;
                        const runDirY = this.y + (dy/dist) * 5;
                        this._setPathTo(game, Math.floor(runDirX), Math.floor(runDirY), true); // Ignore danger costs while fleeing panic
                        this.followPath(dt);
                    }
                } else {
                    this.setState(AGENT_STATES.EXPLORING);
                }
                break;

            case AGENT_STATES.HIDING:
                this.hideTimer -= dt;
                this.energy = clamp(this.energy + 2 * dt, 0, 100); // Regain some energy while hiding
                if (this.hideTimer <= 0 && this.knownThreats.length === 0) {
                    this.setState(AGENT_STATES.EXPLORING);
                } else if (this.knownThreats.length > 0 && distance(this.x, this.y, this.knownThreats[0].x, this.knownThreats[0].y) < 5) {
                    // Threat found us
                    this._fleeFrom(game, this.knownThreats[0].x, this.knownThreats[0].y);
                }
                break;

            case AGENT_STATES.FOLLOWING_ADVICE:
                if (this.stateData.target && this.stateData.target.type === 'hermit') {
                    const hStatus = this.followPath(dt);
                    if (hStatus === 'reached' || distance(this.x, this.y, this.stateData.target.x, this.stateData.target.y) < 2) {
                        // Talk to hermit
                        game.communication.say(this, "Hello? Can you help me?", 'speech');
                        this.stateData.target.interact(this, game); // Hermit responds
                        this.memory.learned.hermitAdviceReceived = true;
                        
                        // Wait a bit, then explore using new knowledge
                        setTimeout(() => {
                            if (this.state === AGENT_STATES.FOLLOWING_ADVICE) {
                                this.setState(AGENT_STATES.EXPLORING);
                            }
                        }, 5000);
                    }
                } else {
                    this.setState(AGENT_STATES.EXPLORING);
                }
                break;

            case AGENT_STATES.SIGNALING:
                // Check if in a clearing
                const tileType = game.world.getTile(this.getTileX(), this.getTileY());
                if (tileType !== TILE_TYPES.CLEARING && tileType !== TILE_TYPES.EXIT && tileType !== TILE_TYPES.PATH) {
                    // Need to find a clearing to signal
                    const nearestClearing = game.pathfinder.findNearestOfTypes(this.getTileX(), this.getTileY(), [TILE_TYPES.CLEARING, TILE_TYPES.EXIT]);
                    if (nearestClearing) {
                        this._setPathTo(game, nearestClearing.x, nearestClearing.y);
                        this.followPath(dt);
                    }
                } else {
                    // In a clearing, signal!
                    this.isMoving = false;
                    // Helicopter logic handles detection
                }
                
                // Stop signaling if helicopter sound gone
                const heliSound = this.audibleSounds.find(s => s.type === 'helicopter');
                if (!heliSound) {
                    this.setState(AGENT_STATES.EXPLORING);
                }
                break;
        }
    }

    _updateSpeech(dt, game) {
        this.speechCooldown -= dt;
        
        // Random chatter based on state/emotion
        if (this.speechCooldown <= 0 && randChance(0.02) && this.state !== AGENT_STATES.HIDING && this.state !== AGENT_STATES.DEAD) {
            const dialogue = game.communication.getScoutDialogue(this.state, this.emotion);
            if (dialogue) {
                game.communication.say(this, dialogue, 'speech');
                this.speechCooldown = rand(10, 30);
            }
        }

        // Weather reactions
        if (this.speechCooldown <= 0 && game.weather.weather !== game.weather.previousWeather && game.weather.transitionProgress < 0.1) {
            const rxn = game.communication.getWeatherReaction(game.weather.weather);
            if (rxn) {
                game.communication.say(this, rxn, 'speech');
                this.speechCooldown = 15;
            }
        }
    }

    // --- Action Helpers ---

    _startExploring(game) {
        this.setState(AGENT_STATES.EXPLORING);
        
        // Pick a target to explore based on knowledge
        let targetX, targetY;

        if (this.memory.learned.exitDirection) {
            // Hermit told us which way to go
            const dir = this.memory.learned.exitDirection;
            targetX = clamp(this.getTileX() + dir.x * randInt(10, 20), 2, game.world.width - 3);
            targetY = clamp(this.getTileY() + dir.y * randInt(10, 20), 2, game.world.height - 3);
        } else if (this.memory.learned.riverLeadsSouth) {
            // Find water, follow it south
            const water = this.memory.getNearestResource(this.getTileX(), this.getTileY(), 'water');
            if (water) {
                targetX = water.x + randInt(-2, 2);
                targetY = water.y + randInt(5, 10); // Go south along water
            } else {
                targetX = this.getTileX() + randInt(-10, 10);
                targetY = this.getTileY() + randInt(10, 20); // Just go south
            }
        } else {
            // Default: explore unexplored areas, bias towards south
            targetX = clamp(this.getTileX() + randInt(-15, 15), 2, game.world.width - 3);
            targetY = clamp(this.getTileY() + randInt(-5, 20), 2, game.world.height - 3); // Bias south
        }

        // Ensure target is walkable
        if (!isWalkable(game.world.getTile(targetX, targetY))) {
            const nearest = game.pathfinder.findNearestOfTypes(targetX, targetY, [TILE_TYPES.GRASS, TILE_TYPES.PATH, TILE_TYPES.CLEARING], 5);
            if (nearest) {
                targetX = nearest.x;
                targetY = nearest.y;
            }
        }

        this._setPathTo(game, targetX, targetY);
    }

    _seekResource(game, type) {
        this.setState(type === 'water' ? AGENT_STATES.SEEKING_WATER : AGENT_STATES.SEEKING_FOOD);
        
        const knownLoc = this.memory.getNearestResource(this.getTileX(), this.getTileY(), type);
        
        if (knownLoc) {
            this._setPathTo(game, knownLoc.x, knownLoc.y);
        } else {
            // Wander looking for it
            this._startExploring(game);
        }
    }

    _seekShelter(game) {
        this.setState(AGENT_STATES.SEEKING_SHELTER);
        
        const knownShelter = this.memory.getNearestResource(this.getTileX(), this.getTileY(), 'shelter');
        
        if (knownShelter) {
            this._setPathTo(game, knownShelter.x, knownShelter.y);
        } else {
            // Find dense trees or clearing
            const nearest = game.pathfinder.findNearestOfTypes(this.getTileX(), this.getTileY(), [TILE_TYPES.CLEARING, TILE_TYPES.TREE], 10);
            if (nearest) {
                this._setPathTo(game, nearest.x, nearest.y);
            } else {
                this._startExploring(game);
            }
        }
    }

    _fleeFrom(game, threatX, threatY) {
        this.setState(AGENT_STATES.FLEEING);
        this.fleeTarget = { x: threatX, y: threatY };
        game.communication.say(this, game.communication.getScoutDialogue('fleeing'), 'shout');
    }

    _navigateToExit(game, exitX, exitY) {
        this._setPathTo(game, exitX, exitY);
    }

    _setPathTo(game, targetX, targetY, ignoreDanger = false) {
        const dangerCosts = ignoreDanger ? {} : this.memory.getDangerCostMap();
        
        const path = game.pathfinder.findPath(
            this.getTileX(), this.getTileY(),
            targetX, targetY,
            { dangerCosts: dangerCosts }
        );

        if (path) {
            this.setPath(path);
        } else {
            // Path failed, mark as dead end if exploring
            if (this.state === AGENT_STATES.EXPLORING) {
                this.memory.markDeadEnd(targetX, targetY);
            }
            this.currentPath = null;
        }
    }
}

console.log('[Scout] Scout AI agent loaded');
