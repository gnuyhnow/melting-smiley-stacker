const Engine = Matter.Engine,
    Render = Matter.Render,
    Runner = Matter.Runner,
    Bodies = Matter.Bodies,
    Composite = Matter.Composite,
    Events = Matter.Events,
    Body = Matter.Body,
    Vector = Matter.Vector;

// Game State
const state = {
    currentPlayer: 1, // 1 or 2
    isGameOver: false,
    isDropping: false, // True when a smiley is currently falling and we are waiting for it to settle
    score: 0,
    ground: null,
    walls: [],
    smileys: [],
    ghostSmiley: null, // The indicator at the top
    ghostX: 0,
    ghostDirection: 1, // 1 for right, -1 for left
    ghostSpeed: 5,
};

// Config
const CONFIG = {
    smileySize: 60, // Increased from 40
    spawnHeight: 100,
    groundHeight: 50,
    groundWidth: 250, // Narrow platform
    width: window.innerWidth,
    height: window.innerHeight,
};

// Init Matter.js
const engine = Engine.create();
const world = engine.world;

const render = Render.create({
    element: document.getElementById('game-container'),
    canvas: document.getElementById('world'),
    engine: engine,
    options: {
        width: CONFIG.width,
        height: CONFIG.height,
        wireframes: false,
        background: 'transparent'
    }
});

// Create Boundaries
function createBoundaries() {
    // Narrow ground in the center
    const ground = Bodies.rectangle(CONFIG.width / 2, CONFIG.height - 100, CONFIG.groundWidth, 20, {
        isStatic: true,
        render: { fillStyle: '#444' },
        friction: 1.0, // High friction for base
        frictionStatic: 1.0
    });

    // Invisible walls to catch falling objects far off screen (optional, but good for performance cleanup)
    // Actually, we want them to fall off, so no side walls needed near the platform.
    // But let's keep the "out of bounds" check in the game loop.

    state.ground = ground;
    Composite.add(world, [ground]);
}

// Create Ghost Smiley (The one that moves back and forth)
function initGhost() {
    state.ghostX = CONFIG.width / 2;
}

// Update Ghost Position
function updateGhost() {
    if (state.isGameOver || state.isDropping) return;

    state.ghostX += state.ghostSpeed * state.ghostDirection;

    // Bounce off screen edges
    if (state.ghostX > CONFIG.width - CONFIG.smileySize) {
        state.ghostDirection = -1;
    } else if (state.ghostX < CONFIG.smileySize) {
        state.ghostDirection = 1;
    }
}

// Spawn Smiley
function spawnSmiley(x, y, isStatic = false) {
    // Square body for stability (User Request)
    const smiley = Bodies.rectangle(x, y, CONFIG.smileySize * 2, CONFIG.smileySize * 2, {
        restitution: 0.0, // No bounce (Velcro)
        friction: 1.0, // Max friction
        frictionStatic: 10.0, // Extremely hard to start sliding
        frictionAir: 0.05, // Heavy feel
        density: 0.005,
        angle: 0,
        angularDamping: 0.5, // Stop rolling quickly
        isStatic: isStatic,
        render: {
            sprite: {
                texture: 'assets/smiley.png',
                // Image is approx 200x200. We want it to match 2*radius (120).
                // Scale = 120 / 200 = 0.6
                xScale: (CONFIG.smileySize * 2) / 200,
                yScale: (CONFIG.smileySize * 2) / 200
            }
        }
    });

    state.smileys.push(smiley);
    Composite.add(world, smiley);
    return smiley;
}

// Trigger Drop
function dropSmiley() {
    if (state.isGameOver || state.isDropping) return;

    state.isDropping = true;
    spawnSmiley(state.ghostX, CONFIG.spawnHeight);

    // Wait for stability or just a delay before next turn
    setTimeout(() => {
        switchTurn();
    }, 2000);
}

// Switch Turn
function switchTurn() {
    if (state.isGameOver) return;

    state.isDropping = false;
    state.currentPlayer = state.currentPlayer === 1 ? 2 : 1;
    updateUI();
}

// Check Game Over
function checkGameOver() {
    // Check if any smiley fell off the screen (below ground)
    for (let smiley of state.smileys) {
        if (smiley.position.y > CONFIG.height + 100) {
            triggerGameOver();
        }
    }
}

function triggerGameOver() {
    if (state.isGameOver) return;
    state.isGameOver = true;
    const winner = state.currentPlayer === 1 ? "Player 2" : "Player 1";

    document.getElementById('winner-text').innerText = `${winner} Wins!`;
    document.getElementById('game-over').classList.remove('hidden');
}

function resetGame() {
    Composite.clear(world, false);
    Engine.clear(engine);

    state.smileys = [];
    state.isGameOver = false;
    state.isDropping = false;
    state.currentPlayer = 1;

    createBoundaries();

    // Initial Smiley on the base
    spawnSmiley(CONFIG.width / 2, CONFIG.height - 100 - CONFIG.smileySize - 10, false); // Dynamic but placed carefully
    // Or make it static? User said "on the base", usually implies the base of the tower.
    // Let's make it dynamic so it can be knocked off, but spawn it low so it settles.

    updateUI();
    document.getElementById('game-over').classList.add('hidden');
}

function updateUI() {
    const p1Score = document.querySelector('.player-score.p1');
    const p2Score = document.querySelector('.player-score.p2');

    if (state.currentPlayer === 1) {
        p1Score.classList.add('active');
        p2Score.classList.remove('active');
    } else {
        p1Score.classList.remove('active');
        p2Score.classList.add('active');
    }
}

// Custom Render Loop for Ghost
function drawGhost(ctx) {
    if (state.isGameOver || state.isDropping) return;

    ctx.beginPath();
    ctx.arc(state.ghostX, CONFIG.spawnHeight, CONFIG.smileySize, 0, 2 * Math.PI);
    ctx.fillStyle = state.currentPlayer === 1 ? 'rgba(255, 71, 87, 0.5)' : 'rgba(46, 213, 115, 0.5)';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
}

// Main Loop
function start() {
    createBoundaries();
    initGhost();

    // Initial Smiley
    spawnSmiley(CONFIG.width / 2, CONFIG.height - 100 - CONFIG.smileySize - 10);

    Render.run(render);
    const runner = Runner.create();
    Runner.run(runner, engine);

    // Hook into rendering to draw the ghost
    Events.on(render, 'afterRender', function () {
        const ctx = render.context;
        drawGhost(ctx);
        updateGhost();
        checkGameOver();
    });
}

// Input Handling
document.addEventListener('click', () => dropSmiley());
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') dropSmiley();
});

document.getElementById('restart-btn').addEventListener('click', (e) => {
    e.stopPropagation(); // Prevent triggering spawn
    resetGame();
});

// Handle resize
window.addEventListener('resize', () => {
    CONFIG.width = window.innerWidth;
    CONFIG.height = window.innerHeight;
    render.canvas.width = CONFIG.width;
    render.canvas.height = CONFIG.height;
    Body.setPosition(state.ground, Vector.create(CONFIG.width / 2, CONFIG.height - 100));
});

start();
