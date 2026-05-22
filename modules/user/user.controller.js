import * as userService from './user.service.js';

export async function getMe(req, res) {
    try {
        const user = await userService.findById(req.userId);
        res.json({ user });
    } catch (err) {
        res.status(err.status || 500).json({ message: err.message });
    }
}
