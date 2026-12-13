import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface TradingAccount {
  id: string;
  label: string | null;
  broker: string;
  broker_name: string;
  account_login: string;
  server: string;
  account_type: "live" | "demo";
  trading_enabled: boolean;
  status: "pending" | "connected" | "mismatch";
  status_message: string | null;
  last_seen_at: string | null;
  balance: number | null;
  equity: number | null;
  currency: string | null;
}

export interface NewAccountInput {
  broker: string;
  broker_name: string;
  account_login: string;
  server: string;
  account_type: "live" | "demo";
  label: string;
}

const COLUMNS =
  "id, label, broker, broker_name, account_login, server, account_type, trading_enabled, status, status_message, last_seen_at, balance, equity, currency";

// Cast keeps TypeScript quiet until your Supabase types are regenerated.
const accounts = () => (supabase as any).from("trading_accounts");
const commands = () => (supabase as any).from("bridge_commands");

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const newToken = () => toHex(crypto.getRandomValues(new Uint8Array(24)));
const sha256 = async (text: string) =>
  toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

export const useTradingAccounts = () => {
  const { user } = useAuth();
  const [list, setList] = useState<TradingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await accounts().select(COLUMNS).order("created_at", { ascending: true });
    if (error) {
      console.error(error.message);
      if (!loadedOnce.current) toast.error("Couldn't load your accounts.");
    } else {
      setList((data ?? []) as TradingAccount[]);
    }
    loadedOnce.current = true;
    setLoading(false);
  }, [user]);

  // Refresh every 10 seconds so the connection status stays current.
  useEffect(() => {
    load();
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [load]);

  const addAccount = async (input: NewAccountInput) => {
    const token = newToken();
    const { data, error } = await accounts()
      .insert({
        broker: input.broker,
        broker_name: input.broker_name,
        account_login: input.account_login.trim(),
        server: input.server.trim(),
        account_type: input.account_type,
        label: input.label.trim() || null,
        bridge_token_hash: await sha256(token),
      })
      .select("id")
      .single();
    if (error) {
      toast.error(error.code === "23505" ? "This account is already added." : error.message);
      return null;
    }
    await load();
    return { id: data.id as string, token };
  };

  const regenerateToken = async (id: string) => {
    const token = newToken();
    const { error } = await accounts().update({ bridge_token_hash: await sha256(token) }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return null;
    }
    return token;
  };

  const setTradingEnabled = async (id: string, enabled: boolean) => {
    const { error } = await accounts().update({ trading_enabled: enabled }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(enabled ? "Trading switched on." : "Trading switched off.");
    load();
  };

  const removeAccount = async (id: string) => {
    const { error } = await accounts().delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Account removed.");
    load();
  };

  const sendTestOrder = async (id: string) => {
    const { error } = await commands().insert({
      account_id: id,
      symbol: "EURUSD",
      side: "buy",
      volume: 0.01,
      sl_pips: 20,
      tp_pips: 20,
    });
    if (error) return toast.error(error.message);
    toast.success("Test order queued. Watch the Activity log for the result.");
  };

  return { list, loading, addAccount, regenerateToken, setTradingEnabled, removeAccount, sendTestOrder };
};
