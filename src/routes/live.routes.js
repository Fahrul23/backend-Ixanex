import express from 'express';
import {
  getLiveSnapshot,
  streamLive,
} from '../controllers/live.controller.js';
import { jwtAuth } from '../middleware/jwtAuth.js';

const router = express.Router();

/**
 * GET /api/live/snapshot — status live terakhir (HTTP fallback SSE)
 */
router.get('/snapshot', jwtAuth, getLiveSnapshot);

/**
 * GET /api/live/stream — SSE (event: snapshot, trade_closed, status)
 */
router.get('/stream', jwtAuth, streamLive);

export default router;
