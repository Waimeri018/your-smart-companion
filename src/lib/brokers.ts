export const BROKERS = [
  { value: "valetax_global", name: "Valetax Global" },
  { value: "fxpesa", name: "FX Pesa" },
  { value: "other", name: "Other MT5 broker" },
] as const;

export const BRIDGE_URL = `${import.meta.env.VITE_SUPABASE_URL ?? ""}/functions/v1/bridge`;
export const BRIDGE_ORIGIN = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
