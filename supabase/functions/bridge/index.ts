import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const reply = (text: string) =>
  new Response(text, { headers: { "Content-Type": "text/plain" } });

const sha256 = async (text: string) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null);

const log = async (userId: string, message: string, level: string) => {
  const { error } = await supabase.from("activity_log").insert({ user_id: userId, message, level });
  if (error) console.error("activity_log:", error.message);
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply("ERR|POST only");

  let body: any;
  try {
    body = await req.json();
  } catch {
    return reply("ERR|Bad request");
  }

  const { action, account_id, token } = body ?? {};
  if (typeof account_id !== "string" || typeof token !== "string" || !account_id || !token) {
    return reply("ERR|Missing Bridge ID or token");
  }

  const { data: account } = await supabase
    .from("trading_accounts")
    .select("*")
    .eq("id", account_id)
    .maybeSingle();

  if (!account || account.bridge_token_hash !== (await sha256(token))) {
    return reply("ERR|Bridge ID or token is wrong");
  }

  const now = new Date().toISOString();
  const label = `${account.broker_name} ${account.account_login} (${account.account_type})`;

  // ---------------------------------------------------------------- heartbeat
  if (action === "heartbeat") {
    const reportedType = body.trade_mode === "real" ? "live" : "demo";
    let problem: string | null = null;
    if (String(body.login) !== String(account.account_login)) {
      problem = `MT5 is logged in to account ${body.login}, but this bridge is for ${account.account_login}.`;
    } else if (reportedType !== account.account_type) {
      problem = `You added this as a ${account.account_type} account, but MT5 says it is a ${reportedType} account.`;
    }

    const newStatus = problem ? "mismatch" : "connected";
    await supabase
      .from("trading_accounts")
      .update({
        status: newStatus,
        status_message: problem,
        last_seen_at: now,
        balance: problem ? null : num(body.balance),
        equity: problem ? null : num(body.equity),
        currency: problem ? null : String(body.currency ?? "").slice(0, 8) || null,
      })
      .eq("id", account.id);

    if (account.status !== newStatus) {
      await log(
        account.user_id,
        problem ? `Bridge blocked for ${label}: ${problem}` : `MT5 connected: ${label}`,
        problem ? "error" : "success",
      );
    }
    return reply(problem ? `ERR|${problem}` : "OK");
  }

  // Everything below needs a healthy, verified connection.
  if (account.status !== "connected") return reply("ERR|Account is not verified. Check the heartbeat.");
  
  // ------------------------------------------------------------------- config
  if (action === "config") {
    const { data: s } = await supabase
      .from("bot_settings")
      .select("*")
      .eq("account_id", account.id)
      .maybeSingle();
    if (!s) return reply("NONE");

    // "Trade" only counts when the master switch on the account is on.
    const mode = s.mode === "trade" && !account.trading_enabled ? "signals_only" : s.mode;

    return reply(
      [
        "CFG", s.symbol, mode, s.lot_size, s.entry_move_pips, s.entry_window_seconds,
        s.max_spread_pips, s.cooldown_seconds, s.max_open_trades, s.sl_pips,
        s.trail_start_pips, s.trail_distance_pips, s.trail_step_pips,
        s.opposite_stop_enabled ? 1 : 0, s.opposite_stop_pips, s.daily_loss_limit,
        s.opposite_stop_enabled ? 1 : 0, s.opposite_stop_pips, s.daily_loss_limit,
        s.pip_size ?? 0,
      ].join("|"),
    );
  }

  // ---------------------------------------------------------------------- log
  if (action === "log") {
    const level = ["info", "success", "warning", "error"].includes(body.level) ? body.level : "info";
    await log(account.user_id, `Bot (${label}): ${String(body.message ?? "").slice(0, 280)}`, level);
    return reply("OK");
  }
    // ------------------------------------------------------------------- trades
  if (action === "trades") {
    const toIso = (sec: unknown) => {
      const n = Number(sec);
      return Number.isFinite(n) && n > 1e9 && n < 4.2e9 ? new Date(n * 1000).toISOString() : null;
    };
    const list = Array.isArray(body.trades) ? body.trades.slice(0, 20) : [];
    const rows: Record<string, unknown>[] = [];
    for (const t of list) {
      const side = t?.side === "buy" || t?.side === "sell" ? t.side : null;
      const closeTime = toIso(t?.close_time);
      const profit = num(t?.profit);
      if (!side || !closeTime || profit === null || !t?.deal || typeof t?.symbol !== "string") continue;
      rows.push({
        user_id: account.user_id,
        account_id: account.id,
        deal_ticket: String(t.deal).slice(0, 30),
        position_id: t.pos ? String(t.pos).slice(0, 30) : null,
        symbol: t.symbol.slice(0, 20),
        side,
        volume: num(t.volume),
        open_price: num(t.open_price),
        close_price: num(t.close_price),
        open_time: toIso(t.open_time),
        close_time: closeTime,
        profit,
        kind: ["entry", "reversal", "test"].includes(t.kind) ? t.kind : "other",
        close_reason: ["stop", "target", "stop_out", "bot", "manual"].includes(t.reason) ? t.reason : "other",
      });
    }
    if (rows.length > 0) {
      const { error } = await supabase
        .from("bot_trades")
        .upsert(rows, { onConflict: "account_id,deal_ticket", ignoreDuplicates: true });
      if (error) {
        console.error("bot_trades:", error.message);
        return reply("ERR|Could not save trades");
      }
    }
    return reply("OK");
  }
  // --------------------------------------------------------------------- poll
  if (action === "poll") {
    await supabase.from("trading_accounts").update({ last_seen_at: now }).eq("id", account.id);

    // Orders that waited too long are cancelled, so a stale order never fires at an old price.
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    await supabase
      .from("bridge_commands")
      .update({ status: "rejected", message: "Expired before MT5 picked it up.", updated_at: now })
      .eq("account_id", account.id)
      .eq("status", "pending")
      .lt("created_at", cutoff);

    if (!account.trading_enabled) return reply("NONE");

    const { data: cmds } = await supabase
      .from("bridge_commands")
      .select("*")
      .eq("account_id", account.id)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(5);

    if (!cmds || cmds.length === 0) return reply("NONE");

    await supabase
      .from("bridge_commands")
      .update({ status: "sent", updated_at: now })
      .in("id", cmds.map((c) => c.id));

    return reply(
      cmds.map((c) => `CMD|${c.id}|${c.symbol}|${c.side}|${c.volume}|${c.sl_pips}|${c.tp_pips}`).join("\n"),
    );
  }

  // ------------------------------------------------------------------- report
  if (action === "report") {
    const { command_id, status, ticket, message } = body;
    if (status !== "filled" && status !== "rejected") return reply("ERR|Bad status");

    const { data: cmd } = await supabase
      .from("bridge_commands")
      .update({
        status,
        ticket: ticket ? String(ticket).slice(0, 40) : null,
        message: String(message ?? "").slice(0, 300),
        updated_at: now,
      })
      .eq("id", command_id)
      .eq("account_id", account.id)
      .eq("status", "sent")
      .select("symbol, side, volume")
      .maybeSingle();

    if (cmd) {
      await log(
        account.user_id,
        status === "filled"
          ? `Order filled on ${label}: ${cmd.side} ${cmd.volume} ${cmd.symbol} (ticket ${ticket})`
          : `Order rejected on ${label}: ${cmd.side} ${cmd.volume} ${cmd.symbol}. ${message ?? ""}`,
        status === "filled" ? "success" : "error",
      );
    }
    return reply("OK");
  }

  return reply("ERR|Unknown action");
});
