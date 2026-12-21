import express from 'express';
import { login, getMe } from '../controllers/auth.controller.js';
import { jwtAuth } from '../middleware/jwtAuth.js';

const router = express.Router();

// POST /api/auth/login — masuk dengan nomor akun broker saja
router.post('/login', login);

// GET /api/auth/me — cek token aktif
router.get('/me', jwtAuth, getMe);

export default router;
