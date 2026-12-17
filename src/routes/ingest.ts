import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, queryOne, execute, withTransaction } from '../db/database';
import { hub } from '../sse/hub';
import { apiKeyAuth } from '../middleware/apiKeyAuth';

export const ingestRouter = Router();

// ── Zod Schemas ───────────────────────────────────────────────────────────────

const PositionSchema = z.object({
  ticket:     z.number().int(),
  magic:      z.number().int(),
  symbol:     z.string().optional().default('XAUUSDc'),
  type:       z.enum(['BUY', 'SELL']),
  lot:        z.number().positive(),
  open_time:  z.string(),
  open_price: z.number(),
  price_now:  z.number(),
  sl:         z.number().optional().default(0),
  tp:         z.number().optional().default(0),
  locked:     z.boolean().optional().default(false),
  profit:     z.number(),
  swap:       z.number().optional().default(0),
  commission: z.number().optional().default(0),
  comment:    z.string().optional().default(''),
});

const AccountSchema = z.object({
  alias:        z.string(),
  currency:     z.string().default('USD'),
  symbol:       z.string().default('XAUUSDc'),
  balance:      z.number(),
  equity:       z.number(),
  margin:       z.number().optional().default(0),
  free_margin:  z.number().optional().default(0),
  margin_level: z.number().optional().default(0),
  peak_balance: z.number().optional().default(0),
  ea_version:   z.string().optional().default(''),
});

const GuardsSchema = z.object({
  ddt_enabled:      z.boolean().optional().default(false),
  ddt_factor:       z.number().optional().default(1),
  ddt_dd_pct:       z.number().optional().default(0),
  cap_max_same_dir: z.number().int().optional().default(3),
  cap_buy_open:     z.number().int().optional().default(0),
  cap_sell_open:    z.number().int().optional().default(0),
  daily_loss_pct:   z.number().optional().default(0),
  monthly_loss_pct: z.number().optional().default(0),
  kill_switch:      z.boolean().optional().default(false),
}).optional();

const MarketSchema = z.object({
  bid:           z.number(),
  ask:           z.number(),
  spread_points: z.number().optional().default(0),
}).optional();

const SnapshotSchema = z.object({
  seq:       z.number().int(),
  sent_at:   z.string(),
  account:   AccountSchema,
  guards:    GuardsSchema,
  market:    MarketSchema,
  positions: z.array(PositionSchema).default([]),
});

const TradeSchema = z.object({
  position_id:   z.number().int(),
  magic:         z.number().int(),
  symbol:        z.string().optional().default('XAUUSDc'),
  type:          z.enum(['BUY', 'SELL']),
  lot:           z.number().positive(),
  open_time:     z.string(),
  close_time:    z.string(),
  open_price:    z.number(),
  close_price:   z.number(),
  sl_initial:    z.number().optional().default(0),
  profit:        z.number(),
  commission:    z.number().optional().default(0),
  swap:          z.number().optional().default(0),
  comment:       z.string().optional().default(''),
  close_reason:  z.string().optional().default('unknown'),
  balance_after: z.number().optional(),
  risk_pct:      z.number().optional(),
});

const TradesPayloadSchema = z.object({
  alias:  z.string().optional().default('default'),
  trades: z.array(TradeSchema),
});

// ── Helpers ───────────────────────────────────────────────────────────────────

async function getModuleName(magic: number): Promise<string> {
  const row = await queryOne<{ name: string }>(
    'SELECT name FROM module_map WHERE magic = $1',
    [magic]
  );
  return row?.name ?? `MAGIC_${magic}`;
}

/** Hitung sesi trading berdasarkan jam UTC open_time */
function calcSession(openTimeIso: string): 'Asia' | 'London' | 'NY' | 'Closed' {
  const h = new Date(openTimeIso).getUTCHours();
  if (h >= 0  && h < 7)  return 'Asia';
  if (h >= 7  && h < 12) return 'London';
  if (h >= 12 && h < 21) return 'NY';
  return 'Closed';
}

/** Hitung pips berdasarkan symbol */
function calcPips(symbol: string, openPrice: number, closePrice: number, type: 'BUY' | 'SELL'): number {
  const diff = type === 'BUY' ? closePrice - openPrice : openPrice - closePrice;
  const sym  = symbol.toUpperCase();
  // XAU: 1 pip = 0.1 (harga dalam USD/oz)
  if (sym.includes('XAU') || sym.includes('GOLD')) return parseFloat((diff / 0.1).toFixed(1));
  // JPY pairs: 1 pip = 0.01
  if (sym.includes('JPY')) return parseFloat((diff / 0.01).toFixed(1));
  // NAS100, US30, indices: 1 pip = 1 point
  if (sym.includes('NAS') || sym.includes('US30') || sym.includes('SPX')) return parseFloat(diff.toFixed(1));
  // Default FX: 1 pip = 0.0001
  return parseFloat((diff / 0.0001).toFixed(1));
}

/** Hitung R-multiple dari sl_initial */
function calcRMultiple(openPrice: number, closePrice: number, slInitial: number, type: 'BUY' | 'SELL'): number | null {
  if (!slInitial || slInitial === 0) return null;
  const risk   = Math.abs(openPrice - slInitial);
  if (risk === 0) return null;
  const gained = type === 'BUY' ? closePrice - openPrice : openPrice - closePrice;
  return parseFloat((gained / risk).toFixed(2));
}

// ── POST /api/ingest/snapshot ─────────────────────────────────────────────────

ingestRouter.post('/snapshot', apiKeyAuth, async (req: Request, res: Response) => {
  const result = SnapshotSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ ok: false, error: result.error.flatten() });
    return;
  }

  const data       = result.data;
  const serverTime = new Date().toISOString();
  const alias      = data.account.alias;

  try {
    // Cek seq — buang snapshot lama
    const latest = await queryOne<{ seq: number }>(
      'SELECT seq FROM snapshots_latest WHERE alias = $1',
      [alias]
    );
    if (latest && data.seq < latest.seq) {
      res.json({ ok: true, ignored: true, server_time: serverTime });
      return;
    }

    // Resolve module names
    const moduleNames = new Map<number, string>();
    for (const pos of data.positions) {
      if (!moduleNames.has(pos.magic)) {
        moduleNames.set(pos.magic, await getModuleName(pos.magic));
      }
    }

    await withTransaction(async (client) => {
      // Upsert snapshot
      await client.query(`
        INSERT INTO snapshots_latest (alias, seq, received_at, payload)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (alias) DO UPDATE SET
          seq         = EXCLUDED.seq,
          received_at = EXCLUDED.received_at,
          payload     = EXCLUDED.payload
      `, [alias, data.seq, serverTime, JSON.stringify(data)]);

      // Hapus posisi yang tidak ada di snapshot terbaru
      const tickets = data.positions.map(p => p.ticket);
      if (tickets.length > 0) {
        await client.query(
          `DELETE FROM positions_live WHERE alias = $1 AND ticket != ALL($2)`,
          [alias, tickets]
        );
      } else {
        await client.query('DELETE FROM positions_live WHERE alias = $1', [alias]);
      }

      // Upsert semua posisi
      for (const pos of data.positions) {
        const moduleName = moduleNames.get(pos.magic) ?? `MAGIC_${pos.magic}`;
        await client.query(`
          INSERT INTO positions_live
            (ticket, alias, magic, module_name, symbol, type, lot,
             open_time, open_price, price_now, sl, tp, locked,
             profit, swap, commission, comment, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
          ON CONFLICT (ticket) DO UPDATE SET
            price_now  = EXCLUDED.price_now,
            profit     = EXCLUDED.profit,
            locked     = EXCLUDED.locked,
            sl         = EXCLUDED.sl,
            tp         = EXCLUDED.tp,
            updated_at = EXCLUDED.updated_at
        `, [
          pos.ticket, alias, pos.magic, moduleName, pos.symbol ?? 'XAUUSDc',
          pos.type, pos.lot, pos.open_time, pos.open_price, pos.price_now,
          pos.sl ?? 0, pos.tp ?? 0, pos.locked ?? false,
          pos.profit, pos.swap ?? 0, pos.commission ?? 0,
          pos.comment ?? '', serverTime,
        ]);
      }
    });

    // Broadcast ke SSE
    hub.broadcast('snapshot', {
      account:     data.account,
      guards:      data.guards,
      market:      data.market,
      positions:   data.positions.map(p => ({
        ...p,
        module_name: moduleNames.get(p.magic) ?? `MAGIC_${p.magic}`,
      })),
      received_at: serverTime,
      status:      'LIVE',
    });

    res.json({ ok: true, server_time: serverTime });
  } catch (err) {
    console.error('[ingest/snapshot]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── POST /api/ingest/trades ───────────────────────────────────────────────────

ingestRouter.post('/trades', apiKeyAuth, async (req: Request, res: Response) => {
  const result = TradesPayloadSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ ok: false, error: result.error.flatten() });
    return;
  }

  const { alias, trades } = result.data;
  const serverTime = new Date().toISOString();

  try {
    const inserted: typeof trades = [];

    await withTransaction(async (client) => {
      for (const t of trades) {
        const moduleName = await getModuleName(t.magic);
        const pips       = calcPips(t.symbol ?? 'XAUUSDc', t.open_price, t.close_price, t.type);
        const rMultiple  = calcRMultiple(t.open_price, t.close_price, t.sl_initial ?? 0, t.type);
        const session    = calcSession(t.open_time);

        // risk_pct dikirim EA atau null
        const riskPct = t.risk_pct ?? null;

        await client.query(`
          INSERT INTO trades
            (position_id, alias, magic, module_name, symbol, type, lot,
             open_time, close_time, open_price, close_price, sl_initial,
             profit, commission, swap, comment, close_reason, balance_after,
             pips, risk_pct, r_multiple, session)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
          ON CONFLICT (position_id) DO NOTHING
        `, [
          t.position_id, alias, t.magic, moduleName,
          t.symbol ?? 'XAUUSDc', t.type, t.lot,
          t.open_time, t.close_time, t.open_price, t.close_price,
          t.sl_initial ?? 0, t.profit, t.commission ?? 0, t.swap ?? 0,
          t.comment ?? '', t.close_reason ?? 'unknown',
          t.balance_after ?? null,
          pips, riskPct, rMultiple, session,
        ]);

        inserted.push(t);

        hub.broadcast('trade_closed', {
          ...t,
          module_name: moduleName,
          pips, r_multiple: rMultiple, session,
        });
      }
    });

    res.json({ ok: true, server_time: serverTime, count: inserted.length });
  } catch (err) {
    console.error('[ingest/trades]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── POST /api/ingest/equity ───────────────────────────────────────────────────

ingestRouter.post('/equity', apiKeyAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    alias:  z.string().optional().default('default'),
    points: z.array(z.object({
      t:       z.string(),
      balance: z.number(),
      equity:  z.number(),
    })),
  });

  const result = schema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ ok: false, error: result.error.flatten() });
    return;
  }

  try {
    await withTransaction(async (client) => {
      for (const p of result.data.points) {
        await client.query(
          'INSERT INTO equity_points (alias, t, balance, equity) VALUES ($1, $2, $3, $4)',
          [result.data.alias, p.t, p.balance, p.equity]
        );
      }
    });

    res.json({ ok: true, count: result.data.points.length });
  } catch (err) {
    console.error('[ingest/equity]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});
