import { useState, type FormEvent } from "react";
import { Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTradingAccounts, type NewAccountInput, type TradingAccount } from "@/hooks/useTradingAccounts";
import { BRIDGE_ORIGIN, BRIDGE_URL, BROKERS } from "@/lib/brokers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const emptyForm: NewAccountInput = {
  broker: "valetax_global",
  broker_name: "",
  account_login: "",
  server: "",
  account_type: "demo",
  label: "",
};

const connectionOf = (a: TradingAccount) => {
  if (a.status === "mismatch") return { text: "Blocked: account mismatch", variant: "destructive" as const };
  if (!a.last_seen_at) return { text: "Waiting for MT5", variant: "secondary" as const };
  const fresh = Date.now() - new Date(a.last_seen_at).getTime() < 45_000;
  return fresh && a.status === "connected"
    ? { text: "Connected", variant: "default" as const }
    : { text: "Offline", variant: "outline" as const };
};

const CopyRow = ({ label, value }: { label: string; value: string }) => (
  <div className="space-y-1">
    <Label>{label}</Label>
    <div className="flex gap-2">
      <Input readOnly value={value} className="font-mono text-xs" />
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Copy ${label}`}
        onClick={() => {
          navigator.clipboard.writeText(value);
          toast.success("Copied.");
        }}
      >
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  </div>
);

const SetupDialog = ({ details, onClose }: { details: { id: string; token: string } | null; onClose: () => void }) => (
  <Dialog open={!!details} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Connect MT5 to this account</DialogTitle>
        <DialogDescription>
          The token is shown only now. If you lose it, use Get new token on the account.
        </DialogDescription>
      </DialogHeader>
      {details && (
        <div className="space-y-4">
          <CopyRow label="Bridge ID" value={details.id} />
          <CopyRow label="Token" value={details.token} />
          <CopyRow label="Bridge URL" value={BRIDGE_URL} />
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Save the EA file <code>TradingBotBridge.mq5</code> into MT5: File → Open Data Folder → MQL5 → Experts. Open it in MetaEditor and press F7 to compile.</li>
            <li>In MT5, go to Tools → Options → Expert Advisors. Tick Allow algorithmic trading and Allow WebRequest for listed URL, then add <code className="break-all">{BRIDGE_ORIGIN}</code>.</li>
            <li>Drag TradingBotBridge onto any chart. In Inputs, paste the Bridge ID, Token and Bridge URL.</li>
            <li>Within about 10 seconds this account should show Connected.</li>
          </ol>
        </div>
      )}
    </DialogContent>
  </Dialog>
);

const AddAccountDialog = ({
  open, onOpenChange, onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: NewAccountInput) => Promise<boolean>;
}) => {
  const [form, setForm] = useState<NewAccountInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<NewAccountInput>) => setForm((f) => ({ ...f, ...patch }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const brokerName =
      form.broker === "other" ? form.broker_name.trim() : BROKERS.find((b) => b.value === form.broker)!.name;
    if (!brokerName) return toast.error("Enter the broker's name.");
    if (!/^\d{4,12}$/.test(form.account_login.trim()))
      return toast.error("Account ID is the number you log in to MT5 with. Use digits only.");
    if (!form.server.trim()) return toast.error("Enter the server name exactly as MT5 shows it.");

    setSaving(true);
    const ok = await onSubmit({ ...form, broker_name: brokerName });
    setSaving(false);
    if (ok) setForm(emptyForm);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a trading account</DialogTitle>
          <DialogDescription>Your MT5 password is never asked for or stored.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Broker</Label>
            <Select value={form.broker} onValueChange={(v) => set({ broker: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {BROKERS.map((b) => (
                  <SelectItem key={b.value} value={b.value}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {form.broker === "other" && (
            <div className="space-y-2">
              <Label htmlFor="broker-name">Broker name</Label>
              <Input id="broker-name" value={form.broker_name} onChange={(e) => set({ broker_name: e.target.value })} />
            </div>
          )}

          <div className="space-y-2">
            <Label>Account type</Label>
            <Select value={form.account_type} onValueChange={(v) => set({ account_type: v as "live" | "demo" })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="demo">Demo (practice money)</SelectItem>
                <SelectItem value="live">Live (real money)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              MT5 confirms this when it connects. If it doesn't match, trading stays blocked.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="account-login">MT5 account ID</Label>
            <Input id="account-login" inputMode="numeric" value={form.account_login}
              onChange={(e) => set({ account_login: e.target.value })} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="account-server">Server</Label>
            <Input id="account-server" value={form.server} onChange={(e) => set({ server: e.target.value })} />
            <p className="text-xs text-muted-foreground">
              Copy it from MT5: File → Login to Trade Account → Server.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="account-label">Nickname (optional)</Label>
            <Input id="account-label" value={form.label} onChange={(e) => set({ label: e.target.value })} />
          </div>

          <Button type="submit" className="w-full" disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Add account
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

const AccountCard = ({
  account, onToggle, onRemove, onNewToken, onTest,
}: {
  account: TradingAccount;
  onToggle: (enabled: boolean) => void;
  onRemove: () => void;
  onNewToken: () => void;
  onTest: () => void;
}) => {
  const [confirmLive, setConfirmLive] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const conn = connectionOf(account);
  const isLive = account.account_type === "live";
  const verified = account.status === "connected";

  const handleSwitch = (checked: boolean) => {
    if (checked && isLive) setConfirmLive(true);
    else onToggle(checked);
  };

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">{account.label || account.broker_name}</CardTitle>
          <Badge variant={isLive ? "destructive" : "secondary"}>{isLive ? "Live" : "Demo"}</Badge>
          <Badge variant={conn.variant}>{conn.text}</Badge>
        </div>
        <CardDescription>
          {account.broker_name} · Account {account.account_login} · {account.server}
        </CardDescription>
        {account.status === "mismatch" && account.status_message && (
          <p className="text-sm text-destructive">{account.status_message}</p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {account.balance !== null && (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Balance</p>
              <p className="font-medium">{account.balance.toFixed(2)} {account.currency}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Equity</p>
              <p className="font-medium">{account.equity?.toFixed(2)} {account.currency}</p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <p className="text-sm font-medium">Allow the bot to trade</p>
            <p className="text-xs text-muted-foreground">
              {verified ? "Off by default. Switch on when you're ready." : "Available once MT5 connects and is verified."}
            </p>
          </div>
          <Switch
            checked={account.trading_enabled}
            disabled={!verified && !account.trading_enabled}
            onCheckedChange={handleSwitch}
            aria-label="Allow the bot to trade"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onNewToken}>Get new token</Button>
          {!isLive && (
            <Button variant="outline" size="sm" disabled={!verified || !account.trading_enabled} onClick={onTest}>
              Send test order
            </Button>
          )}
          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmRemove(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Remove
          </Button>
        </div>
      </CardContent>

      <AlertDialog open={confirmLive} onOpenChange={setConfirmLive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Let the bot trade real money?</AlertDialogTitle>
            <AlertDialogDescription>
              This is a live account. The bot will be able to open orders with real funds, and you can lose money.
              Make sure you've tested the same setup on a demo account first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it off</AlertDialogCancel>
            <AlertDialogAction onClick={() => onToggle(true)}>Allow live trading</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this account?</AlertDialogTitle>
            <AlertDialogDescription>
              The bridge stops working for it and its queued orders are deleted. Orders already placed in MT5 are not closed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep account</AlertDialogCancel>
            <AlertDialogAction onClick={onRemove}>Remove account</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

const ConnectedAccounts = () => {
  const { list, loading, addAccount, regenerateToken, setTradingEnabled, removeAccount, sendTestOrder } =
    useTradingAccounts();
  const [adding, setAdding] = useState(false);
  const [setup, setSetup] = useState<{ id: string; token: string } | null>(null);

  const handleCreate = async (input: NewAccountInput) => {
    const created = await addAccount(input);
    if (!created) return false;
    setAdding(false);
    setSetup(created);
    return true;
  };

  const handleNewToken = async (id: string) => {
    const token = await regenerateToken(id);
    if (token) {
      setSetup({ id, token });
      toast.info("The old token no longer works. Update the EA's inputs in MT5.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Connected accounts</h1>
          <p className="text-muted-foreground">MT5 accounts your bot can trade on.</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add account
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : list.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">No accounts connected</CardTitle>
            <CardDescription>Add your first account. Start with a demo account to test the bridge safely.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((a) => (
            <AccountCard
              key={a.id}
              account={a}
              onToggle={(enabled) => setTradingEnabled(a.id, enabled)}
              onRemove={() => removeAccount(a.id)}
              onNewToken={() => handleNewToken(a.id)}
              onTest={() => sendTestOrder(a.id)}
            />
          ))}
        </div>
      )}

      <AddAccountDialog open={adding} onOpenChange={setAdding} onSubmit={handleCreate} />
      <SetupDialog details={setup} onClose={() => setSetup(null)} />
    </div>
  );
};

export default ConnectedAccounts;
