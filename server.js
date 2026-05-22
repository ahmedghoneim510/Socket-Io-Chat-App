import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { connectDB } from './utils/db.js';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/user/user.routes.js';
import initChatSocket from './modules/chat/chat.socket.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

app.use('/api/auth',  authRoutes);
app.use('/api/users', userRoutes);

const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });

initChatSocket(io);

const PORT = parseInt(process.env.PORT, 10) || 3000;

async function start() {
    await connectDB();
    server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

start().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});

export { app, server, io };
