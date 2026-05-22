import * as authService from './auth.service.js';

export async function register(req, res) {
    try {
        const { name, email, password } = req.body;
        const result = await authService.register(name, email, password);
        res.status(201).json(result);
    } catch (err) {
        res.status(err.status || 500).json({ message: err.message });
    }
}

export async function login(req, res) {
    try {
        const { email, password } = req.body;
        const result = await authService.login(email, password);
        res.json(result);
    } catch (err) {
        res.status(err.status || 500).json({ message: err.message });
    }
}

export function logout(req, res) {
    res.json({ message: 'Logged out' });
}
