import { Loader2, Trash2 } from "lucide-react";
import { useActivityLog, type ActivityEntry } from "@/hooks/useActivityLog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

const levelStyle: Record<ActivityEntry["level"], string> = {
  info: "bg-muted-foreground",
  success: "bg-green-500",
  warning: "bg-yellow-500",
  error: "bg-red-500",
};

const ActivityLog = () => {
  const { entries, loading, clearing, clear } = useActivityLog();

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Activity log</CardTitle>
          <CardDescription>What the bot and your account have done recently.</CardDescription>
        </div>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={clearing || entries.length === 0}>
              {clearing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Clear log
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear the activity log?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes all {entries.length} entries. It doesn't affect your trades or bot settings.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep log</AlertDialogCancel>
              <AlertDialogAction onClick={clear}>Clear log</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
          </div>
        ) : entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing here yet. New activity will show up as it happens.
          </p>
        ) : (
          <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {entries.map((e) => (
              <li key={e.id} className="flex items-start gap-3 text-sm">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", levelStyle[e.level])} />
                <div className="min-w-0 flex-1">
                  <p className="break-words">{e.message}</p>
                  <p className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};

export default ActivityLog;
