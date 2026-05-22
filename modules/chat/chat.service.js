// userId → { socketId, userId, name }
const onlineUsers = new Map();

// In-memory general room history (last 100 messages)
const generalMessages = [];

export function addUser(socketId, userId, name) {
    onlineUsers.set(userId, { socketId, userId, name });
}   

export function removeUser(userId, socketId) {
    const entry = onlineUsers.get(userId);
    if (entry && entry.socketId === socketId) {
        onlineUsers.delete(userId);
        return true;
    }
    return false;
}

export function getOnlineList() {
    return Array.from(onlineUsers.values()).map(({ userId, name }) => ({ userId, name }));
}

export function getSocketId(userId) {
    return onlineUsers.get(userId)?.socketId ?? null;
}

export function addGeneralMessage(msg) {
    generalMessages.push(msg);
    if (generalMessages.length > 100) generalMessages.shift();
}

export function getGeneralHistory() {
    return [...generalMessages];
}
