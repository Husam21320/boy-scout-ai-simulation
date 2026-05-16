/* =============================================
   UI.JS - HUD and Event Log Management
   ============================================= */

class UI {
    constructor(game) {
        this.game = game;
        
        // DOM Elements
        this.els = {
            time: document.getElementById('time-display'),
            timeIcon: document.getElementById('time-icon'),
            weather: document.getElementById('weather-display'),
            weatherIcon: document.getElementById('weather-icon'),
            temp: document.getElementById('temp-display'),
            
            healthBar: document.getElementById('bar-health'),
            foodBar: document.getElementById('bar-food'),
            waterBar: document.getElementById('bar-water'),
            energyBar: document.getElementById('bar-energy'),
            moraleBar: document.getElementById('bar-morale'),
            
            healthVal: document.getElementById('val-health'),
            foodVal: document.getElementById('val-food'),
            waterVal: document.getElementById('val-water'),
            energyVal: document.getElementById('val-energy'),
            moraleVal: document.getElementById('val-morale'),
            
            stateDisplay: document.getElementById('scout-state'),
            emotionDisplay: document.getElementById('scout-emotion'),
            
            eventLog: document.getElementById('event-log'),
            minimap: document.getElementById('minimap-canvas'),
            
            speedBtn: document.getElementById('speed-btn'),
            pauseBtn: document.getElementById('pause-btn'),
            restartBtn: document.getElementById('restart-btn'),
            
            endScreen: document.getElementById('end-screen'),
            endTitle: document.getElementById('end-title'),
            endMessage: document.getElementById('end-message'),
            endIcon: document.getElementById('end-icon'),
            endStats: document.getElementById('end-stats'),
            replayBtn: document.getElementById('replay-btn')
        };
        
        this.minimapCtx = this.els.minimap.getContext('2d');
        
        // Setup listeners
        this._setupListeners();
        
        // Subscribe to game events
        GameEvents.on('speech', e => this.logEvent(`${e.agentName}: "${e.text}"`, 'speech'));
        GameEvents.on('stateChange', e => {
            if (e.agent === 'Boy Scout') {
                this.els.stateDisplay.textContent = this._formatState(e.to);
            }
        });
        GameEvents.on('emotionChange', e => {
            if (e.agent === 'Boy Scout') {
                this.els.emotionDisplay.textContent = this._formatEmotion(e.emotion);
            }
        });
        GameEvents.on('weatherChange', (w, i) => this.logEvent(`Weather changed to ${w}`, 'info'));
        GameEvents.on('coldSnap', t => this.logEvent(`Sudden temperature drop! It's freezing.`, 'danger'));
        GameEvents.on('damage', e => {
            if (e.agent === 'Boy Scout') {
                this.logEvent(`Took damage from ${e.source}!`, 'danger');
            }
        });
        GameEvents.on('gameEnd', e => this.showEndScreen(e));
        
        this.logEvent('Simulation started.', 'info');
    }

    update(dt) {
        if (!this.game.scout) return;

        // Update top bar
        const wInfo = this.game.weather.getWeatherInfo();
        this.els.time.textContent = wInfo.timeString;
        this.els.timeIcon.textContent = wInfo.timeIcon;
        this.els.weather.textContent = wInfo.weatherName;
        this.els.weatherIcon.textContent = wInfo.weatherIcon;
        this.els.temp.textContent = `${wInfo.temperature}°C`;

        // Update stats
        this._updateStat(this.game.scout.health, this.els.healthBar, this.els.healthVal);
        this._updateStat(this.game.scout.food, this.els.foodBar, this.els.foodVal);
        this._updateStat(this.game.scout.water, this.els.waterBar, this.els.waterVal);
        this._updateStat(this.game.scout.energy, this.els.energyBar, this.els.energyVal);
        this._updateStat(this.game.scout.morale, this.els.moraleBar, this.els.moraleVal);

        // Update minimap occasionally (every ~30 frames)
        if (Math.random() < 0.03) {
            this._drawMinimap();
        }
    }

    logEvent(message, type = 'info') {
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        
        const time = this.game.weather ? this.game.weather.getTimeString().split(' - ')[1] : '00:00';
        
        entry.innerHTML = `<span class="log-time">[${time}]</span> ${message}`;
        this.els.eventLog.appendChild(entry);
        
        // Auto scroll to bottom
        this.els.eventLog.scrollTop = this.els.eventLog.scrollHeight;
        
        // Keep log from growing infinitely
        if (this.els.eventLog.children.length > 50) {
            this.els.eventLog.removeChild(this.els.eventLog.firstChild);
        }
    }

    showEndScreen(result) {
        this.game.isPaused = true;
        this.els.endScreen.classList.remove('hidden');
        
        const content = this.els.endScreen.querySelector('.end-content');
        content.className = `end-content ${result.success ? 'end-victory' : 'end-defeat'}`;
        
        // Set titles and messages based on reason
        const endings = {
            exit: {
                icon: '🏆', title: 'Escaped!',
                msg: 'The scout successfully navigated out of the forest and found the road to safety.'
            },
            helicopter: {
                icon: '🚁', title: 'Rescued!',
                msg: 'The rescue helicopter spotted the scout\'s signals and landed safely.'
            },
            starvation: {
                icon: '💀', title: 'Starved to Death',
                msg: 'The scout ran out of food and could no longer continue.'
            },
            dehydration: {
                icon: '💀', title: 'Died of Dehydration',
                msg: 'Without water, the scout perished in the forest.'
            },
            exhaustion: {
                icon: '💀', title: 'Exhausted',
                msg: 'The scout collapsed from complete exhaustion and exposure.'
            },
            bear: {
                icon: '🐻', title: 'Mauled by a Bear',
                msg: 'The scout could not escape the bear attack.'
            },
            wolf: {
                icon: '🐺', title: 'Hunted by Wolves',
                msg: 'The scout fell victim to a wolf pack.'
            },
            snake: {
                icon: '🐍', title: 'Snake Bite',
                msg: 'A venomous snake strike ended the journey.'
            },
            unknown: {
                icon: '💀', title: 'Perished',
                msg: 'The scout did not survive the wilderness.'
            }
        };

        const ending = endings[result.reason] || endings.unknown;
        
        this.els.endIcon.textContent = ending.icon;
        this.els.endTitle.textContent = ending.title;
        this.els.endMessage.textContent = ending.msg;
        
        // Populate stats
        const s = this.game.scout;
        const totalTiles = this.game.world.width * this.game.world.height;
        const exploredPercent = s.memory.getExplorationPercent(totalTiles);
        
        this.els.endStats.innerHTML = `
            <div class="end-stat">
                <div class="end-stat-label">Days Survived</div>
                <div class="end-stat-value">${this.game.weather.day}</div>
            </div>
            <div class="end-stat">
                <div class="end-stat-label">Explored</div>
                <div class="end-stat-value">${exploredPercent}%</div>
            </div>
            <div class="end-stat">
                <div class="end-stat-label">Health</div>
                <div class="end-stat-value" style="color:${s.health>0?'var(--accent-green)':'var(--accent-red)'}">${Math.floor(s.health)}</div>
            </div>
            <div class="end-stat">
                <div class="end-stat-label">Advice Found</div>
                <div class="end-stat-value">${s.memory.learned.hermitAdviceReceived ? 'Yes' : 'No'}</div>
            </div>
        `;
    }

    _updateStat(value, barEl, valEl) {
        barEl.style.width = `${value}%`;
        valEl.textContent = Math.floor(value);
    }

    _formatState(state) {
        const words = state.replace(/([A-Z])/g, ' $1').trim().toLowerCase();
        return words.charAt(0).toUpperCase() + words.slice(1);
    }

    _formatEmotion(emotion) {
        const icons = {
            calm: '😐', anxious: '😟', scared: '😨',
            happy: '🙂', desperate: '😫', relieved: '😌'
        };
        return `${icons[emotion] || '😐'} ${emotion.charAt(0).toUpperCase() + emotion.slice(1)}`;
    }

    _drawMinimap() {
        const ctx = this.minimapCtx;
        const w = this.els.minimap.width;
        const h = this.els.minimap.height;
        const worldW = this.game.world.width;
        const worldH = this.game.world.height;
        
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        
        const sx = w / worldW;
        const sy = h / worldH;
        
        // Draw visited areas
        const scout = this.game.scout;
        if (!scout) return;

        for (const key in scout.memory.visited) {
            const [x, y] = key.split(',').map(Number);
            const type = scout.memory.visited[key].type;
            
            if (type === TILE_TYPES.WATER) ctx.fillStyle = '#5b9bd5';
            else if (type === TILE_TYPES.PATH) ctx.fillStyle = '#d4a76a';
            else if (type === TILE_TYPES.EXIT) ctx.fillStyle = '#e8b855';
            else ctx.fillStyle = '#4a7c59'; // grass/trees
            
            ctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
        }

        // Draw scout
        ctx.fillStyle = '#e8d44d';
        ctx.beginPath();
        ctx.arc(scout.x * sx, scout.y * sy, 3, 0, Math.PI*2);
        ctx.fill();
    }

    _setupListeners() {
        this.els.speedBtn.addEventListener('click', () => {
            if (this.game.timeScale === 1) {
                this.game.timeScale = 2;
                this.els.speedBtn.textContent = '▶▶ 2x';
            } else if (this.game.timeScale === 2) {
                this.game.timeScale = 4;
                this.els.speedBtn.textContent = '▶▶▶ 4x';
            } else {
                this.game.timeScale = 1;
                this.els.speedBtn.textContent = '▶ 1x';
            }
        });

        this.els.pauseBtn.addEventListener('click', () => {
            this.game.isPaused = !this.game.isPaused;
            this.els.pauseBtn.textContent = this.game.isPaused ? '▶' : '⏸';
            this.els.pauseBtn.classList.toggle('active', this.game.isPaused);
        });

        const restart = () => {
            window.location.reload();
        };

        this.els.restartBtn.addEventListener('click', restart);
        this.els.replayBtn.addEventListener('click', restart);
        
        document.getElementById('back-btn').addEventListener('click', restart);
    }
}

console.log('[UI] HUD and Event Log loaded');
