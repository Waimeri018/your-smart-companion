import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const BotControl = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-semibold">Bot controls</h1>
      <p className="text-muted-foreground">Start or stop the bot and adjust how it trades.</p>
    </div>

    <Card>
      <CardHeader>
        <CardTitle className="text-base">Controls not connected yet</CardTitle>
        <CardDescription>
          Entry sensitivity, trailing stop distance and the opposite stop distance will be set here once the bot
          logic is wired in.
        </CardDescription>
      </CardHeader>
    </Card>
  </div>
);

export default BotControl;
