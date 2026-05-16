/* =============================================
   WORLD.JS - Procedural World Generation
   ============================================= */

class World {
    constructor() {
        this.width = MAP_WIDTH;
        this.height = MAP_HEIGHT;
        this.tiles = new Uint8Array(this.width * this.height);
        this.specialLocations = {
            scoutStart: null,
            hermitClearing: null,
            exits: [],
            waterSources: [],
            caves: [],
            clearings: [],
            berryBushes: []
        };
        this.generate();
    }

    generate() {
        const noise1 = new SimpleNoise(Math.random() * 65536);
        const noise2 = new SimpleNoise(Math.random() * 65536);
        const noise3 = new SimpleNoise(Math.random() * 65536);

        // Step 1: Generate base terrain using noise
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                const n1 = noise1.fbm(x * 0.06, y * 0.06, 4);
                const n2 = noise2.fbm(x * 0.1, y * 0.1, 3);
                const n3 = noise3.fbm(x * 0.03, y * 0.03, 2);

                // Edge bias: make borders dense forest
                const edgeDist = Math.min(x, y, this.width - 1 - x, this.height - 1 - y);
                const edgeFactor = Math.min(edgeDist / 6, 1);

                let tile;

                if (edgeDist <= 1) {
                    tile = TILE_TYPES.DENSE_TREE; // Border wall
                } else if (n1 < 0.25) {
                    tile = TILE_TYPES.WATER;
                } else if (n1 < 0.35 && edgeFactor < 0.5) {
                    tile = TILE_TYPES.DENSE_TREE;
                } else if (n1 < 0.38) {
                    tile = TILE_TYPES.MUD;
                } else if (n2 > 0.65 && n1 > 0.5) {
                    tile = TILE_TYPES.ROCK;
                } else if (n1 > 0.55 && n3 > 0.55) {
                    tile = TILE_TYPES.DENSE_TREE;
                } else if (n1 > 0.45 && n2 < 0.45) {
                    tile = TILE_TYPES.TREE;
                } else if (n2 > 0.55) {
                    tile = TILE_TYPES.BUSH;
                } else {
                    tile = TILE_TYPES.GRASS;
                }

                this.setTile(x, y, tile);
            }
        }

        // Step 2: Carve paths through the forest
        this._carvePaths(noise1);

        // Step 3: Create clearings
        this._createClearings();

        // Step 4: Place special locations
        this._placeSpecialLocations();

        // Step 5: Create exit points on the south edge
        this._createExits();

        // Step 6: Ensure connectivity (path from start to at least one exit)
        this._ensureConnectivity();

        console.log('[World] Generated', this.width, 'x', this.height, 'world');
    }

    _carvePaths(noise) {
        // Carve several winding paths
        const numPaths = randInt(3, 5);

        for (let p = 0; p < numPaths; p++) {
            let x = randInt(10, this.width - 10);
            let y = randInt(5, 15);
            const targetX = randInt(10, this.width - 10);
            const targetY = this.height - randInt(3, 8);

            let steps = 0;
            while (steps < 300 && y < targetY) {
                // Set path tiles
                this.setTile(x, y, TILE_TYPES.PATH);
                // Make path 2 wide sometimes
                if (this.inBounds(x + 1, y) && randChance(0.5)) {
                    this.setTile(x + 1, y, TILE_TYPES.PATH);
                }

                // Weighted random walk toward target
                const dx = targetX - x;
                const dy = targetY - y;

                if (randChance(0.6)) {
                    // Move toward target
                    if (Math.abs(dx) > Math.abs(dy) || randChance(0.3)) {
                        x += dx > 0 ? 1 : -1;
                    } else {
                        y += 1;
                    }
                } else {
                    // Random wander
                    x += randInt(-1, 1);
                    y += randChance(0.7) ? 1 : 0;
                }

                x = clamp(x, 3, this.width - 4);
                y = clamp(y, 2, this.height - 3);
                steps++;
            }
        }
    }

    _createClearings() {
        const numClearings = randInt(5, 8);
        for (let i = 0; i < numClearings; i++) {
            const cx = randInt(8, this.width - 8);
            const cy = randInt(8, this.height - 8);
            const radius = randInt(2, 4);

            for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) {
                    if (dx * dx + dy * dy <= radius * radius) {
                        const tx = cx + dx;
                        const ty = cy + dy;
                        if (this.inBounds(tx, ty) && this.getTile(tx, ty) !== TILE_TYPES.WATER) {
                            this.setTile(tx, ty, TILE_TYPES.CLEARING);
                        }
                    }
                }
            }
            this.specialLocations.clearings.push({ x: cx, y: cy });
        }
    }

    _placeSpecialLocations() {
        // Scout start position: upper third of map, on a walkable tile
        for (let attempt = 0; attempt < 100; attempt++) {
            const x = randInt(15, this.width - 15);
            const y = randInt(5, 15);
            if (isWalkable(this.getTile(x, y))) {
                this.specialLocations.scoutStart = { x, y };
                this.setTile(x, y, TILE_TYPES.CLEARING);
                break;
            }
        }

        // Hermit clearing: somewhere in the middle of the map
        for (let attempt = 0; attempt < 100; attempt++) {
            const x = randInt(10, this.width - 10);
            const y = randInt(this.height * 0.3, this.height * 0.6);
            if (isWalkable(this.getTile(x, y))) {
                this.specialLocations.hermitClearing = { x, y };
                // Create a small clearing around hermit
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        if (dx * dx + dy * dy <= 4) {
                            const tx = x + dx;
                            const ty = y + dy;
                            if (this.inBounds(tx, ty)) {
                                this.setTile(tx, ty, TILE_TYPES.CLEARING);
                            }
                        }
                    }
                }
                break;
            }
        }

        // Caves: 2-3 caves for shelter
        const numCaves = randInt(2, 3);
        for (let i = 0; i < numCaves; i++) {
            for (let attempt = 0; attempt < 100; attempt++) {
                const x = randInt(5, this.width - 5);
                const y = randInt(10, this.height - 10);
                // Place cave next to rocks
                if (this.getTile(x, y) === TILE_TYPES.ROCK || this.getTile(x, y) === TILE_TYPES.TREE) {
                    this.setTile(x, y, TILE_TYPES.CAVE);
                    // Make adjacent tile walkable
                    const adj = [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
                    for (const a of adj) {
                        if (this.inBounds(a.x, a.y) && !isWalkable(this.getTile(a.x, a.y)) && this.getTile(a.x, a.y) !== TILE_TYPES.WATER) {
                            this.setTile(a.x, a.y, TILE_TYPES.GRASS);
                        }
                    }
                    this.specialLocations.caves.push({ x, y });
                    break;
                }
            }
        }

        // Berry bushes: 4-6 food sources
        const numBerries = randInt(4, 6);
        for (let i = 0; i < numBerries; i++) {
            for (let attempt = 0; attempt < 100; attempt++) {
                const x = randInt(5, this.width - 5);
                const y = randInt(5, this.height - 5);
                if (this.getTile(x, y) === TILE_TYPES.GRASS || this.getTile(x, y) === TILE_TYPES.BUSH) {
                    this.setTile(x, y, TILE_TYPES.BERRIES);
                    this.specialLocations.berryBushes.push({ x, y });
                    break;
                }
            }
        }

        // Find water sources (edges of water bodies)
        for (let y = 2; y < this.height - 2; y++) {
            for (let x = 2; x < this.width - 2; x++) {
                if (this.getTile(x, y) === TILE_TYPES.WATER) {
                    // Check if adjacent to walkable
                    const adj = [
                        { x: x + 1, y }, { x: x - 1, y },
                        { x, y: y + 1 }, { x, y: y - 1 }
                    ];
                    for (const a of adj) {
                        if (this.inBounds(a.x, a.y) && isWalkable(this.getTile(a.x, a.y))) {
                            this.specialLocations.waterSources.push({ x: a.x, y: a.y });
                            break;
                        }
                    }
                }
            }
        }
        // Limit water sources to prevent huge arrays
        if (this.specialLocations.waterSources.length > 30) {
            this.specialLocations.waterSources = shuffle(this.specialLocations.waterSources).slice(0, 30);
        }
    }

    _createExits() {
        // Create 2-3 exit points on the south edge
        const numExits = randInt(2, 3);
        const spacing = Math.floor(this.width / (numExits + 1));

        for (let i = 0; i < numExits; i++) {
            const x = spacing * (i + 1) + randInt(-5, 5);
            const cx = clamp(x, 5, this.width - 5);

            // Carve exit from near south border
            for (let y = this.height - 2; y >= this.height - 5; y--) {
                this.setTile(cx, y, TILE_TYPES.EXIT);
                if (this.inBounds(cx + 1, y)) this.setTile(cx + 1, y, TILE_TYPES.EXIT);
            }
            // Make approach walkable
            for (let y = this.height - 5; y >= this.height - 8; y--) {
                if (this.inBounds(cx, y)) this.setTile(cx, y, TILE_TYPES.PATH);
            }

            this.specialLocations.exits.push({ x: cx, y: this.height - 3 });
        }
    }

    _ensureConnectivity() {
        if (!this.specialLocations.scoutStart || this.specialLocations.exits.length === 0) return;

        const pathfinder = new Pathfinder(this);
        const start = this.specialLocations.scoutStart;

        // Check connectivity to at least one exit
        let connected = false;
        for (const exit of this.specialLocations.exits) {
            const path = pathfinder.findPath(start.x, start.y, exit.x, exit.y);
            if (path) {
                connected = true;
                break;
            }
        }

        // If not connected, carve a direct path
        if (!connected) {
            const exit = this.specialLocations.exits[0];
            let x = start.x;
            let y = start.y;

            while (x !== exit.x || y !== exit.y) {
                if (this.getTile(x, y) !== TILE_TYPES.EXIT) {
                    this.setTile(x, y, TILE_TYPES.PATH);
                }
                if (x < exit.x) x++;
                else if (x > exit.x) x--;
                if (y < exit.y) y++;
                else if (y > exit.y) y--;
            }
        }

        // Also ensure hermit is reachable
        if (this.specialLocations.hermitClearing) {
            const hermit = this.specialLocations.hermitClearing;
            const path = pathfinder.findPath(start.x, start.y, hermit.x, hermit.y);
            if (!path) {
                let x = start.x;
                let y = start.y;
                while (x !== hermit.x || y !== hermit.y) {
                    const tile = this.getTile(x, y);
                    if (tile !== TILE_TYPES.CLEARING && tile !== TILE_TYPES.EXIT) {
                        this.setTile(x, y, TILE_TYPES.GRASS);
                    }
                    if (x < hermit.x) x++;
                    else if (x > hermit.x) x--;
                    if (y < hermit.y) y++;
                }
            }
        }
    }

    getTile(x, y) {
        if (!this.inBounds(x, y)) return TILE_TYPES.ROCK;
        return this.tiles[y * this.width + x];
    }

    setTile(x, y, type) {
        if (this.inBounds(x, y)) {
            this.tiles[y * this.width + x] = type;
        }
    }

    inBounds(x, y) {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    /**
     * Get the tile color for rendering
     */
    getTileColor(tileType) {
        switch (tileType) {
            case TILE_TYPES.GRASS:      return '#4a7c59';
            case TILE_TYPES.TREE:       return '#2d5a3c';
            case TILE_TYPES.DENSE_TREE: return '#1a3a24';
            case TILE_TYPES.WATER:      return '#2e6cb5';
            case TILE_TYPES.ROCK:       return '#6b7280';
            case TILE_TYPES.PATH:       return '#b8976a';
            case TILE_TYPES.CLEARING:   return '#6b9b5e';
            case TILE_TYPES.CAVE:       return '#4a4a5a';
            case TILE_TYPES.BUSH:       return '#3d7048';
            case TILE_TYPES.MUD:        return '#7a6543';
            case TILE_TYPES.BERRIES:    return '#8b5e83';
            case TILE_TYPES.EXIT:       return '#d4a76a';
            default:                    return '#333';
        }
    }

    /**
     * Get tile detail color (variation)
     */
    getTileDetail(tileType, x, y) {
        const hash = ((x * 374761393 + y * 668265263) & 0x7fffffff) % 100;
        switch (tileType) {
            case TILE_TYPES.GRASS:
                return hash < 30 ? '#5a8c69' : hash < 60 ? '#4a7c59' : '#3f7050';
            case TILE_TYPES.TREE:
                return hash < 50 ? '#2d5a3c' : '#245030';
            case TILE_TYPES.WATER:
                return hash < 40 ? '#3478c5' : '#2660a8';
            default:
                return null;
        }
    }
}

console.log('[World] World generator loaded');
