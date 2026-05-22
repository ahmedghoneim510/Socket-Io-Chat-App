import jwt from 'jsonwebtoken';
import * as chatService from './chat.service.js';

export default function initChatSocket(io) {
    io.on('connection', (socket) => {

        socket.on('authenticate', (token) => {
            try {
                const decoded   = jwt.verify(token, process.env.JWT_SECRET || 'secret');
                socket.userId   = String(decoded.id);
                socket.userName = decoded.name;

                chatService.addUser(socket.id, socket.userId, socket.userName);
                socket.join('general');

                socket.emit('authenticated',   { userId: socket.userId, name: socket.userName });
                socket.emit('general_history', chatService.getGeneralHistory());
                io.emit('users_update',        chatService.getOnlineList());

                console.log(`[chat] ${socket.userName} joined`);
            } catch {
                socket.emit('auth_error', 'Invalid or expired token');
            }
        });

        socket.on('general_message', (text) => {
            if (!socket.userId || typeof text !== 'string' || !text.trim()) return;
            const msg = {
                fromId: socket.userId,
                from:   socket.userName,
                text:   text.trim(),
                ts:     Date.now(),
            };
            chatService.addGeneralMessage(msg);
            io.to('general').emit('general_message', msg);
        });

        socket.on('private_message', ({ toUserId, text }) => {
            if (!socket.userId || typeof text !== 'string' || !text.trim() || !toUserId) return;
            const msg = {
                fromId: socket.userId,
                from:   socket.userName,
                toId:   toUserId,
                text:   text.trim(),
                ts:     Date.now(),
            };
            const targetSocketId = chatService.getSocketId(toUserId);
            if (targetSocketId) io.to(targetSocketId).emit('private_message', msg);
            socket.emit('private_message', msg);
        });

        socket.on('disconnect', () => {
            if (!socket.userId) return;
            const removed = chatService.removeUser(socket.userId, socket.id);
            if (removed) io.emit('users_update', chatService.getOnlineList());
            console.log(`[chat] ${socket.userName} left`);
        });
    });
}
