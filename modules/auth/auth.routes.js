import { Router } from 'express';
import { validateRegister, validateLogin } from './auth.validation.js';
import { register, login, logout } from './auth.controller.js';

const router = Router();

router.post('/register', validateRegister, register);
router.post('/login',    validateLogin,    login);
router.post('/logout',                    logout);

export default router;
