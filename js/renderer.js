/* =============================================
   RENDERER.JS - Canvas 2D Rendering Engine
   ============================================= */

class Renderer {
    constructor(canvas, game) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false }); // Optimize
        this.game = game;
        
        this.width = canvas.width;
        this.height = canvas.height;
        
        // Camera
        this.camera = { x: 0, y: 0, zoom: 1 };
        
        // Caching
        this.tileCache = document.createElement('canvas');
        this.tileCtx = this.tileCache.getContext('2d', { alpha: false });
        this.cacheDirty = true;
        
        // Offscreen fog canvas
        this.fogCanvas = document.createElement('canvas');
        this.fogCtx = this.fogCanvas.getContext('2d');
        
        // Particles
        this.particles = [];
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        
        this.fogCanvas.width = this.width;
        this.fogCanvas.height = this.height;
        
        if (this.game && this.game.world) {
            this.tileCache.width = this.game.world.width * TILE_SIZE;
            this.tileCache.height = this.game.world.height * TILE_SIZE;
            this.cacheDirty = true;
        }
    }

    render(dt) {
        if (!this.game || !this.game.world) return;

        if (this.cacheDirty) this._renderTileCache();

        this._updateCamera();
        this._updateParticles(dt);

        const scout = this.game.agents.find(a => a.type === 'scout');

        // Clear
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.width, this.height);

        this.ctx.save();
        
        // Apply camera transform
        this.ctx.translate(this.width / 2, this.height / 2);
        this.ctx.scale(this.camera.zoom, this.camera.zoom);
        this.ctx.translate(-this.camera.x * TILE_SIZE, -this.camera.y * TILE_SIZE);

        // 1. Draw cached map
        this.ctx.drawImage(this.tileCache, 0, 0);

        // 2. Draw agents
        // Sort by Y for simple depth sorting
        const sortedAgents = [...this.game.agents].sort((a, b) => a.y - b.y);
        for (const agent of sortedAgents) {
            // Only draw if explored (unless it's the scout)
            const tileX = Math.floor(agent.x);
            const tileY = Math.floor(agent.y);
            const isExplored = scout ? scout.memory.hasVisited(tileX, tileY) : true;
            
            if (isExplored || agent.type === 'scout') {
                this._drawAgent(agent);
            }
        }

        // 3. Draw particles (weather effects)
        this._drawParticles();

        this.ctx.restore(); // Restore camera transform

        // 4. Draw Lighting & Fog of War (Screen Space)
        this._drawLightingAndFog(scout);

        // 5. Draw Speech Bubbles (Screen Space)
        this._drawSpeechBubbles();

        // 6. Draw Screen Flashes
        this._drawScreenEffects();
    }

    _updateCamera() {
        const scout = this.game.agents.find(a => a.type === 'scout');
        if (scout) {
            // Smooth camera follow
            this.camera.x = lerp(this.camera.x, scout.x, 0.1);
            this.camera.y = lerp(this.camera.y, scout.y, 0.1);
        }
        
        // Clamp camera
        const halfW = (this.width / 2) / TILE_SIZE / this.camera.zoom;
        const halfH = (this.height / 2) / TILE_SIZE / this.camera.zoom;
        
        this.camera.x = clamp(this.camera.x, halfW, this.game.world.width - halfW);
        this.camera.y = clamp(this.camera.y, halfH, this.game.world.height - halfH);
    }

    _renderTileCache() {
        this.tileCtx.fillStyle = '#000';
        this.tileCtx.fillRect(0, 0, this.tileCache.width, this.tileCache.height);

        for (let y = 0; y < this.game.world.height; y++) {
            for (let x = 0; x < this.game.world.width; x++) {
                const tile = this.game.world.getTile(x, y);
                const color = this.game.world.getTileColor(tile);
                
                this.tileCtx.fillStyle = color;
                this.tileCtx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
                
                // Add details
                const detailColor = this.game.world.getTileDetail(tile, x, y);
                if (detailColor) {
                    this.tileCtx.fillStyle = detailColor;
                    this.tileCtx.fillRect(x * TILE_SIZE + 4, y * TILE_SIZE + 4, TILE_SIZE - 8, TILE_SIZE - 8);
                }

                // Trees
                if (tile === TILE_TYPES.TREE || tile === TILE_TYPES.DENSE_TREE) {
                    this.tileCtx.fillStyle = 'rgba(0,0,0,0.2)'; // Shadow
                    this.tileCtx.beginPath();
                    this.tileCtx.arc(x * TILE_SIZE + TILE_SIZE/2, y * TILE_SIZE + TILE_SIZE/2 + 6, TILE_SIZE/2, 0, Math.PI*2);
                    this.tileCtx.fill();
                    
                    this.tileCtx.fillStyle = tile === TILE_TYPES.DENSE_TREE ? '#14301d' : '#224a30';
                    this.tileCtx.beginPath();
                    this.tileCtx.arc(x * TILE_SIZE + TILE_SIZE/2, y * TILE_SIZE + TILE_SIZE/2, TILE_SIZE/2.2, 0, Math.PI*2);
                    this.tileCtx.fill();
                }
                
                // Berries
                if (tile === TILE_TYPES.BERRIES) {
                    this.tileCtx.fillStyle = '#ff3366';
                    this.tileCtx.beginPath();
                    this.tileCtx.arc(x * TILE_SIZE + 8, y * TILE_SIZE + 8, 3, 0, Math.PI*2);
                    this.tileCtx.arc(x * TILE_SIZE + 24, y * TILE_SIZE + 12, 3, 0, Math.PI*2);
                    this.tileCtx.arc(x * TILE_SIZE + 16, y * TILE_SIZE + 20, 3, 0, Math.PI*2);
                    this.tileCtx.fill();
                }
            }
        }
        this.cacheDirty = false;
    }

    _drawAgent(agent) {
        const px = agent.x * TILE_SIZE;
        const py = agent.y * TILE_SIZE;
        const radius = (agent.size * TILE_SIZE) / 2;

        this.ctx.save();
        this.ctx.translate(px, py);
        
        // Shadow
        this.ctx.fillStyle = 'rgba(0,0,0,0.4)';
        this.ctx.beginPath();
        this.ctx.ellipse(0, radius * 0.8, radius * 0.8, radius * 0.4, 0, 0, Math.PI*2);
        this.ctx.fill();

        // Rotate for facing direction
        this.ctx.rotate(agent.facingAngle - Math.PI/2); // -90 deg because 0 is right, but sprite is "up"

        // Body
        this.ctx.fillStyle = agent.flashTimer > 0 ? '#ff0000' : agent.color;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, radius, 0, Math.PI * 2);
        this.ctx.fill();

        // Direction indicator (nose/face)
        this.ctx.fillStyle = '#000';
        this.ctx.beginPath();
        this.ctx.arc(0, radius * 0.6, radius * 0.3, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Specific agent details
        if (agent.type === 'scout') {
            // Backpack
            this.ctx.fillStyle = '#6b5133';
            this.ctx.fillRect(-radius*0.8, -radius, radius*1.6, radius);
            
            // Emotion aura/particles
            if (agent.emotion === EMOTIONS.SCARED) {
                // Sweat drops
                if (Math.floor(agent.animTimer * 5) % 2 === 0) {
                    this.ctx.fillStyle = '#88ccff';
                    this.ctx.beginPath();
                    this.ctx.arc(radius, 0, 3, 0, Math.PI*2);
                    this.ctx.fill();
                }
            } else if (agent.emotion === EMOTIONS.ANXIOUS) {
                this.ctx.strokeStyle = '#a855f7';
                this.ctx.lineWidth = 2;
                this.ctx.strokeRect(-radius-2, -radius-2, radius*2+4, radius*2+4);
            }
        } else if (agent.type === 'bear') {
            // Ears
            this.ctx.fillStyle = agent.color;
            this.ctx.beginPath();
            this.ctx.arc(-radius*0.7, -radius*0.5, radius*0.4, 0, Math.PI*2);
            this.ctx.arc(radius*0.7, -radius*0.5, radius*0.4, 0, Math.PI*2);
            this.ctx.fill();
        }

        this.ctx.restore();
        
        // Draw state icon above head
        if (agent.state === AGENT_STATES.RESTING) {
            this.ctx.fillStyle = '#fff';
            this.ctx.font = '16px monospace';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('Zzz', px, py - radius - 10);
        } else if (agent.state === AGENT_STATES.FLEEING || agent.state === AGENT_STATES.CHARGING) {
            this.ctx.fillStyle = '#ff0000';
            this.ctx.font = '16px monospace';
            this.ctx.textAlign = 'center';
            this.ctx.fillText('!', px, py - radius - 10);
        }
    }

    _updateParticles(dt) {
        const weather = this.game.weather.weather;
        const intensity = this.game.weather.weatherIntensity;
        
        // Spawn weather particles
        if (weather === WEATHER_STATES.RAIN || weather === WEATHER_STATES.STORM) {
            const spawnRate = weather === WEATHER_STATES.STORM ? 10 * intensity : 5 * intensity;
            for (let i = 0; i < spawnRate; i++) {
                // Spawn in view range
                const vx = this.camera.x + (Math.random() - 0.5) * (this.width / TILE_SIZE / this.camera.zoom + 10);
                const vy = this.camera.y + (Math.random() - 0.5) * (this.height / TILE_SIZE / this.camera.zoom + 10) - 10;
                
                this.particles.push({
                    x: vx, y: vy,
                    vx: 0.5 + Math.random(),
                    vy: 15 + Math.random() * 5,
                    life: 1.0,
                    type: 'rain'
                });
            }
        }

        // Update existing
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }
    }

    _drawParticles() {
        this.ctx.fillStyle = 'rgba(150, 200, 255, 0.6)';
        for (const p of this.particles) {
            if (p.type === 'rain') {
                this.ctx.fillRect(p.x * TILE_SIZE, p.y * TILE_SIZE, 2, 8);
            }
        }
    }

    _drawLightingAndFog(scout) {
        if (!scout) return;

        // Clear fog canvas with ambient darkness
        const ambient = this.game.weather.getAmbientLight();
        
        // Base fog of war (explored areas are dark, unexplored are pitch black)
        this.fogCtx.fillStyle = `rgba(0, 0, 0, ${1 - ambient * 0.3})`;
        this.fogCtx.fillRect(0, 0, this.width, this.height);

        this.fogCtx.save();
        
        // Apply camera transform to fog canvas
        this.fogCtx.translate(this.width / 2, this.height / 2);
        this.fogCtx.scale(this.camera.zoom, this.camera.zoom);
        this.fogCtx.translate(-this.camera.x * TILE_SIZE, -this.camera.y * TILE_SIZE);

        // "Punch out" explored areas to be lighter
        this.fogCtx.globalCompositeOperation = 'destination-out';
        this.fogCtx.fillStyle = `rgba(0, 0, 0, 0.4)`; // amount of darkness to remove
        
        // Draw all explored tiles
        for (const key in scout.memory.visited) {
            const [x, y] = key.split(',').map(Number);
            // Optimization: Only draw if on screen
            if (this._isTileOnScreen(x, y)) {
                this.fogCtx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
        }

        // "Punch out" active vision cone to be fully lit
        this.fogCtx.globalCompositeOperation = 'destination-out';
        this.fogCtx.fillStyle = `rgba(0, 0, 0, ${1.0})`; // Remove all darkness
        
        for (const key of scout.visibleTiles) {
            const [x, y] = key.split(',').map(Number);
            // Draw circle instead of square for smoother vision edge
            this.fogCtx.beginPath();
            this.fogCtx.arc(x * TILE_SIZE + TILE_SIZE/2, y * TILE_SIZE + TILE_SIZE/2, TILE_SIZE * 0.7, 0, Math.PI*2);
            this.fogCtx.fill();
        }

        // Draw vision cone highlight (additive)
        this.fogCtx.globalCompositeOperation = 'source-over';
        this.fogCtx.fillStyle = `rgba(255, 255, 200, ${ambient < 0.5 ? 0.1 : 0.0})`;
        for (const key of scout.visibleTiles) {
            const [x, y] = key.split(',').map(Number);
            this.fogCtx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }

        this.fogCtx.restore();

        // Draw fog overlay onto main canvas
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.drawImage(this.fogCanvas, 0, 0);

        // Draw heavy fog effect if weather is fog
        if (this.game.weather.weather === WEATHER_STATES.FOG) {
            const intensity = this.game.weather.weatherIntensity;
            this.ctx.fillStyle = `rgba(200, 210, 220, ${intensity * 0.6})`;
            this.ctx.fillRect(0, 0, this.width, this.height);
        }
    }

    _isTileOnScreen(x, y) {
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        const pad = TILE_SIZE * 2;
        
        const screenX = (px - this.camera.x * TILE_SIZE) * this.camera.zoom + this.width / 2;
        const screenY = (py - this.camera.y * TILE_SIZE) * this.camera.zoom + this.height / 2;
        
        return screenX > -pad && screenX < this.width + pad &&
               screenY > -pad && screenY < this.height + pad;
    }

    _drawSpeechBubbles() {
        const bubbles = this.game.communication.getActiveBubbles();
        
        this.ctx.save();
        this.ctx.textAlign = 'center';
        
        for (const b of bubbles) {
            if (b.opacity <= 0) continue;
            
            // Screen coords
            const sx = (b.x * TILE_SIZE - this.camera.x * TILE_SIZE) * this.camera.zoom + this.width / 2;
            const sy = (b.y * TILE_SIZE - this.camera.y * TILE_SIZE) * this.camera.zoom + this.height / 2;
            
            const textToDraw = b.text.substring(0, b.displayedChars);
            if (textToDraw.length === 0) continue;

            this.ctx.globalAlpha = b.opacity;
            
            // Float up animation
            const yOffset = -40 - (b.elapsed * 10);
            
            // Bubble background
            this.ctx.font = 'bold 12px Inter, sans-serif';
            const metrics = this.ctx.measureText(b.text); // Measure full text for box size
            const padding = 10;
            const boxW = Math.max(60, metrics.width + padding * 2);
            const boxH = 30;
            
            // Style based on type
            if (b.type === 'thought') {
                this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
                this.ctx.strokeStyle = '#64748b';
            } else if (b.type === 'shout') {
                this.ctx.fillStyle = 'rgba(255, 200, 200, 0.9)';
                this.ctx.strokeStyle = '#ef4444';
                this.ctx.font = 'bold 14px Inter, sans-serif';
            } else if (b.type === 'sound') {
                this.ctx.fillStyle = 'rgba(200, 200, 255, 0.8)';
                this.ctx.strokeStyle = '#3b82f6';
                this.ctx.font = 'italic 12px Inter, sans-serif';
            } else {
                // Normal speech
                this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                this.ctx.strokeStyle = '#94a3b8';
            }

            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.roundRect(sx - boxW/2, sy + yOffset - boxH, boxW, boxH, 8);
            this.ctx.fill();
            this.ctx.stroke();

            // Tail
            if (b.type !== 'sound') {
                this.ctx.beginPath();
                this.ctx.moveTo(sx - 5, sy + yOffset);
                this.ctx.lineTo(sx + 5, sy + yOffset);
                this.ctx.lineTo(sx, sy + yOffset + 8);
                this.ctx.fill();
                this.ctx.stroke();
            }

            // Text
            this.ctx.fillStyle = '#0f172a';
            this.ctx.fillText(textToDraw, sx, sy + yOffset - 10);
        }
        
        this.ctx.restore();
    }

    _drawScreenEffects() {
        if (this.game.weather.lightning.flash > 0) {
            this.ctx.fillStyle = `rgba(255, 255, 255, ${this.game.weather.lightning.flash * 0.8})`;
            this.ctx.fillRect(0, 0, this.width, this.height);
        }
    }
}

console.log('[Renderer] Canvas rendering engine loaded');
