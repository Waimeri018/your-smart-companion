import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const ConnectedAccounts = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-semibold">Connected accounts</h1>
      <p className="text-muted-foreground">Broker or exchange accounts your bot can trade on.</p>
    </div>

    <Card>
      <CardHeader>
        <CardTitle className="text-base">No accounts connected</CardTitle>
        <CardDescription>
          Connecting a broker is the next step. Your API keys will be stored on the server, never in the browser.
        </CardDescription>
      </CardHeader>
      <CardContent />
    </Card>
  </div>
);

export default ConnectedAccounts;
