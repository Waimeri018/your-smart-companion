import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type BotMode = "off" | "signals_only" | "trade" | "close_all";

export interface BotSettings {
  mode: BotMode;
  symbol: string;
  lot_size: number;
  entry_move_pips: number;
  entry_window_seconds: number;
  max_spread_pips: number;
  cooldown_seconds: number;
  max_open_trades: number;
  sl_pips: number;
  trail_start_pips: number;
  trail_distance_pips: number;
  trail_step_pips: number;
  opposite_stop_enabled: boolean;
  opposite_stop_pips: number;
  daily_loss_limit: number;
  pip_size: number;
}

export const DEFAULT_SETTINGS: BotSettings = {
  mode: "off",
  symbol: "EURUSD",
  lot_size: 0.01,
  entry_move_pips: 3,
  entry_window_seconds: 10,
  max_spread_pips: 1.5,
  cooldown_seconds: 30,
  max_open_trades: 1,
  sl_pips: 10,
  trail_start_pips: 5,
  trail_distance_pips: 5,
  trail_step_pips: 1,
  opposite_stop_enabled: false,
  opposite_stop_pips: 3,
  daily_loss_limit: 0,
  pip_size: 0,
};

export type NumericKey = Exclude<keyof BotSettings, "mode" | "symbol" | "opposite_stop_enabled">;

export interface FieldDef {
  key: NumericKey;
  label: string;
  help: string;
  min: number;
  max: number;
  integer?: boolean;
}

export const ENTRY_FIELDS: FieldDef[] = [
  { key: "entry_move_pips", label: "Price move that triggers an entry (pips)", help: "How far the price must move within the time window below.", min: 0.1, max: 1000 },
  { key: "entry_window_seconds", label: "Time window (seconds)", help: "The move has to happen within this many seconds.", min: 1, max: 600, integer: true },
  { key: "max_spread_pips", label: "Maximum spread (pips)", help: "The bot skips entries when the broker's spread is wider than this.", min: 0.1, max: 1000 },
  { key: "cooldown_seconds", label: "Wait between entries (seconds)", help: "Pause after an entry before the next one. Use 0 for no pause.", min: 0, max: 86400, integer: true },
  { key: "max_open_trades", label: "Maximum open trades", help: "The bot won't open more than this many at once.", min: 1, max: 20, integer: true },
  { key: "lot_size", label: "Lot size", help: "Size of each trade. Start with the smallest your broker allows.", min: 0.01, max: 100 },
];

export const STOP_FIELDS: FieldDef[] = [
  { key: "sl_pips", label: "Starting stop loss (pips)", help: "Every trade gets one, so no trade is ever unprotected.", min: 0.1, max: 100000 },
  { key: "trail_start_pips", label: "Start trailing after profit of (pips)", help: "Use 0 to trail from the start.", min: 0, max: 100000 },
  { key: "trail_distance_pips", label: "Trailing distance (pips)", help: "How far behind the price the stop follows.", min: 0.1, max: 100000 },
  { key: "trail_step_pips", label: "Trailing step (pips)", help: "The stop only moves when it can improve by at least this much.", min: 0.1, max: 10000 },
];

export const OPPOSITE_FIELD: FieldDef = {
  key: "opposite_stop_pips",
  label: "Opposite stop distance (pips)",
  help: "How far beyond the stop loss the opposite order sits. It follows the stop loss as it trails.",
  min: 0.1,
  max: 10000,
};

export const SAFETY_FIELDS: FieldDef[] = [
  { key: "daily_loss_limit", label: "Daily loss limit (account currency)", help: "The bot stops for the day when losses reach this. Use 0 for no limit. Setting one is strongly recommended.", min: 0, max: 1_000_000_000 },
];

export const PIP_FIELD: FieldDef = {
  key: "pip_size",
  label: "Price size of one pip",
  help: "How much the price changes for one pip. For example 0.10 means a 10 pip stop is a price distance of 1.00.",
  min: 0,
  max: 100000,
};

export const ALL_FIELDS: FieldDef[] = [
  ...ENTRY_FIELDS, ...STOP_FIELDS, OPPOSITE_FIELD, ...SAFETY_FIELDS, PIP_FIELD,
];

export interface Preset {
  id: "auto" | "gold" | "bitcoin";
  label: string;
  unit: number;
  symbol?: string;
  values?: Partial<Record<NumericKey, number>>;
}

// Starting points to test on a demo account. They are not recommendations.
export const PRESETS: Preset[] = [
  { id: "auto", label: "Automatic (forex pairs)", unit: 0 },
  {
    id: "gold", label: "Gold (XAUUSD)", unit: 0.1, symbol: "XAUUSD",
    values: {
      lot_size: 0.01, entry_move_pips: 10, entry_window_seconds: 10, max_spread_pips: 5, cooldown_seconds: 60,
      sl_pips: 40, trail_start_pips: 20, trail_distance_pips: 15, trail_step_pips: 3, opposite_stop_pips: 10,
    },
  },
  {
    id: "bitcoin", label: "Bitcoin (BTCUSD)", unit: 1, symbol: "BTCUSD",
    values: {
      lot_size: 0.01, entry_move_pips: 60, entry_window_seconds: 20, max_spread_pips: 25, cooldown_seconds: 60,
      sl_pips: 150, trail_start_pips: 80, trail_distance_pips: 60, trail_step_pips: 10, opposite_stop_pips: 30,
    },
  },
];

// Cast keeps TypeScript quiet until your Supabase types are regenerated.
const table = () => (supabase as any).from("bot_settings");

const fromRow = (row: any): BotSettings => {
  const out: any = { ...DEFAULT_SETTINGS, mode: row.mode, symbol: row.symbol, opposite_stop_enabled: !!row.opposite_stop_enabled };
  for (const f of ALL_FIELDS) out[f.key] = Number(row[f.key] ?? DEFAULT_SETTINGS[f.key]);
  return out as BotSettings;
};

export const useBotSettings = (accountId: string | null) => {
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    setLoading(true);
    table()
      .select("*")
      .eq("account_id", accountId)
      .maybeSingle()
      .then(({ data, error }: any) => {
        if (cancelled) return;
        if (error) toast.error("Couldn't load the bot settings.");
        setSettings(data ? fromRow(data) : DEFAULT_SETTINGS);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const save = async (next: BotSettings) => {
    if (!accountId) return false;
    setSaving(true);
    const { error } = await table().upsert(
      { account_id: accountId, ...next, updated_at: new Date().toISOString() },
      { onConflict: "account_id" },
    );
    setSaving(false);
    if (error) {
      toast.error(
        error.message.includes("pip_size")
          ? "The database is missing the pip_size column. Run the latest migration first."
          : error.message,
      );
      return false;
    }
    setSettings(next);
    toast.success("Settings saved. The bot picks them up within about 10 seconds.");
    return true;
  };

  return { settings, loading, saving, save };
};
