import { Link, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Check,
  KeyRound,
  Languages,
  LogOut,
  MessagesSquare,
  Monitor,
  Moon,
  Sun,
  UserCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { LANGS, useI18n } from "@/lib/i18n";
import { useTheme, type ThemePref } from "@/lib/theme";
import { useUnreadMessages } from "@/hooks/use-unread-messages";
import { useUnreadNotifications } from "@/hooks/use-notifications";
import { cn } from "@/lib/utils";

export function LanguageMenu({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="px-2"
          aria-label={`${lang.toUpperCase()} — ${t("language")}`}
        >
          <Languages className="h-4 w-4" />
          {!compact && <span className="hidden uppercase sm:inline">{lang}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l.code} onClick={() => setLang(l.code)}>
            <span aria-hidden="true" className="w-5 text-center">
              {l.flag}
            </span>
            <span className="flex-1">{l.label}</span>
            {l.code === lang && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const THEME_OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "theme_light", icon: Sun },
  { value: "dark", label: "theme_dark", icon: Moon },
  { value: "system", label: "theme_system", icon: Monitor },
];

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();
  const Icon = resolvedTheme === "dark" ? Moon : Sun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="px-2" aria-label={t("theme_toggle")}>
          <Icon className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {THEME_OPTIONS.map((o) => (
          <DropdownMenuItem key={o.value} onClick={() => setTheme(o.value)}>
            <o.icon className="h-4 w-4" />
            <span className="flex-1">{t(o.label)}</span>
            {theme === o.value && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -end-0.5 -top-0.5 min-w-[18px] rounded-full bg-primary px-1 py-0.5 text-center text-[10px] font-semibold leading-none text-primary-foreground">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function MessagesButton({ className }: { className?: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const unread = useUnreadMessages(user?.id);
  if (!user) return null;
  return (
    <Button asChild variant="ghost" size="sm" className={cn("relative px-2", className)}>
      <Link to="/messages" aria-label={t("nav_messages")}>
        <MessagesSquare className="h-5 w-5" />
        <CountBadge count={unread} />
      </Link>
    </Button>
  );
}

export function NotificationsButton({ className }: { className?: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const unread = useUnreadNotifications(user?.id);
  return (
    <Button asChild variant="ghost" size="sm" className={cn("relative px-2", className)}>
      <Link
        to="/notifications"
        aria-label={unread > 0 ? `${t("nav_notifications")} (${unread})` : t("nav_notifications")}
      >
        <Bell className="h-5 w-5" />
        <CountBadge count={unread} />
      </Link>
    </Button>
  );
}

export function UserMenu() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  if (!user) return null;

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="px-2">
          <UserCircle2 className="h-5 w-5" aria-hidden="true" />
          {/* Name = visible text + "Profile" (WCAG 2.5.3, label in name). */}
          <span className="sr-only">{t("nav_profile")}</span>
          <span className="hidden max-w-[140px] truncate lg:inline">{user.email}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
          {user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/profile">
            <UserCircle2 className="h-4 w-4" /> {t("nav_profile")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/notifications">
            <Bell className="h-4 w-4" /> {t("nav_notifications")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/change-password">
            <KeyRound className="h-4 w-4" /> {t("change_password")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleSignOut}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="h-4 w-4" /> {t("logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SkipToContent() {
  const { t } = useI18n();
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
    >
      {t("nav_skip_to_content")}
    </a>
  );
}
