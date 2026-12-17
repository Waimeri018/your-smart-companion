import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTradingAccounts } from "@/hooks/useTradingAccounts";
import {
  ALL_FIELDS, ENTRY_FIELDS, OPPOSITE_FIELD, SAFETY_FIELDS, STOP_FIELDS,
  useBotSettings, type BotMode, type BotSettings, type FieldDef,
} from "@/hooks/useBotSettings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MODES: { value: BotMode; label: string; text: string }[] = [
  { value: "off", label: "Off", text: "No new trades. Trades already open keep their stops and trailing." },
  { value: "signals_only", label: "Signals only", text: "The bot logs what it would do and opens no new trades. Trades already open keep their stops and trailing." },
  { value: "trade", label: "Trade", text: "The bot opens trades on this account when it sees a signal." },
  { value: "close_all", label: "Close all and stop", text: "Closes every trade the bot opened, cancels its pending orders, then stops. Takes up to 10 seconds to reach MT5." },
];

const FieldInput = ({ field, value, onChange }: { field: FieldDef; value: string; onChange: (v: string) => void }) => (
  <div className="space-y-1.5">
    <Label htmlFor={field.key}>{field.label}</Label>
    <Input id={field.key} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    <p className="text-xs text-muted-foreground">{field.help}</p>
  </div>
);

const BotControl = () => {
  const { list, loading: accountsLoading } = useTradingAccounts();
  const [accountId, setAccountId] = useState<string | null>(null);
  const { settings, loading, saving, save } = useBotSettings(accountId);

  const [values, setValues] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<BotMode>("off");
  const [symbol, setSymbol] = useState("EURUSD");
  const [opposite, setOpposite] = useState(false);

  useEffect(() => {
    if (!accountId && list.length > 0) setAccountId(list[0].id);
  }, [list, accountId]);

  useEffect(() => {
    setValues(Object.fromEntries(ALL_FIELDS.map((f) => [f.key, String(settings[f.key])])));
    setMode(settings.mode);
    setSymbol(settings.symbol);
    setOpposite(settings.opposite_stop_enabled);
  }, [settings]);

  const account = list.find((a) => a.id === accountId);
  const setValue = (key: string) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9._#-]{1,20}$/.test(cleanSymbol)) return toast.error("Enter a valid symbol, for example EURUSD.");

    const next: any = { mode, symbol: cleanSymbol, opposite_stop_enabled: opposite };
    for (const f of ALL_FIELDS) {
      const raw = values[f.key] ?? "";
      const n = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(n) || n < f.min || n > f.max || (f.integer && !Number.isInteger(n))) {
        return toast.error(`${f.label}: enter ${f.integer ? "a whole number" : "a number"} from ${f.min} to ${f.max}.`);
      }
      next[f.key] = n;
    }
    await save(next as BotSettings);
  };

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
        <h1 className="text-2xl font-semibold">Bot controls</h1>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add a trading account first</CardTitle>
            <CardDescription>The bot's settings belong to an account.</CardDescription>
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
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Bot controls</h1>
        <p className="text-muted-foreground">Set the rules the bot follows. Pips are measured on forex pairs.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account and mode</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Account</Label>
            <Select value={accountId ?? undefined} onValueChange={setAccountId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {list.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {(a.label || a.broker_name) + " · " + a.account_login + " (" + a.account_type + ")"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {account && (
              <div className="flex gap-2">
                <Badge variant={account.account_type === "live" ? "destructive" : "secondary"}>
                  {account.account_type === "live" ? "Live" : "Demo"}
                </Badge>
                <Badge variant={account.status === "connected" ? "default" : "outline"}>
                  {account.status === "connected" ? "Verified" : "Not verified"}
                </Badge>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Mode</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as BotMode)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{MODES.find((m) => m.value === mode)?.text}</p>
            {mode === "trade" && account && !account.trading_enabled && (
              <p className="text-sm text-muted-foreground">
                "Allow the bot to trade" is off on Connected accounts, so the bot will run as Signals only until you switch it on.
              </p>
            )}
            {mode === "trade" && account?.account_type === "live" && (
              <p className="text-sm text-destructive">
                This is a live account. Use Signals only and a demo account until you trust the results.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Entry</CardTitle>
              <CardDescription>When the bot opens a trade.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="symbol">Symbol</Label>
                <Input id="symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
                <p className="text-xs text-muted-foreground">For example EURUSD. Broker suffixes are set in the EA.</p>
              </div>
              {ENTRY_FIELDS.map((f) => (
                <FieldInput key={f.key} field={f} value={values[f.key] ?? ""} onChange={setValue(f.key)} />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Stops</CardTitle>
              <CardDescription>How the bot protects each trade and locks in profit.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {STOP_FIELDS.map((f) => (
                  <FieldInput key={f.key} field={f} value={values[f.key] ?? ""} onChange={setValue(f.key)} />
                ))}
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <p className="text-sm font-medium">Opposite stop order</p>
                  <p className="text-xs text-muted-foreground">
                    A second stop order on the other side that moves with the active order.
                  </p>
                </div>
                <Switch checked={opposite} onCheckedChange={setOpposite} aria-label="Opposite stop order" />
              </div>
              {opposite && (
                <FieldInput field={OPPOSITE_FIELD} value={values[OPPOSITE_FIELD.key] ?? ""} onChange={setValue(OPPOSITE_FIELD.key)} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Safety</CardTitle>
            </CardHeader>
            <CardContent>
              {SAFETY_FIELDS.map((f) => (
                <FieldInput key={f.key} field={f} value={values[f.key] ?? ""} onChange={setValue(f.key)} />
              ))}
            </CardContent>
          </Card>

          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save settings
          </Button>
        </>
      )}
    </form>
  );
};

export default BotControl;
