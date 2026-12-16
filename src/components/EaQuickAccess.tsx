import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Copy, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { BRIDGE_URL } from "@/lib/brokers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EA_FILE = `${import.meta.env.BASE_URL}downloads/TradingBotBridge.mq5`;

interface AccountRow {
  id: string;
  label: string | null;
  broker_name: string;
  account_login: string;
  account_type: "live" | "demo";
  status: "pending" | "connected" | "mismatch";
  last_seen_at: string | null;
}

const connectionText = (a: AccountRow) => {
  if (a.status === "mismatch") return { text: "Blocked", variant: "destructive" as const };
  if (!a.last_seen_at) return { text: "Waiting for MT5", variant: "secondary" as const };
  const fresh = Date.now() - new Date(a.last_seen_at).getTime() < 45_000;
  return fresh && a.status === "connected"
    ? { text: "Connected", variant: "default" as const }
    : { text: "Offline", variant: "outline" as const };
};

const CopyField = ({ label, value }: { label: string; value: string }) => (
  <div className="space-y-1">
    <Label className="text-xs">{label}</Label>
    <div className="flex gap-2">
      <Input readOnly value={value} className="font-mono text-xs" />
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast.success("Copied.");
          } catch {
            toast.error("Couldn't copy. Select the text and copy it by hand.");
          }
        }}
      >
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  </div>
);

const EaQuickAccess = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);

  // Load the account list each time the panel opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    (supabase as any)
      .from("trading_accounts")
      .select("id, label, broker_name, account_login, account_type, status, last_seen_at")
      .order("created_at", { ascending: true })
      .then(({ data, error }: any) => {
        if (cancelled) return;
        if (error) toast.error("Couldn't load your accounts.");
        else setAccounts((data ?? []) as AccountRow[]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-40 h-12 gap-2 rounded-full px-4 shadow-lg"
        aria-label="Open MT5 bridge"
      >
        <Bot className="h-5 w-5" />
        <span className="hidden sm:inline">MT5 bridge</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>MT5 bridge</DialogTitle>
            <DialogDescription>
              Download the bridge program, install it in MT5 on your computer, and connect it to an account.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <Button asChild className="w-full">
                <a href={EA_FILE} download="TradingBotBridge.mq5">
                  <Download className="mr-2 h-4 w-4" />
                  Download TradingBotBridge.mq5
                </a>
              </Button>
              <p className="text-xs text-muted-foreground">
                If the downloaded file opens as a web page instead of code, it hasn't been added to public/downloads yet.
              </p>
            </div>

            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              <li>
                On your computer, save the file in MT5's Experts folder: <strong>File → Open Data Folder → MQL5 → Experts</strong>.
              </li>
              <li>
                In MT5 press <strong>F4</strong> to open MetaEditor, open the file, and press <strong>F7</strong> to compile. It should say 0 errors.
              </li>
              <li>
                Back in MT5 press <strong>Ctrl+N</strong>, expand <strong>Expert Advisors</strong>, right-click it and choose Refresh. Drag{" "}
                <strong>TradingBotBridge</strong> (the compiled one) onto any chart.
              </li>
              <li>
                In the <strong>Common</strong> tab tick Allow Algo Trading. In <strong>Inputs</strong>, paste the Bridge ID, token and URL, then press OK.
              </li>
              <li>Check that the Algo Trading button in the MT5 toolbar is green.</li>
            </ol>

            <div className="space-y-3 border-t pt-4">
              <p className="text-sm font-medium">Your connection details</p>
              <CopyField label="Bridge URL" value={BRIDGE_URL} />

              {loading ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
                </div>
              ) : accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No accounts yet.{" "}
                  <Link to="/dashboard/accounts" className="underline" onClick={() => setOpen(false)}>
                    Add one
                  </Link>{" "}
                  to get your Bridge ID and token.
                </p>
              ) : (
                accounts.map((a) => {
                  const conn = connectionText(a);
                  return (
                    <div key={a.id} className="space-y-2 rounded-md border p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{a.label || a.broker_name}</span>
                        <span className="text-xs text-muted-foreground">{a.account_login}</span>
                        <Badge variant={a.account_type === "live" ? "destructive" : "secondary"}>
                          {a.account_type === "live" ? "Live" : "Demo"}
                        </Badge>
                        <Badge variant={conn.variant}>{conn.text}</Badge>
                      </div>
                      <CopyField label="Bridge ID" value={a.id} />
                    </div>
                  );
                })
              )}

              <p className="text-xs text-muted-foreground">
                The token is shown only once, when you add an account. If you've lost it, open{" "}
                <Link to="/dashboard/accounts" className="underline" onClick={() => setOpen(false)}>
                  Connected accounts
                </Link>{" "}
                and select Get new token.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EaQuickAccess;
