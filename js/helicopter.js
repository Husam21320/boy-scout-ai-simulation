/* =============================================
   HELICOPTER.JS - Rescue Helicopter Agent
   ============================================= */

class Helicopter extends Agent {
    constructor() {
        super(-10, -10, 'Rescue Helicopter', 'helicopter');
        this.color = '#FF4500';
        this.size = 2.0; // Big shadow
        this.moveSpeed = 10; // Very fast
        
        this.state = AGENT_STATES.DEPARTED;
        this.spawnTimer = rand(180, 300); // 3-5 game minutes before first appearance
        
        this.searchPattern = [];
        this.targetX = 0;
        this.targetY = 0;
        
        this.soundTimer = 0;
        this.volume = 0;
    }

    update(dt, game) {
        super.update(dt, game);

        this.soundTimer -= dt;

        switch (this.state) {
            case AGENT_STATES.DEPARTED:
                this.spawnTimer -= dt;
                // Don't spawn in bad weather or at night
                if (this.spawnTimer <= 0 && 
                    game.weather.weather !== WEATHER_STATES.STORM && 
                    game.weather.getTimeOfDay() === TIME_OF_DAY.DAY) {
                    this._spawn(game);
                }
                break;

            case AGENT_STATES.SEARCHING:
                // Move towards current target
                const reached = this.moveToward(this.targetX, this.targetY, dt);
                
                if (reached) {
                    if (this.searchPattern.length > 0) {
                        const next = this.searchPattern.shift();
                        this.targetX = next.x;
                        this.targetY = next.y;
                    } else {
                        // Pattern done, leave map
                        this.targetX = game.world.width + 20;
                        this.targetY = -20;
                        if (this.x > game.world.width && this.y < 0) {
                            this.setState(AGENT_STATES.DEPARTED);
                            this.spawnTimer = rand(300, 600); // Come back much later
                        }
                    }
                }

                // Check for scout
                const scout = game.agents.find(a => a.type === 'scout');
                if (scout) {
                    this._checkForScout(scout, game);
                }

                // Make sound
                if (this.soundTimer <= 0) {
                    this._makeSound(game, 'searching');
                    this.soundTimer = 1.0; // Continuous sound
                }
                break;

            case AGENT_STATES.HOVERING:
                // Hovering over scout, deciding to land
                this.actionTimer -= dt;
                
                if (this.actionTimer <= 0) {
                    this.setState(AGENT_STATES.LANDING);
                    game.communication.say(this, game.communication.getHelicopterSound('landing'), 'sound', 3);
                }
                
                if (this.soundTimer <= 0) {
                    this._makeSound(game, 'overhead');
                    this.soundTimer = 0.5;
                }
                break;

            case AGENT_STATES.LANDING:
                // Slowly descend (handled visually by renderer maybe)
                this.actionTimer -= dt;
                
                if (this.actionTimer <= 0) {
                    // Game over - win!
                    GameEvents.emit('gameEnd', { reason: 'helicopter', success: true });
                }
                break;
        }
    }

    _spawn(game) {
        this.setState(AGENT_STATES.SEARCHING);
        
        // Start offscreen
        this.x = -10;
        this.y = randInt(10, game.world.height - 10);
        
        // Generate sweep pattern
        this.searchPattern = [];
        let curX = 10;
        let curY = this.y;
        
        for (let i = 0; i < 4; i++) {
            this.searchPattern.push({ x: curX, y: curY });
            curY = curY > game.world.height / 2 ? 10 : game.world.height - 10;
            this.searchPattern.push({ x: curX, y: curY });
            curX += 20;
        }
        
        const first = this.searchPattern.shift();
        this.targetX = first.x;
        this.targetY = first.y;
    }

    _checkForScout(scout, game) {
        // Can only see scout if:
        // 1. Helicopter is close enough (horizontally)
        // 2. Scout is in a clearing/path (not under trees)
        // 3. Scout is actively signaling
        
        const dist = distance(this.x, this.y, scout.x, scout.y);
        
        if (dist < 15) {
            const tile = game.world.getTile(scout.getTileX(), scout.getTileY());
            const inOpen = (tile === TILE_TYPES.CLEARING || tile === TILE_TYPES.PATH || tile === TILE_TYPES.EXIT);
            
            if (inOpen && scout.state === AGENT_STATES.SIGNALING) {
                // Spotted!
                this.setState(AGENT_STATES.HOVERING);
                this.targetX = scout.x;
                this.targetY = scout.y;
                this.actionTimer = 3; // Hover for 3 seconds before landing
                
                game.communication.say(this, game.communication.getHelicopterSound('spotted'), 'speech', 4);
            }
        }
    }

    _makeSound(game, type) {
        game.activeSounds.push({
            type: 'helicopter',
            x: this.x,
            y: this.y,
            volume: 2.5, // Very loud
            source: this
        });
    }
}

console.log('[Helicopter] Helicopter agent loaded');
