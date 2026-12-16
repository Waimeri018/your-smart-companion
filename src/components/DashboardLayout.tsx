import EaQuickAccess from "@/components/EaQuickAccess";
import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Bot, History, LayoutDashboard, Link2, LogOut, Menu, Settings } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/dashboard/accounts", label: "Connected accounts", icon: Link2, end: false },
  { to: "/dashboard/bot", label: "Bot controls", icon: Bot, end: false },
  { to: "/dashboard/trades", label: "Trade history", icon: History, end: false },
  { to: "/dashboard/settings", label: "Settings", icon: Settings, end: false },
];

const NavLinks = ({ onNavigate }: { onNavigate?: () => void }) => (
  <nav className="flex flex-col gap-1">
    {navItems.map(({ to, label, icon: Icon, end }) => (
      <NavLink
        key={to}
        to={to}
        end={end}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )
        }
      >
        <Icon className="h-4 w-4" />
        {label}
      </NavLink>
    ))}
  </nav>
);

const DashboardLayout = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth", { replace: true });
  };

  const AccountFooter = () => (
    <div className="mt-auto space-y-2 border-t pt-4">
      <p className="truncate px-3 text-xs text-muted-foreground">{user?.email}</p>
      <Button variant="ghost" className="w-full justify-start gap-3" onClick={handleSignOut}>
        <LogOut className="h-4 w-4" />
        Sign out
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-card p-4 md:flex">
        <div className="mb-6 px-3 text-lg font-semibold">Trading bot</div>
        <NavLinks />
        <AccountFooter />
      </aside>

      <div className="md:pl-64">
        {/* Mobile top bar with menu button */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background px-4 md:hidden">
          <Button variant="outline" size="icon" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-semibold">Trading bot</span>
        </header>

        <main className="p-4 md:p-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile slide-out menu */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-72 flex-col">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <div className="mt-4 flex flex-1 flex-col">
            <NavLinks onNavigate={() => setMenuOpen(false)} />
            <AccountFooter />
          </div>
        </SheetContent>
           </Sheet>

      <EaQuickAccess />
    </div>
  );
};

export default DashboardLayout;
