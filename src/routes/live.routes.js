import express from 'express';
import {
  getLiveSnapshot,
  streamLive,
} from '../controllers/live.controller.js';

const router = express.Router();

/**
 * GET /api/live/snapshot — status live terakhir (HTTP fallback SSE)
 */
router.get('/snapshot', getLiveSnapshot);

/**
 * GET /api/live/stream — SSE (event: snapshot, trade_closed, status)
 */
router.get('/stream', streamLive);

export default router;
