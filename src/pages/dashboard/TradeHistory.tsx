import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTradingAccounts } from "@/hooks/useTradingAccounts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface TradeRow {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  volume: number | null;
  open_price: number | null;
  close_price: number | null;
  close_time: string;
  profit: number;
  kind: string;
  close_reason: string;
}

const REASONS: Record<string, string> = {
  stop: "Stop or trailing stop",
  target: "Take profit",
  stop_out: "Stop out",
  bot: "Closed by bot",
  manual: "Closed manually",
  other: "Other",
};
const KINDS: Record<string, string> = {
  entry: "Entry",
  reversal: "Opposite order",
  test: "Test order",
  other: "Other",
};

const Stat = ({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) => (
  <Card>
    <CardHeader className="pb-2">
      <CardDescription>{label}</CardDescription>
      <CardTitle className={cn("text-2xl", tone === "good" && "text-green-600", tone === "bad" && "text-red-600")}>
        {value}
      </CardTitle>
    </CardHeader>
  </Card>
);

const TradeHistory = () => {
  const { list, loading: accountsLoading } = useTradingAccounts();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [rows, setRows] = useState<TradeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!accountId && list.length > 0) setAccountId(list[0].id);
  }, [list, accountId]);

  const load = useCallback(async () => {
    if (!accountId) return;
    const { data, error } = await (supabase as any)
      .from("bot_trades")
      .select("id, symbol, side, volume, open_price, close_price, close_time, profit, kind, close_reason")
      .eq("account_id", accountId)
      .order("close_time", { ascending: false })
      .limit(500);
    if (error) {
      setFailed(true);
    } else {
      setFailed(false);
      setRows(
        ((data ?? []) as any[]).map((r) => ({
          ...r,
          profit: Number(r.profit),
          volume: r.volume === null ? null : Number(r.volume),
          open_price: r.open_price === null ? null : Number(r.open_price),
          close_price: r.close_price === null ? null : Number(r.close_price),
        })),
      );
    }
    setLoading(false);
  }, [accountId]);

  useEffect(() => {
    setLoading(true);
    setRows([]);
    load();
    const timer = setInterval(load, 15_000);
    return () => clearInterval(timer);
  }, [load]);

  const account = list.find((a) => a.id === accountId);
  const currency = account?.currency ?? "";

  const stats = useMemo(() => {
    const wins = rows.filter((r) => r.profit > 0);
    const losses = rows.filter((r) => r.profit < 0);
    const total = rows.reduce((s, r) => s + r.profit, 0);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const today = rows.filter((r) => new Date(r.close_time) >= startOfToday).reduce((s, r) => s + r.profit, 0);
    return {
      total,
      today,
      count: rows.length,
      winRate: rows.length ? (wins.length / rows.length) * 100 : 0,
      avgWin: wins.length ? wins.reduce((s, r) => s + r.profit, 0) / wins.length : 0,
      avgLoss: losses.length ? losses.reduce((s, r) => s + r.profit, 0) / losses.length : 0,
    };
  }, [rows]);

  const money = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)} ${currency}`.trim();
  const tone = (n: number) => (n > 0 ? "good" : n < 0 ? "bad" : undefined);

  if (accountsLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Trade history</h1>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add a trading account first</CardTitle>
            <CardDescription>Results are shown per account.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/dashboard/accounts">Go to Connected accounts</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Trade history</h1>
          <p className="text-muted-foreground">Closed trades from the last 500, updated every 15 seconds.</p>
        </div>
        <Select value={accountId ?? undefined} onValueChange={setAccountId}>
          <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            {list.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {(a.label || a.broker_name) + " · " + a.account_login + " (" + a.account_type + ")"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {failed && (
        <p className="text-sm text-destructive">
          Couldn't load trades. Check that the database migration for bot_trades has been run.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Net result" value={money(stats.total)} tone={tone(stats.total)} />
        <Stat label="Today" value={money(stats.today)} tone={tone(stats.today)} />
        <Stat label="Trades" value={String(stats.count)} />
        <Stat label="Win rate" value={`${stats.winRate.toFixed(0)}%`} />
        <Stat label="Avg win / avg loss" value={`${stats.avgWin.toFixed(2)} / ${stats.avgLoss.toFixed(2)}`} />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
            </div>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No closed trades yet. Trades appear here about 30 seconds after they close.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Closed</th>
                    <th className="px-4 py-3 font-medium">Symbol</th>
                    <th className="px-4 py-3 font-medium">Side</th>
                    <th className="px-4 py-3 font-medium">Lots</th>
                    <th className="px-4 py-3 font-medium">Open → close</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Ended by</th>
                    <th className="px-4 py-3 text-right font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-4 py-3">{new Date(r.close_time).toLocaleString()}</td>
                      <td className="px-4 py-3">{r.symbol}</td>
                      <td className="px-4 py-3">
                        <Badge variant={r.side === "buy" ? "default" : "secondary"}>{r.side}</Badge>
                      </td>
                      <td className="px-4 py-3">{r.volume?.toFixed(2) ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {r.open_price ?? "—"} → {r.close_price ?? "—"}
                      </td>
                      <td className="px-4 py-3">{KINDS[r.kind] ?? r.kind}</td>
                      <td className="px-4 py-3">{REASONS[r.close_reason] ?? r.close_reason}</td>
                      <td className={cn("whitespace-nowrap px-4 py-3 text-right font-medium", r.profit > 0 && "text-green-600", r.profit < 0 && "text-red-600")}>
                        {money(r.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default TradeHistory;
