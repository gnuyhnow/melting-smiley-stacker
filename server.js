const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, '.')));

let waitingPlayer = null;

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    socket.on('joinGame', () => {
        if (waitingPlayer) {
            // Match found!
            const room = waitingPlayer.id + '#' + socket.id;
            const p1 = waitingPlayer;
            const p2 = socket;

            p1.join(room);
            p2.join(room);

            p1.emit('gameStart', { playerNum: 1, room: room });
            p2.emit('gameStart', { playerNum: 2, room: room });

            waitingPlayer = null;
            console.log(`Game started in room ${room}`);
        } else {
            // Wait for opponent
            waitingPlayer = socket;
            socket.emit('waiting');
            console.log('User waiting for opponent...');
        }
    });

    socket.on('drop', (data) => {
        // data = { room, x }
        // Relay to everyone in the room (including sender, or exclude? Better to exclude and let sender simulate immediately? 
        // Actually, for sync, maybe better to relay to OTHER.
        socket.to(data.room).emit('opponentDrop', { x: data.x });
    });

    socket.on('gameOver', (data) => {
        socket.to(data.room).emit('opponentGameOver', { winner: data.winner });
    });

    socket.on('restartRequest', (data) => {
        io.in(data.room).emit('restart');
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        if (waitingPlayer === socket) {
            waitingPlayer = null;
        }
        // Notify other player in room? (Simple implementation: just reload)
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
