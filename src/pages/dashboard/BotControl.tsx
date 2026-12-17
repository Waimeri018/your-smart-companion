import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useTradingAccounts } from "@/hooks/useTradingAccounts";
import {
  ALL_FIELDS, ENTRY_FIELDS, OPPOSITE_FIELD, PIP_FIELD, PRESETS, SAFETY_FIELDS, STOP_FIELDS,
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

type UnitChoice = "auto" | "gold" | "bitcoin" | "custom";

const choiceFor = (unit: number): UnitChoice =>
  unit === 0 ? "auto" : ((PRESETS.find((p) => p.unit === unit)?.id ?? "custom") as UnitChoice);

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
  const [unitChoice, setUnitChoice] = useState<UnitChoice>("auto");

  useEffect(() => {
    if (!accountId && list.length > 0) setAccountId(list[0].id);
  }, [list, accountId]);

  useEffect(() => {
    setValues(Object.fromEntries(ALL_FIELDS.map((f) => [f.key, String(settings[f.key])])));
    setMode(settings.mode);
    setSymbol(settings.symbol);
    setOpposite(settings.opposite_stop_enabled);
    setUnitChoice(choiceFor(settings.pip_size));
  }, [settings]);

  const account = list.find((a) => a.id === accountId);
  const setValue = (key: string) => (v: string) => setValues((prev) => ({ ...prev, [key]: v }));

  const unitNum = Number(values.pip_size);
  const looksNonForex = /^(XAU|XAG|BTC|ETH|LTC|XRP|US30|NAS|SPX|DE40|GER)/i.test(symbol.trim());
  const unitMissing = looksNonForex && !(unitNum > 0);

  const handleUnitChoice = (v: UnitChoice) => {
    setUnitChoice(v);
    if (v === "custom") {
      if (!(Number(values.pip_size) > 0)) setValue("pip_size")("1");
      return;
    }
    const preset = PRESETS.find((p) => p.id === v);
    if (preset) setValue("pip_size")(String(preset.unit));
  };

  const applySuggested = () => {
    const preset = PRESETS.find((p) => p.id === unitChoice);
    if (!preset || !preset.values) return;
    if (preset.symbol) setSymbol(preset.symbol);
    setValues((prev) => ({
      ...prev,
      pip_size: String(preset.unit),
      ...Object.fromEntries(Object.entries(preset.values!).map(([k, v]) => [k, String(v)])),
    }));
    toast.success("Starting values filled in. Review them, then save.");
  };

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

  const toPrice = (pips: string | undefined) => {
    const n = Number(pips);
    return Number.isFinite(n) ? (n * unitNum).toFixed(2) : "—";
  };
  const priceRows: [string, string | undefined][] = [
    ["Entry move", values.entry_move_pips],
    ["Maximum spread", values.max_spread_pips],
    ["Starting stop loss", values.sl_pips],
    ["Start trailing after", values.trail_start_pips],
    ["Trailing distance", values.trail_distance_pips],
    ["Trailing step", values.trail_step_pips],
    ["Opposite stop distance", values.opposite_stop_pips],
  ];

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
        <p className="text-muted-foreground">Set the rules the bot follows.</p>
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
              <CardTitle className="text-base">Instrument and price unit</CardTitle>
              <CardDescription>
                A "pip" means different things on different instruments. Tell the bot what one pip is worth in price.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="symbol">Symbol</Label>
                  <Input id="symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
                  <p className="text-xs text-muted-foreground">For example EURUSD. Broker suffixes are set in the EA.</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Price unit</Label>
                  <Select value={unitChoice} onValueChange={(v) => handleUnitChoice(v as UnitChoice)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PRESETS.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                      ))}
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Automatic is right for forex pairs only.</p>
                </div>
              </div>

              {unitChoice === "custom" && (
                <FieldInput field={PIP_FIELD} value={values.pip_size ?? ""} onChange={setValue("pip_size")} />
              )}

              {unitMissing && (
                <p className="text-sm text-destructive">
                  This symbol looks like gold, crypto or an index, but the price unit is Automatic. Pick a unit, or the stop
                  distances will be far too small.
                </p>
              )}

              {(unitChoice === "gold" || unitChoice === "bitcoin") && (
                <div className="space-y-2 rounded-md border p-3">
                  <p className="text-sm">
                    Fill in starting values for this instrument. They are guesses to test on a demo account, not tuned
                    recommendations. Check your broker's real spread first.
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={applySuggested}>
                    Use suggested starting values
                  </Button>
                </div>
              )}

              {unitNum > 0 && (
                <div className="rounded-md bg-muted p-3 text-sm">
                  <p className="mb-2 font-medium">In price terms (1 pip = {unitNum})</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {priceRows.map(([label, pips]) => (
                      <div key={label} className="contents">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd>{toPrice(pips)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Entry</CardTitle>
              <CardDescription>When the bot opens a trade.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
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
                    A second stop order beyond the stop loss that catches the move if price breaks through.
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
