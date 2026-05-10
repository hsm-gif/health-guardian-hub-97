import { Link, useNavigate } from "@tanstack/react-router";
import { Stethoscope, LogOut, Languages, LayoutDashboard, Users, Settings, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export function AppHeader() {
  const { t, lang, setLang } = useI18n();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur no-print">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <Stethoscope className="h-5 w-5 text-primary" />
          <span>{t("app_name")}</span>
        </Link>

        {user && (
          <nav className="hidden items-center gap-1 md:flex">
            <Button asChild variant="ghost" size="sm">
              <Link to="/dashboard">
                <LayoutDashboard className="h-4 w-4" />
                {t("dashboard")}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/patients">
                <Users className="h-4 w-4" />
                {t("patients")}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/appointments">
                <CalendarDays className="h-4 w-4" />
                {t("appointments")}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/settings/prescription">
                <Settings className="h-4 w-4" />
                {t("prescription_settings")}
              </Link>
            </Button>
          </nav>
        )}

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <Languages className="h-4 w-4" />
                <span className="uppercase">{lang}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setLang("ar")}>العربية</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setLang("fr")}>Français</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {user ? (
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">{t("logout")}</span>
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link to="/login">{t("login")}</Link>
            </Button>
          )}
        </div>
      </div>

      {user && (
        <nav className="flex items-center justify-around border-t md:hidden">
          <Link
            to="/dashboard"
            className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent"
          >
            <LayoutDashboard className="h-4 w-4" />
            {t("dashboard")}
          </Link>
          <Link
            to="/patients"
            className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent"
          >
            <Users className="h-4 w-4" />
            {t("patients")}
          </Link>
          <Link
            to="/appointments"
            className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent"
          >
            <CalendarDays className="h-4 w-4" />
            {t("appointments")}
          </Link>
          <Link
            to="/settings/prescription"
            className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent"
          >
            <Settings className="h-4 w-4" />
            {t("settings")}
          </Link>
        </nav>
      )}
    </header>
  );
}
