const socket = io();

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
    myPlayerNum: 0, // 1 or 2
    room: null,
    currentPlayer: 1, // 1 or 2
    isGameOver: false,
    isDropping: false,
    score: 0,
    ground: null,
    walls: [],
    smileys: [],
    ghostSmiley: null,
    ghostX: 0,
    ghostDirection: 1,
    ghostSpeed: 5,
    gameActive: false
};

// Config
const CONFIG = {
    smileySize: 60,
    spawnHeight: 100,
    groundHeight: 50,
    groundWidth: 250,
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
    const ground = Bodies.rectangle(CONFIG.width / 2, CONFIG.height - 100, CONFIG.groundWidth, 20, {
        isStatic: true,
        render: { fillStyle: '#444' },
        friction: 1.0,
        frictionStatic: 1.0
    });
    state.ground = ground;
    Composite.add(world, [ground]);
}

// Create Ghost Smiley 
function initGhost() {
    state.ghostX = CONFIG.width / 2;
}

// Update Ghost Position
function updateGhost() {
    if (state.isGameOver || state.isDropping || !state.gameActive) return;

    state.ghostX += state.ghostSpeed * state.ghostDirection;

    if (state.ghostX > CONFIG.width - CONFIG.smileySize) {
        state.ghostDirection = -1;
    } else if (state.ghostX < CONFIG.smileySize) {
        state.ghostDirection = 1;
    }
}

// Spawn Smiley (Visual + Physics)
function spawnSmiley(x, y, isStatic = false) {
    const smiley = Bodies.rectangle(x, y, CONFIG.smileySize * 2, CONFIG.smileySize * 2, {
        restitution: 0.0,
        friction: 1.0,
        frictionStatic: 10.0,
        frictionAir: 0.05,
        density: 0.005,
        angle: 0,
        angularDamping: 0.5,
        isStatic: isStatic,
        render: {
            sprite: {
                texture: 'assets/smiley.png',
                xScale: (CONFIG.smileySize * 2) / 200,
                yScale: (CONFIG.smileySize * 2) / 200
            }
        }
    });

    state.smileys.push(smiley);
    Composite.add(world, smiley);
    return smiley;
}

// Trigger Drop (Local or Remote)
function performDrop(x) {
    if (state.isGameOver || state.isDropping) return;

    state.isDropping = true;
    spawnSmiley(x, CONFIG.spawnHeight);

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

// Check Game Over (Only Host/P1 checks strictly, but both can check for simplicity)
function checkGameOver() {
    for (let smiley of state.smileys) {
        if (smiley.position.y > CONFIG.height + 100) {
            triggerGameOver(state.currentPlayer === 1 ? "Player 2" : "Player 1");
        }
    }
}

function triggerGameOver(winnerName) {
    if (state.isGameOver) return;
    state.isGameOver = true;

    // Notify server if I am the one detecting it (or just broadcast)
    // To prevent double firing, only current player sends it? 
    // Let's just emit. Server relays.
    socket.emit('gameOver', { room: state.room, winner: winnerName });

    showGameOver(winnerName);
}

function showGameOver(winnerName) {
    state.isGameOver = true;
    document.getElementById('winner-text').innerText = `${winnerName} Wins!`;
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
    spawnSmiley(CONFIG.width / 2, CONFIG.height - 100 - CONFIG.smileySize - 10, false);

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

function drawGhost(ctx) {
    if (state.isGameOver || state.isDropping || !state.gameActive) return;

    // Only draw ghost if it's MY turn? Or always?
    // Always draw so we can see what's happening.

    ctx.beginPath();
    ctx.arc(state.ghostX, CONFIG.spawnHeight, CONFIG.smileySize, 0, 2 * Math.PI);
    ctx.fillStyle = state.currentPlayer === 1 ? 'rgba(255, 71, 87, 0.5)' : 'rgba(46, 213, 115, 0.5)';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
}

// --- Socket Events ---

socket.on('waiting', () => {
    document.getElementById('status-message').innerText = "Waiting for opponent...";
    document.getElementById('status-message').classList.remove('hidden');
});

socket.on('gameStart', (data) => {
    state.myPlayerNum = data.playerNum;
    state.room = data.room;
    state.gameActive = true;

    document.getElementById('status-message').classList.add('hidden');

    // Update UI to show who I am
    const myText = state.myPlayerNum === 1 ? "Player 1 (You)" : "Player 2 (You)";
    const opText = state.myPlayerNum === 1 ? "Player 2" : "Player 1";

    document.querySelector('.player-score.p1').innerText = state.myPlayerNum === 1 ? "Player 1 (You)" : "Player 1";
    document.querySelector('.player-score.p2').innerText = state.myPlayerNum === 2 ? "Player 2 (You)" : "Player 2";

    resetGame();
    // Start loop if not started
});

socket.on('opponentDrop', (data) => {
    // Opponent dropped at x
    performDrop(data.x);
});

socket.on('opponentGameOver', (data) => {
    showGameOver(data.winner);
});

socket.on('restart', () => {
    resetGame();
});

// --- Input ---

function handleInput() {
    if (!state.gameActive || state.isGameOver || state.isDropping) return;

    // Only allow input if it's MY turn
    if (state.currentPlayer !== state.myPlayerNum) return;

    // Send drop action
    socket.emit('drop', { room: state.room, x: state.ghostX });
    performDrop(state.ghostX);
}

document.addEventListener('click', () => handleInput());
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') handleInput();
});

document.getElementById('restart-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    socket.emit('restartRequest', { room: state.room });
    resetGame(); // Optimistic reset
});

// --- Main Loop ---

function start() {
    // Join game request
    socket.emit('joinGame');

    createBoundaries();
    initGhost();

    Render.run(render);
    const runner = Runner.create();
    Runner.run(runner, engine);

    Events.on(render, 'afterRender', function () {
        const ctx = render.context;
        drawGhost(ctx);
        updateGhost();
        checkGameOver();
    });
}

// Handle resize
window.addEventListener('resize', () => {
    CONFIG.width = window.innerWidth;
    CONFIG.height = window.innerHeight;
    render.canvas.width = CONFIG.width;
    render.canvas.height = CONFIG.height;
    Body.setPosition(state.ground, Vector.create(CONFIG.width / 2, CONFIG.height - 100));
});

start();
