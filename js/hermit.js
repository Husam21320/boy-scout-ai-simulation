/* =============================================
   HERMIT.JS - Friendly NPC
   ============================================= */

class Hermit extends Agent {
    constructor(x, y) {
        super(x, y, 'Hermit', 'hermit');
        this.color = '#8A2BE2'; // Purple
        this.size = 0.8;
        this.moveSpeed = 1.0; // Slow

        this.homeX = x;
        this.homeY = y;
        
        this.state = AGENT_STATES.IDLE;
        this.actionTimer = rand(5, 15);
        this.hasGivenAdvice = false;
        this.interactionCooldown = 0;
    }

    update(dt, game) {
        super.update(dt, game);
        
        this.actionTimer -= dt;
        if (this.interactionCooldown > 0) this.interactionCooldown -= dt;

        switch (this.state) {
            case AGENT_STATES.IDLE:
                if (this.actionTimer <= 0) {
                    // Wander slightly around home
                    const tx = clamp(this.homeX + randInt(-3, 3), 2, game.world.width - 3);
                    const ty = clamp(this.homeY + randInt(-3, 3), 2, game.world.height - 3);
                    
                    if (isWalkable(game.world.getTile(tx, ty))) {
                        const path = game.pathfinder.findPath(this.getTileX(), this.getTileY(), tx, ty);
                        if (path) {
                            this.setPath(path);
                            this.setState(AGENT_STATES.ROAMING);
                        }
                    }
                    this.actionTimer = rand(10, 30); // Long pauses
                }
                break;

            case AGENT_STATES.ROAMING:
                if (this.followPath(dt) !== 'moving') {
                    this.setState(AGENT_STATES.IDLE);
                }
                break;
                
            case AGENT_STATES.TALKING:
                // Face the scout
                const scout = game.agents.find(a => a.type === 'scout');
                if (scout) {
                    this.facingAngle = Math.atan2(scout.y - this.y, scout.x - this.x);
                }
                
                if (this.actionTimer <= 0) {
                    this.setState(AGENT_STATES.IDLE);
                }
                break;
        }

        // Detect scout entering clearing
        if (this.state !== AGENT_STATES.TALKING && this.interactionCooldown <= 0) {
            const scout = game.agents.find(a => a.type === 'scout');
            if (scout && this.isNear(scout, 6)) {
                this.interact(scout, game);
            }
        }
    }

    interact(scout, game) {
        if (this.interactionCooldown > 0) return;
        
        this.setState(AGENT_STATES.TALKING);
        this.actionTimer = 8; // Talk for 8 seconds
        this.interactionCooldown = 60; // Don't interact again for a minute

        // Turn to face scout
        this.facingAngle = Math.atan2(scout.y - this.y, scout.x - this.x);

        if (!this.hasGivenAdvice) {
            // First meeting
            game.communication.say(this, game.communication.getHermitDialogue('greeting'), 'speech', 3);
            
            setTimeout(() => {
                const adviceText = game.communication.getHermitDialogue('advice');
                game.communication.say(this, adviceText, 'speech', 5);
                
                // Parse advice logic
                const advice = { type: 'general', text: adviceText };
                if (adviceText.includes('south')) {
                    advice.type = 'exitDirection';
                    advice.direction = { x: 0, y: 1 };
                } else if (adviceText.includes('river')) {
                    advice.type = 'riverAdvice';
                }
                
                scout.memory.recordAdvice(advice);
                this.hasGivenAdvice = true;
                
                // Maybe give food
                if (randChance(0.5)) {
                    setTimeout(() => {
                        game.communication.say(this, game.communication.getHermitDialogue('gift'), 'speech', 3);
                        scout.food = clamp(scout.food + 30, 0, 100);
                        scout.water = clamp(scout.water + 30, 0, 100);
                    }, 5500);
                }
            }, 3500);
        } else {
            // Subsequent meetings
            game.communication.say(this, "I've told you what I know. Be careful out there.", 'speech', 3);
        }
    }
}

console.log('[Hermit] Hermit NPC loaded');
