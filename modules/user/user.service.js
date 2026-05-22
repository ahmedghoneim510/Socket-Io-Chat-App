import User from './user.model.js';

export async function findById(id) {
    const user = await User.findById(id).select('-password');
    if (!user) {
        const err = new Error('User not found');
        err.status = 404;
        throw err;
    }
    return user;
}
