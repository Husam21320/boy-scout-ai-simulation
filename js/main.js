/* 
   MAIN.JS - Game Loop & Initialization
    */

class Game {
    constructor() {
        this.world = null;
        this.pathfinder = null;
        this.weather = null;
        this.perception = null;
        this.communication = null;
        
        this.agents = [];
        this.scout = null;
        this.activeSounds = [];
        
        this.renderer = null;
        this.ui = null;
        
        this.lastTime = 0;
        this.timeScale = 1; // 1x, 2x, 4x
        this.isPaused = false;
        
        this.isRunning = false;
        this.hasEnded = false;
    }

    init() {
        console.log('Initializing Boy Scout Adventure...');
        
        // Setup core systems
        this.world = new World();
        this.pathfinder = new Pathfinder(this.world);
        this.weather = new WeatherSystem();
        this.perception = new PerceptionSystem();
        this.communication = new CommunicationSystem();
        
        // Spawn agents based on world generation
        this._spawnAgents();
        
        // Setup rendering & UI
        const canvas = document.getElementById('game-canvas');
        this.renderer = new Renderer(canvas, this);
        this.ui = new UI(this);
        
        // Setup game end listener
        GameEvents.on('gameEnd', (e) => {
            this.hasEnded = true;
            setTimeout(() => { this.isPaused = true; }, 500);
        });

        // Add intro event
        setTimeout(() => {
            GameEvents.emit('speech', { agentName: 'System', text: 'Simulation initialized. Scout deployed.', type: 'info' });
        }, 1000);

        // ==========================================
        // TEST PLAN 5 OVERRIDE (Predator Fleeing)
        // ==========================================
        this.scout.x = 20;
        this.scout.y = 20;
        this.scout.water = 5; // Dangerously thirsty
        
        // Clear a straight path to water
        for(let x = 20; x <= 30; x++) this.world.setTile(x, 20, TILE_TYPES.GRASS);
        this.world.setTile(30, 20, TILE_TYPES.WATER);
        this.world.setTile(29, 20, TILE_TYPES.GRASS);
        this.scout.memory.recordResource(29, 20, 'water'); // Remembers water is to the right
        
        // Wait 2 seconds (so he starts walking to water), then spawn a bear in his way!
        setTimeout(() => {
            const bear = new Bear(26, 20);
            this.agents.push(bear);
            GameEvents.emit('speech', { agentName: 'System', text: 'BEAR SPAWNED!', type: 'danger' });
        }, 2000);
    }

    _spawnAgents() {
        // 1. Spawn Scout
        if (this.world.specialLocations.scoutStart) {
            const start = this.world.specialLocations.scoutStart;
            this.scout = new Scout(start.x, start.y);
            this.agents.push(this.scout);
        } else {
            // Fallback
            this.scout = new Scout(this.world.width/2, 10);
            this.agents.push(this.scout);
        }

        // 2. Spawn Hermit
        if (this.world.specialLocations.hermitClearing) {
            const hc = this.world.specialLocations.hermitClearing;
            this.agents.push(new Hermit(hc.x, hc.y));
        }

        // 3. Spawn Animals near caves/water
        const usedLocations = new Set();
        
        // Bear near a cave
        if (this.world.specialLocations.caves.length > 0) {
            const cave = this.world.specialLocations.caves[0];
            this.agents.push(new Bear(cave.x + 2, cave.y + 2));
            usedLocations.add(`${cave.x},${cave.y}`);
        }

        // Wolf in deep forest
        let wolfSpawned = false;
        for (let attempt = 0; attempt < 50; attempt++) {
            const wx = randInt(10, this.world.width - 10);
            const wy = randInt(20, this.world.height - 20);
            if (this.world.getTile(wx, wy) === TILE_TYPES.DENSE_TREE && distance(wx, wy, this.scout.x, this.scout.y) > 20) {
                this.agents.push(new Wolf(wx, wy));
                wolfSpawned = true;
                break;
            }
        }

        // Snake near water/rocks
        if (this.world.specialLocations.waterSources.length > 0) {
            const water = randChoice(this.world.specialLocations.waterSources);
            this.agents.push(new Snake(water.x, water.y));
        }

        // 4. Helicopter (spawns offscreen, handled by its own update)
        this.agents.push(new Helicopter());

        console.log(`Spawned ${this.agents.length} agents`);
    }

    start() {
        this.isRunning = true;
        this.lastTime = performance.now();
        requestAnimationFrame((t) => this.loop(t));
    }

    loop(timestamp) {
        if (!this.isRunning) return;

        // Calculate delta time in seconds, capped at 0.1s to prevent huge jumps
        let dt = (timestamp - this.lastTime) / 1000;
        dt = Math.min(dt, 0.1);
        this.lastTime = timestamp;

        if (!this.isPaused && !this.hasEnded) {
            // Apply time scale
            const scaledDt = dt * this.timeScale;

            // Update systems
            this.weather.update(scaledDt);
            
            // Clear old sounds
            this.activeSounds = [];

            // Update agents
            for (const agent of this.agents) {
                agent.update(scaledDt, this);
            }

            // Update communication bubbles
            this.communication.update(scaledDt);

            // Update UI
            this.ui.update(scaledDt);
        }

        

        // Always render (even if paused)
        this.renderer.render(dt);

        requestAnimationFrame((t) => this.loop(t));
    }

}

// ---- Application Entry Point ----

document.addEventListener('DOMContentLoaded', () => {
    const titleScreen = document.getElementById('title-screen');
    const gameScreen = document.getElementById('game-screen');
    const startBtn = document.getElementById('start-btn');
    const infoBtn = document.getElementById('info-btn');

    let gameStarted = false;

    startBtn.addEventListener('click', () => {
        if (gameStarted) return;
        gameStarted = true;

        // Transition screens
        titleScreen.style.opacity = '0';
        setTimeout(() => {
            titleScreen.classList.add('hidden');
            gameScreen.classList.remove('hidden');
            gameScreen.style.opacity = '0';
            
            // Force reflow
            void gameScreen.offsetWidth;
            
            gameScreen.style.transition = 'opacity 1s ease';
            gameScreen.style.opacity = '1';
            
            // Init and start game
            const game = new Game();
            game.init();
            game.start();
        }, 500);
    });

    infoBtn.addEventListener('click', () => {
        alert(
            "AI Traits Demonstrated:\n\n" +
            "1. Cone of Vision: Fog of war hides unseen areas.\n" +
            "2. NLP Comm: Agents speak in contextual speech bubbles.\n" +
            "3. Emotion: Scout mood changes based on needs/events.\n" +
            "4. Learning: Scout remembers visited areas and dangers.\n" +
            "5. Pathfinding: A* algorithm avoids known threats.\n" +
            "6. Decision Making: Utility-based needs evaluation."
        );
    });
});
