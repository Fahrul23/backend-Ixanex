import { z } from 'zod';

export const PositionSchema = z.object({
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

export const AccountSchema = z.object({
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

export const GuardsSchema = z.object({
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

export const MarketSchema = z.object({
  bid:           z.number(),
  ask:           z.number(),
  spread_points: z.number().optional().default(0),
}).optional();

export const SnapshotSchema = z.object({
  seq:       z.number().int(),
  sent_at:   z.string(),
  account:   AccountSchema,
  guards:    GuardsSchema,
  market:    MarketSchema,
  positions: z.array(PositionSchema).default([]),
});

export const TradeSchema = z.object({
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
  risk_pct:     z.number().optional(),
});

export const TradesPayloadSchema = z.object({
  alias:  z.string().optional().default('default'),
  trades: z.array(TradeSchema),
});

export const EquityPayloadSchema = z.object({
  alias:  z.string().optional().default('default'),
  points: z.array(z.object({
    t:       z.string(),
    balance: z.number(),
    equity:  z.number(),
  })),
});
