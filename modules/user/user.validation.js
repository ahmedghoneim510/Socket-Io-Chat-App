export function validateUpdateProfile(req, res, next) {
    const { name, email } = req.body;
    const errors = [];

    if (name !== undefined && !String(name).trim()) {
        errors.push('Name cannot be empty');
    }
    if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push('Invalid email address');
    }

    if (errors.length) return res.status(400).json({ message: errors[0], errors });
    next();
}
