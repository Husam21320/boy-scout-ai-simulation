# Boy Scout AI Adventure Simulation

A standalone, non-linear, agent-based survival sandbox built in Vanilla JavaScript and HTML5 Canvas.

## Overview
This project is an academic AI simulation that models the survival behaviors of a lost Boy Scout in a dynamic, procedurally generated forest environment. The core intelligent entity utilizes a hybrid **Utility-Based Finite State Machine (FSM)** to exhibit autonomous behavior, executing real-time state transitions in direct response to fluctuating physiological needs (hunger, thirst, energy), environmental stimuli, and interactions with other entities (predators and NPCs).

The simulation is deeply systemic and entirely **non-deterministic**. It does not play out as a scripted sequence; rather, it results in multiple alternative endings dictated purely by the autonomous decisions of the AI agents and random environmental generation.

## Key AI Features
- **Visual Perception (Raycasting):** Agents utilize a 90-degree vision cone that dynamically shrinks based on environmental conditions (e.g., nightfall, storms).
- **Spatial Memory & Learning:** The Scout maps visited areas and assigns "danger costs" to locations where he was attacked, using this memory to alter future pathfinding.
- **A* Pathfinding Algorithm:** Incorporates terrain movement costs and memory-based danger heuristics to navigate the complex grid environment.
- **Utility-Based Decision Making:** The FSM continuously calculates and compares scores for competing physiological needs to prioritize survival over exploration.
- **NLP Communication:** Agents communicate via a contextual speech bubble system reflecting their internal emotional and physiological states.

## Getting Started

Because this project uses vanilla web technologies and requires no backend architecture, it is incredibly simple to run.

### Prerequisites
- A modern web browser (Chrome, Firefox, Safari, Edge)

### Installation & Execution
1. Clone the repository:
   ```bash
   git clone https://github.com/YOUR-USERNAME/boy-scout-ai-simulation.git
   ```
2. Navigate into the directory:
   ```bash
   cd boy-scout-ai-simulation
   ```
3. Double-click the `index.html` file to open it in your default web browser.
4. Click **Start Simulation** to generate a new procedural world and watch the AI attempt to survive!

## Technical Stack
* **Frontend:** HTML5, CSS3 (Custom Glassmorphism Design System)
* **Logic/Engine:** ES6+ JavaScript (Object-Oriented Architecture)
* **Rendering:** HTML5 Canvas API

## License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
