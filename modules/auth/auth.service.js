import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../user/user.model.js';

const secret = () => process.env.JWT_SECRET || 'secret';

function signToken(user) {
    return jwt.sign({ id: user._id, name: user.name }, secret(), { expiresIn: '7d' });
}

function toPublic(user) {
    return { id: user._id, name: user.name, email: user.email };
}

export async function register(name, email, password) {
    const existing = await User.findOne({ email });
    if (existing) {
        const err = new Error('Email already in use');
        err.status = 400;
        throw err;
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hash });

    return { token: signToken(user), user: toPublic(user) };
}

export async function login(email, password) {
    const user     = await User.findOne({ email });
    const isMatch  = user && await bcrypt.compare(password, user.password);
    if (!isMatch) {
        const err = new Error('Invalid credentials');
        err.status = 400;
        throw err;
    }

    return { token: signToken(user), user: toPublic(user) };
}
