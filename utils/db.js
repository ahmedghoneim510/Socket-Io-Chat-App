import mongoose from 'mongoose';

function buildMongoUri() {
    if (process.env.MONGO_URI) return process.env.MONGO_URI;
    const user = process.env.MONGO_INITDB_ROOT_USERNAME || 'admin';
    const pass = process.env.MONGO_INITDB_ROOT_PASSWORD || 'password';
    const host = process.env.MONGO_HOST || 'localhost';
    const db   = process.env.MONGO_DB   || 'nodechat';
    return `mongodb://${user}:${pass}@${host}:27017/${db}?authSource=admin`;
}

export async function connectDB() {
    await mongoose.connect(buildMongoUri());
    console.log('MongoDB connected');
}
