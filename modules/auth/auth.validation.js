export function validateRegister(req, res, next) {
    const { name, email, password } = req.body;
    const errors = [];

    if (!name?.trim())    errors.push('Name is required');
    if (!email?.trim())   errors.push('Email is required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Invalid email address');
    if (!password)        errors.push('Password is required');
    else if (password.length < 6) errors.push('Password must be at least 6 characters');

    if (errors.length) return res.status(400).json({ message: errors[0], errors });
    next();
}

export function validateLogin(req, res, next) {
    const { email, password } = req.body;
    const errors = [];

    if (!email?.trim())   errors.push('Email is required');
    if (!password)        errors.push('Password is required');

    if (errors.length) return res.status(400).json({ message: errors[0], errors });
    next();
}
