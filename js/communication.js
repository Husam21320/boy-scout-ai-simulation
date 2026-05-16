/* =============================================
   COMMUNICATION.JS - Speech Bubble / NLP System
   ============================================= */

class CommunicationSystem {
    constructor() {
        this.activeBubbles = [];
        this.bubbleId = 0;

        // Contextual dialogue banks
        this.dialogues = {
            // Scout speech based on state and emotion
            scout: {
                exploring: {
                    calm: [
                        "Let me check this direction...",
                        "I should keep moving south.",
                        "The path continues this way.",
                        "I need to find a way out.",
                        "Keep going, you've got this.",
                        "Which way should I go?"
                    ],
                    anxious: [
                        "I'm not sure about this...",
                        "These woods feel endless...",
                        "How long have I been walking?",
                        "I need to stay focused.",
                        "Every tree looks the same..."
                    ],
                    scared: [
                        "What was that sound?!",
                        "I need to be careful here...",
                        "I don't like this place...",
                        "Please let me find the way out...",
                        "Stay calm... stay calm..."
                    ],
                    desperate: [
                        "I can't go on much longer...",
                        "Someone please help me!",
                        "I'm running out of supplies...",
                        "I have to make it out alive!"
                    ]
                },
                seekingWater: [
                    "I'm so thirsty... need water.",
                    "There must be a stream nearby.",
                    "I can hear water... somewhere.",
                    "I need to find water soon!"
                ],
                seekingFood: [
                    "My stomach is growling...",
                    "I need to find something to eat.",
                    "Are those berries edible?",
                    "I'm starving..."
                ],
                seekingShelter: [
                    "I need to find shelter fast!",
                    "A cave would be perfect right now.",
                    "I need to get out of this weather!",
                    "Must find somewhere safe..."
                ],
                fleeing: [
                    "RUN! Get away!",
                    "I have to escape!",
                    "Don't look back, just run!",
                    "It's chasing me!"
                ],
                hiding: [
                    "...stay quiet...",
                    "*holds breath*",
                    "Please don't find me...",
                    "I'll wait here until it's safe..."
                ],
                resting: [
                    "I need to rest a bit...",
                    "Just a short break...",
                    "Saving my energy...",
                    "*yawns* So tired..."
                ],
                signaling: [
                    "HEY! DOWN HERE!",
                    "I can hear a helicopter!",
                    "OVER HERE! HELP!",
                    "*waves frantically*"
                ],
                foundWater: [
                    "Water! Finally!",
                    "A stream! Let me drink.",
                    "Fresh water at last!"
                ],
                foundFood: [
                    "Berries! These look edible.",
                    "Found some food!",
                    "This should keep me going."
                ],
                foundShelter: [
                    "A cave! I can shelter here.",
                    "This looks safe enough.",
                    "I'll rest here for a bit."
                ],
                foundExit: [
                    "Is that... a road?!",
                    "I can see the way out!",
                    "Finally! Freedom!"
                ],
                weatherReaction: {
                    rain: [
                        "Oh no, it's starting to rain!",
                        "I'm getting soaked...",
                        "Need to find cover from this rain."
                    ],
                    storm: [
                        "A storm is coming!",
                        "This is dangerous, I need shelter!",
                        "That lightning is too close!"
                    ],
                    fog: [
                        "Fog is rolling in...",
                        "I can barely see anything!",
                        "This fog is so thick..."
                    ],
                    cold: [
                        "It's freezing!",
                        "I'm so cold...",
                        "Brrr... temperature is dropping."
                    ],
                    clear: [
                        "The weather is clearing up!",
                        "Nice to see the sun again.",
                        "Much better visibility now."
                    ]
                },
                darkness: [
                    "It's getting dark...",
                    "I can barely see ahead.",
                    "Night is falling. I should find shelter."
                ],
                nearDeath: [
                    "I... I can't go on...",
                    "Everything is fading...",
                    "This might be the end..."
                ],
                learning: [
                    "I'll remember that!",
                    "Good to know...",
                    "I won't make that mistake again.",
                    "Now I know to avoid that area."
                ]
            },

            // Hermit speech
            hermit: {
                greeting: [
                    "Well now, what do we have here?",
                    "A visitor! It's been years...",
                    "Young one, you look lost.",
                    "Ah, another soul lost in these woods."
                ],
                advice: [
                    "Follow the river south, it leads to the road.",
                    "Avoid the deep forest at night — wolves hunt there.",
                    "If you hear a helicopter, find a clearing and signal!",
                    "The southern edge of the forest has exit paths.",
                    "Berry bushes can keep you going, but avoid the red ones near rocks.",
                    "Caves make good shelter, but check for bears first!"
                ],
                farewell: [
                    "Good luck out there, young one.",
                    "May the forest guide you safely.",
                    "Stay on the paths when you can!",
                    "Be brave. You'll make it."
                ],
                gift: [
                    "Here, take some of my provisions.",
                    "You need this more than I do.",
                    "A gift for a weary traveler."
                ]
            },

            // Animal sounds
            animals: {
                bear: {
                    idle: ["*rustling in bushes*"],
                    warning: ["GRRRROWL!", "*angry growl*", "ROAR!"],
                    stalking: ["*heavy breathing nearby*"],
                    charging: ["ROOOAR!", "*CHARGING*"]
                },
                wolf: {
                    idle: ["*howls in distance*"],
                    warning: ["*growls menacingly*", "*bares teeth*"],
                    stalking: ["*low growl*", "*circling*"],
                    charging: ["*SNARL*", "*lunges forward!*"]
                },
                snake: {
                    idle: ["*hissss*"],
                    warning: ["*rattle rattle*", "*HISS*"],
                    stalking: ["*slithering sounds*"],
                    charging: ["*STRIKES!*"]
                }
            },

            // Helicopter
            helicopter: {
                searching: ["*distant rotor sound*", "*whup whup whup*"],
                overhead: ["*ROARING ROTORS*", "*helicopter directly above!*"],
                spotted: ["We see you! Hold on!", "Survivor spotted!"],
                landing: ["*helicopter descending*", "Preparing for landing!"]
            }
        };
    }

    /**
     * Create a speech bubble for an agent.
     * @param {object} agent - The speaking agent
     * @param {string} text - What to say
     * @param {string} type - 'speech', 'thought', 'sound', 'shout'
     * @param {number} duration - How long to display (seconds)
     */
    say(agent, text, type = 'speech', duration = 3) {
        const bubble = {
            id: this.bubbleId++,
            agent: agent,
            text: text,
            type: type,
            duration: duration,
            elapsed: 0,
            opacity: 0,
            x: agent.x,
            y: agent.y,
            displayedChars: 0, // For typewriter effect
            totalChars: text.length
        };

        // Remove existing bubble from same agent
        this.activeBubbles = this.activeBubbles.filter(b => b.agent !== agent);
        this.activeBubbles.push(bubble);

        // Emit for event log
        GameEvents.emit('speech', {
            agentName: agent.name || 'Unknown',
            text: text,
            type: type
        });

        return bubble;
    }

    /**
     * Get contextual dialogue for a scout based on state and emotion.
     */
    getScoutDialogue(state, emotion = 'calm') {
        const stateDialogues = this.dialogues.scout[state];
        if (!stateDialogues) return null;

        if (Array.isArray(stateDialogues)) {
            return randChoice(stateDialogues);
        }

        // State has emotion sub-categories
        const emotionDialogues = stateDialogues[emotion] || stateDialogues['calm'];
        if (emotionDialogues) {
            return randChoice(emotionDialogues);
        }

        return null;
    }

    /**
     * Get weather reaction dialogue.
     */
    getWeatherReaction(weather) {
        const reactions = this.dialogues.scout.weatherReaction[weather];
        return reactions ? randChoice(reactions) : null;
    }

    /**
     * Get hermit dialogue by category.
     */
    getHermitDialogue(category) {
        const lines = this.dialogues.hermit[category];
        return lines ? randChoice(lines) : null;
    }

    /**
     * Get animal sound.
     */
    getAnimalSound(animalType, behavior) {
        const sounds = this.dialogues.animals[animalType];
        if (!sounds) return null;
        const behaviorSounds = sounds[behavior];
        return behaviorSounds ? randChoice(behaviorSounds) : null;
    }

    /**
     * Get helicopter sound.
     */
    getHelicopterSound(state) {
        const sounds = this.dialogues.helicopter[state];
        return sounds ? randChoice(sounds) : null;
    }

    /**
     * Update all active speech bubbles.
     */
    update(dt) {
        for (let i = this.activeBubbles.length - 1; i >= 0; i--) {
            const bubble = this.activeBubbles[i];
            bubble.elapsed += dt;

            // Typewriter effect
            const charsPerSecond = 25;
            bubble.displayedChars = Math.min(
                bubble.totalChars,
                Math.floor(bubble.elapsed * charsPerSecond)
            );

            // Fade in
            if (bubble.elapsed < 0.3) {
                bubble.opacity = bubble.elapsed / 0.3;
            }
            // Fade out
            else if (bubble.elapsed > bubble.duration - 0.5) {
                bubble.opacity = Math.max(0, (bubble.duration - bubble.elapsed) / 0.5);
            }
            else {
                bubble.opacity = 1;
            }

            // Update position to follow agent
            bubble.x = bubble.agent.x;
            bubble.y = bubble.agent.y;

            // Remove expired bubbles
            if (bubble.elapsed >= bubble.duration) {
                this.activeBubbles.splice(i, 1);
            }
        }
    }

    /**
     * Get currently active bubbles for rendering.
     */
    getActiveBubbles() {
        return this.activeBubbles;
    }
}

console.log('[Communication] Speech bubble & NLP system loaded');
