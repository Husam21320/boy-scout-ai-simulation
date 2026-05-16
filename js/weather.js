/* =============================================
   WEATHER.JS - Weather & Time of Day System
   ============================================= */

const TIME_OF_DAY = {
    DAWN: 'dawn',
    DAY: 'day',
    DUSK: 'dusk',
    NIGHT: 'night'
};

const WEATHER_STATES = {
    CLEAR: 'clear',
    CLOUDY: 'cloudy',
    RAIN: 'rain',
    STORM: 'storm',
    FOG: 'fog'
};

class WeatherSystem {
    constructor() {
        // Time: 0 = midnight, 0.25 = 6am, 0.5 = noon, 0.75 = 6pm
        this.gameTime = 0.333; // Start at ~8 AM
        this.day = 1;
        this.timeSpeed = 1 / 720; // 1 game-minute = ~1 real second at 60fps → full day cycle in 12 real minutes

        // Weather
        this.weather = WEATHER_STATES.CLEAR;
        this.weatherTimer = rand(30, 90); // Seconds until next weather change
        this.weatherIntensity = 0; // 0-1
        this.targetIntensity = 0;

        // Temperature (Celsius)
        this.temperature = 20;
        this.baseTemperature = 20;

        // Transition
        this.transitionProgress = 1;
        this.previousWeather = WEATHER_STATES.CLEAR;

        // Rain/storm particles managed by renderer
        this.raindrops = [];
        this.lightning = { active: false, timer: 0, flash: 0 };
    }

    update(dt) {
        // Update game time
        this.gameTime += this.timeSpeed * dt;
        if (this.gameTime >= 1) {
            this.gameTime -= 1;
            this.day++;
            GameEvents.emit('newDay', this.day);
        }

        // Update weather timer
        this.weatherTimer -= dt;
        if (this.weatherTimer <= 0) {
            this._changeWeather();
        }

        // Smooth weather intensity transition
        this.weatherIntensity = lerp(this.weatherIntensity, this.targetIntensity, dt * 0.5);
        this.transitionProgress = Math.min(1, this.transitionProgress + dt * 0.3);

        // Update temperature based on time and weather
        this._updateTemperature(dt);

        // Update lightning in storms
        if (this.weather === WEATHER_STATES.STORM) {
            this.lightning.timer -= dt;
            if (this.lightning.timer <= 0) {
                this.lightning.active = true;
                this.lightning.flash = 1;
                this.lightning.timer = rand(3, 12);
                GameEvents.emit('lightning');
            }
            if (this.lightning.flash > 0) {
                this.lightning.flash -= dt * 3;
                if (this.lightning.flash <= 0) {
                    this.lightning.active = false;
                }
            }
        }
    }

    _changeWeather() {
        this.previousWeather = this.weather;
        this.transitionProgress = 0;

        const tod = this.getTimeOfDay();

        // Weather transition probabilities based on current weather and time
        const transitions = {
            [WEATHER_STATES.CLEAR]: {
                [WEATHER_STATES.CLEAR]: 0.3,
                [WEATHER_STATES.CLOUDY]: 0.4,
                [WEATHER_STATES.FOG]: tod === TIME_OF_DAY.DAWN ? 0.3 : 0.1,
                [WEATHER_STATES.RAIN]: 0.1,
                [WEATHER_STATES.STORM]: 0.05
            },
            [WEATHER_STATES.CLOUDY]: {
                [WEATHER_STATES.CLEAR]: 0.25,
                [WEATHER_STATES.CLOUDY]: 0.2,
                [WEATHER_STATES.RAIN]: 0.35,
                [WEATHER_STATES.STORM]: 0.15,
                [WEATHER_STATES.FOG]: 0.05
            },
            [WEATHER_STATES.RAIN]: {
                [WEATHER_STATES.RAIN]: 0.3,
                [WEATHER_STATES.STORM]: 0.25,
                [WEATHER_STATES.CLOUDY]: 0.3,
                [WEATHER_STATES.CLEAR]: 0.1,
                [WEATHER_STATES.FOG]: 0.05
            },
            [WEATHER_STATES.STORM]: {
                [WEATHER_STATES.STORM]: 0.2,
                [WEATHER_STATES.RAIN]: 0.4,
                [WEATHER_STATES.CLOUDY]: 0.3,
                [WEATHER_STATES.CLEAR]: 0.05,
                [WEATHER_STATES.FOG]: 0.05
            },
            [WEATHER_STATES.FOG]: {
                [WEATHER_STATES.FOG]: 0.2,
                [WEATHER_STATES.CLEAR]: 0.3,
                [WEATHER_STATES.CLOUDY]: 0.3,
                [WEATHER_STATES.RAIN]: 0.15,
                [WEATHER_STATES.STORM]: 0.05
            }
        };

        const probs = transitions[this.weather] || transitions[WEATHER_STATES.CLEAR];
        const states = Object.keys(probs);
        const weights = Object.values(probs);

        this.weather = weightedChoice(states, weights);

        // Set intensity
        switch (this.weather) {
            case WEATHER_STATES.CLEAR:
                this.targetIntensity = 0;
                break;
            case WEATHER_STATES.CLOUDY:
                this.targetIntensity = rand(0.2, 0.4);
                break;
            case WEATHER_STATES.RAIN:
                this.targetIntensity = rand(0.4, 0.7);
                break;
            case WEATHER_STATES.STORM:
                this.targetIntensity = rand(0.7, 1.0);
                break;
            case WEATHER_STATES.FOG:
                this.targetIntensity = rand(0.5, 0.8);
                break;
        }

        // Set timer for next weather change
        this.weatherTimer = rand(20, 60);

        GameEvents.emit('weatherChange', this.weather, this.weatherIntensity);
    }

    _updateTemperature(dt) {
        const tod = this.getTimeOfDay();
        let targetTemp = this.baseTemperature;

        // Time of day affects temperature
        switch (tod) {
            case TIME_OF_DAY.DAWN: targetTemp -= 3; break;
            case TIME_OF_DAY.DAY: targetTemp += 3; break;
            case TIME_OF_DAY.DUSK: targetTemp -= 1; break;
            case TIME_OF_DAY.NIGHT: targetTemp -= 8; break;
        }

        // Weather affects temperature
        if (this.weather === WEATHER_STATES.RAIN) targetTemp -= 3;
        if (this.weather === WEATHER_STATES.STORM) targetTemp -= 6;
        if (this.weather === WEATHER_STATES.FOG) targetTemp -= 2;

        // Random cold snaps
        if (randChance(0.0005)) {
            this.baseTemperature -= rand(5, 10);
            GameEvents.emit('coldSnap', this.temperature);
        }

        // Slowly return base temp to normal
        this.baseTemperature = lerp(this.baseTemperature, 18, dt * 0.01);

        this.temperature = lerp(this.temperature, targetTemp, dt * 0.1);
    }

    getTimeOfDay() {
        const t = this.gameTime;
        if (t >= 0.2 && t < 0.3) return TIME_OF_DAY.DAWN;
        if (t >= 0.3 && t < 0.72) return TIME_OF_DAY.DAY;
        if (t >= 0.72 && t < 0.8) return TIME_OF_DAY.DUSK;
        return TIME_OF_DAY.NIGHT;
    }

    /**
     * Get ambient light level (0 = total darkness, 1 = full daylight)
     */
    getAmbientLight() {
        const t = this.gameTime;
        let light;

        if (t >= 0.25 && t < 0.35) {
            // Dawn transition
            light = (t - 0.25) / 0.1;
        } else if (t >= 0.35 && t < 0.7) {
            // Full day
            light = 1;
        } else if (t >= 0.7 && t < 0.8) {
            // Dusk transition
            light = 1 - (t - 0.7) / 0.1;
        } else {
            // Night
            light = 0.1;
        }

        // Weather reduces light
        if (this.weather === WEATHER_STATES.CLOUDY) light *= 0.8;
        if (this.weather === WEATHER_STATES.RAIN) light *= 0.6;
        if (this.weather === WEATHER_STATES.STORM) light *= 0.35;
        if (this.weather === WEATHER_STATES.FOG) light *= 0.5;

        // Lightning flash
        if (this.lightning.flash > 0) {
            light = Math.max(light, this.lightning.flash * 0.9);
        }

        return clamp(light, 0.05, 1);
    }

    /**
     * Get vision range modifier (0-1)
     */
    getVisionModifier() {
        let mod = this.getAmbientLight();

        if (this.weather === WEATHER_STATES.FOG) mod *= 0.4;
        if (this.weather === WEATHER_STATES.RAIN) mod *= 0.7;
        if (this.weather === WEATHER_STATES.STORM) mod *= 0.5;

        return clamp(mod, 0.15, 1);
    }

    /**
     * Get hearing modifier (0-1, lower = harder to hear)
     */
    getHearingModifier() {
        let mod = 1;

        if (this.weather === WEATHER_STATES.RAIN) mod *= 0.7;
        if (this.weather === WEATHER_STATES.STORM) mod *= 0.3;
        if (this.weather === WEATHER_STATES.FOG) mod *= 1.1; // Fog slightly enhances hearing

        return clamp(mod, 0.2, 1.1);
    }

    /**
     * Get formatted time string
     */
    getTimeString() {
        const totalMinutes = Math.floor(this.gameTime * 1440); // 24 * 60
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `Day ${this.day} - ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }

    /**
     * Get weather display info
     */
    getWeatherInfo() {
        const icons = {
            [WEATHER_STATES.CLEAR]: '☀️',
            [WEATHER_STATES.CLOUDY]: '☁️',
            [WEATHER_STATES.RAIN]: '🌧️',
            [WEATHER_STATES.STORM]: '⛈️',
            [WEATHER_STATES.FOG]: '🌫️'
        };

        const names = {
            [WEATHER_STATES.CLEAR]: 'Clear',
            [WEATHER_STATES.CLOUDY]: 'Cloudy',
            [WEATHER_STATES.RAIN]: 'Rain',
            [WEATHER_STATES.STORM]: 'Storm',
            [WEATHER_STATES.FOG]: 'Foggy'
        };

        const todIcons = {
            [TIME_OF_DAY.DAWN]: '🌅',
            [TIME_OF_DAY.DAY]: '☀️',
            [TIME_OF_DAY.DUSK]: '🌇',
            [TIME_OF_DAY.NIGHT]: '🌙'
        };

        return {
            weatherIcon: icons[this.weather],
            weatherName: names[this.weather],
            timeIcon: todIcons[this.getTimeOfDay()],
            timeString: this.getTimeString(),
            temperature: Math.round(this.temperature)
        };
    }

    /**
     * Get total elapsed game hours
     */
    getElapsedHours() {
        return (this.day - 1) * 24 + this.gameTime * 24;
    }
}

console.log('[Weather] Weather & time system loaded');
