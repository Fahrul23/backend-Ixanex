import express from 'express';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import {
  ingestSnapshot,
  ingestTrades,
  ingestEquity,
} from '../controllers/ingest.controller.js';

const router = express.Router();

/**
 * POST /api/ingest/snapshot — snapshot akun+posisi dari EA
 */
router.post('/snapshot', apiKeyAuth, ingestSnapshot);

/**
 * POST /api/ingest/trades — trade tertutup dari EA (dedupe position_id)
 */
router.post('/trades', apiKeyAuth, ingestTrades);

/**
 * POST /api/ingest/equity — titik balance/equity untuk seri drawdown
 */
router.post('/equity', apiKeyAuth, ingestEquity);

export default router;
