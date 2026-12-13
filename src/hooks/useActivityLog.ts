import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface ActivityEntry {
  id: string;
  level: "info" | "success" | "warning" | "error";
  message: string;
  created_at: string;
}

// Cast keeps TypeScript quiet until your Supabase types are regenerated.
const table = () => (supabase as any).from("activity_log");

/** Call this from anywhere to add an entry, e.g. logActivity("Order placed", "success") */
export const logActivity = async (message: string, level: ActivityEntry["level"] = "info") => {
  const { error } = await table().insert({ message, level });
  if (error) console.error("Could not write to activity log:", error.message);
};

export const useActivityLog = (limit = 100) => {
  const { user } = useAuth();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await table()
      .select("id, level, message, created_at")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) toast.error("Couldn't load the activity log.");
    else setEntries((data ?? []) as ActivityEntry[]);
    setLoading(false);
  }, [user, limit]);

  useEffect(() => {
    load();
  }, [load]);

  // New entries appear without refreshing the page
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`activity-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "activity_log", filter: `user_id=eq.${user.id}` },
        (payload) => setEntries((prev) => [payload.new as ActivityEntry, ...prev].slice(0, limit))
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, limit]);

  const clear = async () => {
    if (!user) return;
    setClearing(true);
    const { error } = await table().delete().eq("user_id", user.id);
    setClearing(false);
    if (error) {
      toast.error("Couldn't clear the activity log. Try again.");
      return;
    }
    setEntries([]);
    toast.success("Activity log cleared.");
  };

  return { entries, loading, clearing, clear, reload: load };
};
