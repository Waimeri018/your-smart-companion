import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// The MT5 robot calls this every few seconds. It sends account health and
// receives its on/off state plus settings as simple "key=value" lines,
// which are easy to read in MQL5.
const num = z.coerce.number().finite().optional();
const Body = z.object({
  code: z.string().trim().min(8).max(64),
  account_number: z.string().max(64).optional(),
  broker: z.string().max(128).optional(),
  server: z.string().max(128).optional(),
  currency: z.string().max(16).optional(),
  symbol: z.string().max(32).optional(),
  balance: num,
  equity: num,
  margin_level: num,
  floating_pl: num,
  daily_pl: num,
  open_positions: z.coerce.number().int().min(0).max(100000).optional(),
  drawdown_pct: num,
  ea_status: z.string().max(64).optional(),
  message: z.string().max(500).optional(),
});

function text(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export const Route = createFileRoute("/api/public/ea/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try {
          const t = await request.text();
          raw = JSON.parse(t.replace(/\0+$/, ""));
        } catch {
          return text("error=bad_json", 400);
        }
        const parsed = Body.safeParse(raw);
        if (!parsed.success) return text("error=bad_input", 400);
        const d = parsed.data;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: acct, error } = await supabaseAdmin
          .from("trading_accounts")
          .select("id, enabled, settings, account_number")
          .eq("connection_code", d.code.toUpperCase())
          .maybeSingle();
        if (error) return text("error=server", 500);
        if (!acct) return text("error=unknown_code", 404);

        // Lock the code to the first MT5 account that uses it.
        if (acct.account_number && d.account_number && acct.account_number !== d.account_number) {
          return text("error=code_used_by_other_account", 403);
        }

        await supabaseAdmin
          .from("trading_accounts")
          .update({
            account_number: d.account_number ?? acct.account_number,
            broker: d.broker ?? null,
            server: d.server ?? null,
            currency: d.currency ?? null,
            symbol: d.symbol ?? null,
            balance: d.balance ?? null,
            equity: d.equity ?? null,
            margin_level: d.margin_level ?? null,
            floating_pl: d.floating_pl ?? null,
            daily_pl: d.daily_pl ?? null,
            open_positions: d.open_positions ?? null,
            drawdown_pct: d.drawdown_pct ?? null,
            ea_status: d.ea_status ?? null,
            last_message: d.message ?? null,
            last_seen: new Date().toISOString(),
          })
          .eq("id", acct.id);

        const s = (acct.settings ?? {}) as Record<string, unknown>;
        const b = (v: unknown) => (v ? "1" : "0");
        const lines = [
          "ok=1",
          `enabled=${b(acct.enabled)}`,
          `lot_mode=${s["lot_mode"] === "risk" ? "risk" : "fixed"}`,
          `fixed_lot=${Number(s["fixed_lot"] ?? 0.01)}`,
          `risk_percent=${Number(s["risk_percent"] ?? 1)}`,
          `max_lot=${Number(s["max_lot"] ?? 10)}`,
          `max_daily_loss=${Number(s["max_daily_loss"] ?? 100)}`,
          `max_drawdown_pct=${Number(s["max_drawdown_pct"] ?? 10)}`,
          `max_spread=${Number(s["max_spread"] ?? 25)}`,
          `enable_buy=${b(s["enable_buy"] ?? true)}`,
          `enable_sell=${b(s["enable_sell"] ?? true)}`,
          `use_session_filter=${b(s["use_session_filter"])}`,
          `session_start=${String(s["session_start"] ?? "08:00")}`,
          `session_end=${String(s["session_end"] ?? "20:00")}`,
          `close_all_on_stop=${b(s["close_all_on_stop"])}`,
        ];
        return text(lines.join("\n") + "\n");
      },
    },
  },
});
