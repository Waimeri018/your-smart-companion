//+------------------------------------------------------------------+
//| TradingBotBridge.mq5  v1.10                                      |
//| Connects this MT5 terminal to your trading bot dashboard.        |
//+------------------------------------------------------------------+
#property copyright "Trading Bot Bridge"
#property version   "1.10"

#include <Trade/Trade.mqh>

input string BridgeUrl      = "https://YOUR-PROJECT.supabase.co/functions/v1/bridge";
input string BridgeId       = "";     // from the dashboard
input string BridgeToken    = "";     // from the dashboard
input double MaxLot         = 0.10;   // the EA will never trade more than this
input string SymbolSuffix   = "";     // e.g. "m" or "." if your broker adds one to symbols
input int    PollSeconds    = 2;
input int    SlippagePoints = 20;
input long   MagicNumber    = 20261213;

struct BotConfig
{
   bool   loaded;
   string mode;
   string symbol;
   double lot;
   double entryMovePips;
   int    windowSec;
   double maxSpreadPips;
   int    cooldownSec;
   int    maxOpen;
   double slPips;
   double trailStartPips;
   double trailDistPips;
   double trailStepPips;
   bool   oppEnabled;
   double oppPips;
   double dailyLossLimit;
};

CTrade    trade;
BotConfig cfg;
bool      bridgeOk = false;
datetime  lastBeat = 0;
string    lastStatus = "Starting...";
string    lastCfgSignature = "";

//--- helpers ---------------------------------------------------------
string JsonEsc(string s)
{
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   return s;
}

string Auth()
{
   return "\"account_id\":\"" + JsonEsc(BridgeId) + "\",\"token\":\"" + JsonEsc(BridgeToken) + "\"";
}

string CfgSummary()
{
   if(!cfg.loaded)
      return "\nNo bot settings yet. Save them on the dashboard under Bot controls.";
   return "\nMode: " + cfg.mode + " | " + cfg.symbol + " | lot " + DoubleToString(cfg.lot, 2) +
          "\nEntry: " + DoubleToString(cfg.entryMovePips, 1) + " pips in " + IntegerToString(cfg.windowSec) + "s" +
          " | SL " + DoubleToString(cfg.slPips, 1) +
          " | Trail " + DoubleToString(cfg.trailDistPips, 1) +
          " | Opposite stop " + (cfg.oppEnabled ? DoubleToString(cfg.oppPips, 1) : "off");
}

void ShowStatus(string text)
{
   lastStatus = text;
   Comment("Trading Bot Bridge\n", text, CfgSummary());
}

string Post(const string body)
{
   char data[], result[];
   string resHeaders;
   int len = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, len - 1);   // drop the trailing null character

   ResetLastError();
   int code = WebRequest("POST", BridgeUrl, "Content-Type: application/json\r\n", 5000, data, result, resHeaders);
   if(code == -1)
   {
      Print("WebRequest failed (error ", GetLastError(), "). Add the bridge address under ",
            "Tools > Options > Expert Advisors > Allow WebRequest for listed URL.");
      ShowStatus("Cannot reach the dashboard. Check the WebRequest URL list.");
      return "";
   }
   if(code != 200)
      Print("Bridge returned HTTP ", code);
   return CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
}

//--- send a line to the dashboard's Activity log ---------------------
void BotLog(string message, string level)
{
   Post("{" + Auth() + ",\"action\":\"log\",\"level\":\"" + level + "\",\"message\":\"" + JsonEsc(message) + "\"}");
}

//--- download the strategy settings ----------------------------------
void FetchConfig()
{
   string res = Post("{" + Auth() + ",\"action\":\"config\"}");
   StringTrimRight(res);
   if(res == "") return;

   if(res == "NONE")
   {
      if(cfg.loaded) BotLog("No settings saved for this account. The bot is paused.", "warning");
      cfg.loaded = false;
      lastCfgSignature = "";
      ShowStatus(lastStatus);
      return;
   }

   string p[];
   if(StringFind(res, "CFG|") != 0 || StringSplit(res, '|', p) != 16)
   {
      Print("Unexpected settings reply: ", res);
      return;
   }

   if(res == lastCfgSignature) return;   // nothing changed

   cfg.mode           = p[2];
   cfg.symbol         = p[1];
   cfg.lot            = StringToDouble(p[3]);
   cfg.entryMovePips  = StringToDouble(p[4]);
   cfg.windowSec      = (int)StringToInteger(p[5]);
   cfg.maxSpreadPips  = StringToDouble(p[6]);
   cfg.cooldownSec    = (int)StringToInteger(p[7]);
   cfg.maxOpen        = (int)StringToInteger(p[8]);
   cfg.slPips         = StringToDouble(p[9]);
   cfg.trailStartPips = StringToDouble(p[10]);
   cfg.trailDistPips  = StringToDouble(p[11]);
   cfg.trailStepPips  = StringToDouble(p[12]);
   cfg.oppEnabled     = (StringToInteger(p[13]) == 1);
   cfg.oppPips        = StringToDouble(p[14]);
   cfg.dailyLossLimit = StringToDouble(p[15]);
   cfg.loaded         = true;
   lastCfgSignature   = res;

   string note = "";
   if(cfg.lot > MaxLot)
   {
      cfg.lot = MaxLot;
      note += " Lot size was lowered to this EA's MaxLot.";
   }
   if(!SymbolSelect(cfg.symbol + SymbolSuffix, true))
      note += " Warning: " + cfg.symbol + SymbolSuffix + " was not found at your broker. Check the symbol or SymbolSuffix.";

   BotLog("Settings loaded: mode " + cfg.mode + ", " + cfg.symbol +
          ", lot " + DoubleToString(cfg.lot, 2) +
          ", entry " + DoubleToString(cfg.entryMovePips, 1) + " pips in " + IntegerToString(cfg.windowSec) + "s" +
          ", stop loss " + DoubleToString(cfg.slPips, 1) +
          ", trailing " + DoubleToString(cfg.trailDistPips, 1) + "." + note,
          note == "" ? "info" : "warning");
   ShowStatus(lastStatus);
}

//--- heartbeat: tells the dashboard who we are and checks live/demo ---
void Heartbeat()
{
   lastBeat = TimeLocal();
   string mode = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL) ? "real" : "demo";

   string body = "{" + Auth() +
      ",\"action\":\"heartbeat\"" +
      ",\"login\":\"" + (string)AccountInfoInteger(ACCOUNT_LOGIN) + "\"" +
      ",\"server\":\"" + JsonEsc(AccountInfoString(ACCOUNT_SERVER)) + "\"" +
      ",\"trade_mode\":\"" + mode + "\"" +
      ",\"balance\":" + DoubleToString(AccountInfoDouble(ACCOUNT_BALANCE), 2) +
      ",\"equity\":" + DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY), 2) +
      ",\"currency\":\"" + JsonEsc(AccountInfoString(ACCOUNT_CURRENCY)) + "\"}";

   string res = Post(body);
   if(res == "")
   {
      bridgeOk = false;
      cfg.loaded = false;
      lastCfgSignature = "";
      return;
   }

   StringTrimRight(res);
   if(res == "OK")
   {
      bridgeOk = true;
      ShowStatus("Connected (" + mode + " account " + (string)AccountInfoInteger(ACCOUNT_LOGIN) + ")");
      FetchConfig();
   }
   else
   {
      bridgeOk = false;
      cfg.loaded = false;
      lastCfgSignature = "";
      Print("Bridge says: ", res);
      ShowStatus("Blocked: " + res);
   }
}

//--- report an order result back to the dashboard --------------------
void Report(string id, string status, string ticket, string message)
{
   Post("{" + Auth() + ",\"action\":\"report\",\"command_id\":\"" + id + "\",\"status\":\"" + status +
        "\",\"ticket\":\"" + ticket + "\",\"message\":\"" + JsonEsc(message) + "\"}");
}

//--- place one order -------------------------------------------------
void Execute(string id, string symbol, string side, double volume, double slPips, double tpPips)
{
   string sym = symbol + SymbolSuffix;

   if(!SymbolSelect(sym, true)) { Report(id, "rejected", "", "Symbol not found: " + sym); return; }
   if(volume <= 0 || volume > MaxLot)
   { Report(id, "rejected", "", "Volume " + DoubleToString(volume, 2) + " is above this EA's MaxLot"); return; }

   double step   = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   double minLot = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   if(step > 0) volume = MathFloor(volume / step + 1e-8) * step;
   volume = NormalizeDouble(volume, 2);
   if(volume < minLot)
   { Report(id, "rejected", "", "Volume is below the broker's minimum of " + DoubleToString(minLot, 2)); return; }

   MqlTick tick;
   if(!SymbolInfoTick(sym, tick)) { Report(id, "rejected", "", "No price available for " + sym); return; }

   int    digits = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   double point  = SymbolInfoDouble(sym, SYMBOL_POINT);
   double pip    = (digits == 3 || digits == 5) ? point * 10 : point;

   bool   isBuy = (side == "buy");
   double price = isBuy ? tick.ask : tick.bid;
   double sl = 0, tp = 0;
   if(slPips > 0) sl = NormalizeDouble(isBuy ? price - slPips * pip : price + slPips * pip, digits);
   if(tpPips > 0) tp = NormalizeDouble(isBuy ? price + tpPips * pip : price - tpPips * pip, digits);

   trade.SetExpertMagicNumber((ulong)MagicNumber);
   trade.SetDeviationInPoints(SlippagePoints);
   trade.SetTypeFillingBySymbol(sym);

   bool ok = isBuy ? trade.Buy(volume, sym, 0.0, sl, tp, "TradingBot")
                   : trade.Sell(volume, sym, 0.0, sl, tp, "TradingBot");

   uint rc = trade.ResultRetcode();
   if(ok && (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_PLACED))
      Report(id, "filled", (string)trade.ResultOrder(), "Filled at " + DoubleToString(trade.ResultPrice(), digits));
   else
      Report(id, "rejected", "", "MT5: " + trade.ResultRetcodeDescription() + " (" + (string)rc + ")");
}

//--- ask the dashboard for new orders --------------------------------
void Poll()
{
   string res = Post("{" + Auth() + ",\"action\":\"poll\"}");
   if(StringFind(res, "CMD|") < 0) return;

   string lines[];
   int n = StringSplit(res, '\n', lines);
   for(int i = 0; i < n; i++)
   {
      StringTrimRight(lines[i]);
      string p[];
      if(StringSplit(lines[i], '|', p) != 7 || p[0] != "CMD") continue;
      Execute(p[1], p[2], p[3], StringToDouble(p[4]), StringToDouble(p[5]), StringToDouble(p[6]));
   }
}

//--- MT5 events ------------------------------------------------------
int OnInit()
{
   if(StringLen(BridgeId) == 0 || StringLen(BridgeToken) == 0)
   {
      Print("Enter BridgeId and BridgeToken in the EA inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }
   if(!MQLInfoInteger(MQL_TRADE_ALLOWED))
      Print("Warning: algorithmic trading is off for this EA. Turn it on in the EA's Common tab and the toolbar.");

   cfg.loaded = false;
   cfg.mode = "off";
   lastCfgSignature = "";

   EventSetTimer(MathMax(1, PollSeconds));
   Heartbeat();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
}

void OnTimer()
{
   if(TimeLocal() - lastBeat >= 10) Heartbeat();
   if(bridgeOk) Poll();
}
