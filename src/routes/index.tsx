import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Profit Pilot Control | MT5 robot dashboard" },
      { name: "description", content: "Start, stop, tune and monitor your Profit Pilot robot across many MT5 accounts." },
      { property: "og:title", content: "Profit Pilot Control" },
      { property: "og:description", content: "Start, stop, tune and monitor your Profit Pilot robot across many MT5 accounts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type Account = Tables<"trading_accounts">;
type Settings = {
  lot_mode: "fixed" | "risk";
  fixed_lot: number;
  risk_percent: number;
  max_lot: number;
  max_daily_loss: number;
  max_drawdown_pct: number;
  max_spread: number;
  enable_buy: boolean;
  enable_sell: boolean;
  use_session_filter: boolean;
  session_start: string;
  session_end: string;
  close_all_on_stop: boolean;
};

const ONLINE_MS = 30_000;

function health(a: Account, now: number) {
  if (!a.last_seen) return { label: "Waiting for robot", tone: "muted" as const };
  const age = now - new Date(a.last_seen).getTime();
  if (age > ONLINE_MS) return { label: "Offline", tone: "bad" as const };
  if ((a.drawdown_pct ?? 0) >= 0.8 * Number((a.settings as Settings).max_drawdown_pct ?? 10))
    return { label: "At risk", tone: "warn" as const };
  if (a.ea_status && /halt|error/i.test(a.ea_status)) return { label: a.ea_status, tone: "warn" as const };
  return { label: "Online", tone: "good" as const };
}

const toneCls = {
  good: "bg-success",
  warn: "bg-warning",
  bad: "bg-destructive",
  muted: "bg-muted-foreground",
};

function money(v: number | null, cur?: string | null) {
  if (v == null) return "—";
  return `${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${cur ? " " + cur : ""}`;
}

function Dashboard() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [now, setNow] = useState(Date.now());
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<Account | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("trading_accounts").select("*").order("created_at");
    if (error) toast.error("Could not load accounts");
    else setAccounts(data);
  }, []);

  useEffect(() => {
    if (!user) return;
    load();
    const ch = supabase
      .channel("accounts")
      .on("postgres_changes", { event: "*", schema: "public", table: "trading_accounts" }, () => load())
      .subscribe();
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(t);
    };
  }, [user, load]);

  async function addAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const { error } = await supabase.from("trading_accounts").insert({ name: newName.trim().slice(0, 80) });
    if (error) {
      toast.error(error.message);
      return;
    }
    setNewName("");
    toast.success("Account added. Copy its connection code into the robot.");
    load();
  }

  async function toggle(a: Account, enabled: boolean) {
    setAccounts((xs) => xs.map((x) => (x.id === a.id ? { ...x, enabled } : x)));
    const { error } = await supabase.from("trading_accounts").update({ enabled }).eq("id", a.id);
    if (error) {
      toast.error(error.message);
      load();
    }
  }

  async function setAll(enabled: boolean) {
    const { error } = await supabase
      .from("trading_accounts")
      .update({ enabled })
      .in("id", accounts.map((a) => a.id));
    if (error) toast.error(error.message);
    else toast.success(enabled ? "All robots started" : "All robots stopped");
    load();
  }

  async function remove(a: Account) {
    if (!confirm(`Remove "${a.name}"? The robot on that account will stop receiving commands.`)) return;
    await supabase.from("trading_accounts").delete().eq("id", a.id);
    load();
  }

  if (!user) return null;

  const online = accounts.filter((a) => health(a, now).tone === "good").length;
  const totalEq = accounts.reduce((s, a) => s + Number(a.equity ?? 0), 0);
  const totalPl = accounts.reduce((s, a) => s + Number(a.floating_pl ?? 0), 0);

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <p className="font-mono-num text-xs uppercase tracking-widest text-primary">Profit Pilot</p>
            <h1 className="text-lg font-semibold">Robot control panel</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">{user.email}</span>
            <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Accounts" value={String(accounts.length)} />
          <Stat label="Online now" value={`${online} / ${accounts.length}`} />
          <Stat label="Total equity" value={money(totalEq)} />
          <Stat label="Open profit/loss" value={money(totalPl)} tone={totalPl >= 0 ? "good" : "bad"} />
        </section>

        <section className="flex flex-col gap-3 rounded-lg border bg-card p-4 md:flex-row md:items-center md:justify-between">
          <form onSubmit={addAccount} className="flex flex-1 gap-2">
            <Input
              placeholder="Account name, e.g. FX Pesa Live 1"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="max-w-sm"
            />
            <Button type="submit">Add account</Button>
          </form>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setAll(true)} disabled={!accounts.length}>
              Start all
            </Button>
            <Button variant="destructive" onClick={() => setAll(false)} disabled={!accounts.length}>
              Stop all
            </Button>
          </div>
        </section>

        {accounts.length === 0 ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
            Add your first account above, then paste its connection code into the robot in MT5.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-card text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Health</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Equity</th>
                  <th className="px-4 py-3 text-right">Open P/L</th>
                  <th className="px-4 py-3 text-right">Today</th>
                  <th className="px-4 py-3 text-right">Drawdown</th>
                  <th className="px-4 py-3 text-right">Trades</th>
                  <th className="px-4 py-3">Robot</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const h = health(a, now);
                  return (
                    <tr key={a.id} className="border-t align-top">
                      <td className="px-4 py-3">
                        <div className="font-medium">{a.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {a.account_number ? `#${a.account_number} · ${a.server ?? a.broker ?? ""}` : "Not connected yet"}
                        </div>
                        <button
                          className="font-mono-num mt-1 rounded bg-muted px-1.5 py-0.5 text-xs text-primary hover:bg-accent"
                          title="Copy connection code"
                          onClick={() => {
                            navigator.clipboard.writeText(a.connection_code);
                            toast.success("Connection code copied");
                          }}
                        >
                          {a.connection_code}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${toneCls[h.tone]}`} />
                          {h.label}
                        </div>
                        {a.last_seen && (
                          <div className="text-xs text-muted-foreground">
                            {Math.max(0, Math.round((now - new Date(a.last_seen).getTime()) / 1000))}s ago
                          </div>
                        )}
                        {a.last_message && <div className="max-w-[16rem] text-xs text-muted-foreground">{a.last_message}</div>}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right">{money(a.balance, a.currency)}</td>
                      <td className="font-mono-num px-4 py-3 text-right">{money(a.equity)}</td>
                      <td className={`font-mono-num px-4 py-3 text-right ${Number(a.floating_pl) < 0 ? "text-destructive" : "text-success"}`}>
                        {money(a.floating_pl)}
                      </td>
                      <td className={`font-mono-num px-4 py-3 text-right ${Number(a.daily_pl) < 0 ? "text-destructive" : "text-success"}`}>
                        {money(a.daily_pl)}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right">
                        {a.drawdown_pct == null ? "—" : `${Number(a.drawdown_pct).toFixed(1)}%`}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right">{a.open_positions ?? "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Switch checked={a.enabled} onCheckedChange={(v) => toggle(a, v)} aria-label={`Robot on ${a.name}`} />
                          <span className="text-xs">{a.enabled ? "On" : "Off"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button size="sm" variant="outline" onClick={() => setEditing(a)}>
                          Settings
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => remove(a)}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <AuditLog accounts={accounts} />

        <HowTo />
      </div>

      {editing && <SettingsDialog account={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`font-mono-num mt-1 text-xl ${tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : ""}`}>
        {value}
      </p>
    </div>
  );
}

function HowTo() {
  const url = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <section className="rounded-lg border bg-card p-5 text-sm">
      <h2 className="font-semibold">Connect a robot in 3 steps</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">
        <li>
          In MT5 go to Tools → Options → Expert Advisors, tick “Allow WebRequest for listed URL” and add{" "}
          <code className="font-mono-num text-primary">{url}</code>
        </li>
        <li>Drag Profit Pilot V17 onto an XAUUSD chart. In its inputs, paste this address as “Panel address” and the account's connection code.</li>
        <li>Turn on Algo Trading. The account shows “Online” here within a few seconds. Use the switch to start or stop it.</li>
      </ol>
    </section>
  );
}

function SettingsDialog({ account, onClose, onSaved }: { account: Account; onClose: () => void; onSaved: () => void }) {
  const [s, setS] = useState<Settings>(account.settings as Settings);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));
  const numField = (k: keyof Settings, label: string, step = "0.01") => (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input type="number" step={step} min="0" value={String(s[k])} onChange={(e) => set(k, Number(e.target.value) as never)} />
    </div>
  );
  const boolField = (k: keyof Settings, label: string) => (
    <label className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-sm">
      {label}
      <Switch checked={Boolean(s[k])} onCheckedChange={(v) => set(k, v as never)} />
    </label>
  );

  async function save() {
    if (s.fixed_lot <= 0 || s.max_lot <= 0) {
      toast.error("Lot sizes must be above 0");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(s.session_start) || !/^\d{2}:\d{2}$/.test(s.session_end)) {
      toast.error("Session times must look like 08:00");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("trading_accounts").update({ settings: s }).eq("id", account.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Saved. The robot picks this up within seconds.");
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Settings · {account.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2">
            {(["fixed", "risk"] as const).map((m) => (
              <Button key={m} size="sm" variant={s.lot_mode === m ? "default" : "outline"} onClick={() => set("lot_mode", m)}>
                {m === "fixed" ? "Fixed lot" : "% risk"}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {numField("fixed_lot", "Fixed lot size")}
            {numField("risk_percent", "Risk per trade (%)", "0.1")}
            {numField("max_lot", "Maximum lot")}
            {numField("max_spread", "Max spread (points)", "1")}
            {numField("max_daily_loss", "Max daily loss (money)", "1")}
            {numField("max_drawdown_pct", "Max drawdown (%)", "0.5")}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {boolField("enable_buy", "Allow buys")}
            {boolField("enable_sell", "Allow sells")}
            {boolField("use_session_filter", "Trading hours only")}
            {boolField("close_all_on_stop", "Close trades on stop")}
          </div>
          {s.use_session_filter && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Start (server time)</Label>
                <Input value={s.session_start} onChange={(e) => set("session_start", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End (server time)</Label>
                <Input value={s.session_end} onChange={(e) => set("session_end", e.target.value)} />
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>Save settings</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Log = Tables<"audit_logs">;
const catLabel: Record<string, string> = { connection: "Connection", status: "Robot status", settings: "Settings" };

function describe(l: Log) {
  const d = (l.details ?? {}) as { from?: any; to?: any; message?: string; account_number?: string; server?: string; offline_since?: string } & Record<string, any>;
  if (l.category === "settings" && l.action === "Settings changed")
    return Object.entries(l.details as Record<string, { from?: unknown; to?: unknown }>).map(([k, v]) => `${k.replace(/_/g, " ")}: ${JSON.stringify(v?.from)} → ${JSON.stringify(v?.to)}`).join(", ");
  if (l.category === "status") return `${d.from ?? "—"} → ${d.to ?? "—"}${d.message ? ` (${d.message})` : ""}`;
  if (d.account_number) return `#${d.account_number}${d.server ? " · " + d.server : ""}`;
  if (d.from !== undefined) return `${d.from} → ${d.to}`;
  if (d.offline_since) return `Last seen ${new Date(d.offline_since).toLocaleString()}`;
  return "";
}

function AuditLog({ accounts }: { accounts: Account[] }) {
  const [logs, setLogs] = useState<Log[]>([]);
  const [cat, setCat] = useState("all");
  const [acct, setAcct] = useState("all");

  const load = useCallback(async () => {
    let q = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
    if (cat !== "all") q = q.eq("category", cat);
    if (acct !== "all") q = q.eq("account_id", acct);
    const { data } = await q;
    setLogs(data ?? []);
  }, [cat, acct]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("audit")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "audit_logs" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const sel = "h-9 rounded-md border bg-background px-2 text-sm";
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex flex-col gap-2 border-b p-4 md:flex-row md:items-center md:justify-between">
        <h2 className="font-semibold">Activity log</h2>
        <div className="flex gap-2">
          <select className={sel} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by type">
            <option value="all">All events</option>
            <option value="connection">Connections</option>
            <option value="status">Robot status</option>
            <option value="settings">Settings</option>
          </select>
          <select className={sel} value={acct} onChange={(e) => setAcct(e.target.value)} aria-label="Filter by account">
            <option value="all">All accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
      </div>
      {logs.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <ul className="max-h-[28rem] divide-y overflow-y-auto text-sm">
          {logs.map((l) => (
            <li key={l.id} className="grid gap-1 px-4 py-2 md:grid-cols-[11rem_9rem_1fr]">
              <span className="font-mono-num text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString()}</span>
              <span className="text-xs uppercase tracking-wide text-primary">{catLabel[l.category] ?? l.category}</span>
              <div>
                <span className="font-medium">{l.account_name}</span> · {l.action}
                <span className="ml-2 text-xs text-muted-foreground">by {l.source === "robot" ? "robot" : "you"}</span>
                {describe(l) && <div className="break-words text-xs text-muted-foreground">{describe(l)}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
