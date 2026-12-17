import express from 'express';
import {
  getTradesList,
  getTradesAll,
  getTradesMonthly,
} from '../controllers/trades.controller.js';

const router = express.Router();

/**
 * GET /api/trades/list   — trade per bulan (year + month query params)
 * GET /api/trades/all    — semua trade (digunakan Analytics & Journal)
 * GET /api/trades/monthly — statistik bulanan agregasi
 */
router.get('/list', getTradesList);
router.get('/all', getTradesAll);
router.get('/monthly', getTradesMonthly);

export default router;
