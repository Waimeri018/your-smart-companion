import ActivityLog from "@/components/ActivityLog";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";

const stats = [
  { label: "Bot status", value: "Stopped" },
  { label: "Open positions", value: "0" },
  { label: "Today's profit/loss", value: "—" },
];

const shortcuts = [
  { to: "/dashboard/accounts", title: "Connected accounts", text: "Link the broker account your bot trades on." },
  { to: "/dashboard/bot", title: "Bot controls", text: "Start or stop the bot and set stop distances." },
  { to: "/dashboard/trades", title: "Trade history", text: "Review every order the bot has placed." },
];

const Overview = () => {
  const { user } = useAuth();
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back, {name}</h1>
        <p className="text-muted-foreground">Here's where your bot stands right now.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="text-2xl">{s.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {shortcuts.map((s) => (
          <Link key={s.to} to={s.to} className="block">
            <Card className="h-full transition-colors hover:bg-muted">
              <CardHeader>
                <CardTitle className="text-base">{s.title}</CardTitle>
                <CardDescription>{s.text}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
          <ActivityLog />
    </div>
  );
};
</div>
  );
};

export default Overview;
import { logActivity } from "@/hooks/useActivityLog";
import { Button } from "@/components/ui/button";

<Button variant="outline" size="sm" onClick={() => logActivity("Test entry from the dashboard", "success")}>
  Add test entry
</Button>
