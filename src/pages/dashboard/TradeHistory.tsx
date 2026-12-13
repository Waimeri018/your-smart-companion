import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const TradeHistory = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-semibold">Trade history</h1>
      <p className="text-muted-foreground">Every order the bot has opened and closed.</p>
    </div>

    <Card>
      <CardHeader>
        <CardTitle className="text-base">No trades yet</CardTitle>
        <CardDescription>Orders will appear here once the bot starts trading.</CardDescription>
      </CardHeader>
    </Card>
  </div>
);

export default TradeHistory;
