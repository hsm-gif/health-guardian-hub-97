import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import {
  LogOut,
  Languages,
  LayoutDashboard,
  Users,
  Settings,
  CalendarDays,
  Building2,
  ShieldCheck,
  HeartPulse,
  Pill,
  DollarSign,
  TestTube,
  FileText,
  Tag,
  Code2,
  Truck,
  UserCircle2,
  Bell,
  KeyRound,
  MessagesSquare,
  Megaphone,
  ListOrdered,
  Package,
  BarChart3,
  Store,
  ShoppingCart,
  ShoppingBag,
  Menu,
  Home,
  MoreHorizontal,
  BadgeCheck,
  Video,
  Heart,
  GitCompare,
  ClipboardList,
  FlaskConical,
  CreditCard,
  LifeBuoy,
  Info,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth";
import { useI18n, LANGS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompare } from "@/hooks/use-compare";
import { BrandWordmark } from "@/components/andalusia/PlatformLogo";
import { BackAndHomeNav } from "@/components/BackAndHomeNav";

type NavItem = { to: string; label: string; icon: LucideIcon };

export function AppHeader() {
  const { t, lang, setLang } = useI18n();
  const {
    user,
    signOut,
    roles,
    primaryRole,
    isPlatformAdmin,
    isClinicAdmin,
    isDoctor,
    isLab,
    isSupplier,
    isPatient,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { ids: compareIds } = useCompare();

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  // Unread messages counter (across all conversations)
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      const { data: partsRaw } = await supabase
        .from("conversation_participants")
        .select("conversation_id, last_read_at")
        .eq("user_id", user.id);
      const parts = (partsRaw ?? []) as Array<{ conversation_id: string; last_read_at: string | null }>;
      const ids = parts.map((p) => p.conversation_id);
      if (ids.length === 0) {
        if (!cancelled) setUnread(0);
        return;
      }
      const readMap = new Map<string, string | null>(
        parts.map((p) => [p.conversation_id, p.last_read_at]),
      );
      const { data: recentRaw } = await supabase
        .from("messages")
        .select("conversation_id, sender_id, created_at")
        .in("conversation_id", ids)
        .order("created_at", { ascending: false })
        .limit(200);
      const recent = (recentRaw ?? []) as Array<{ conversation_id: string; sender_id: string; created_at: string }>;
      let count = 0;
      recent.forEach((m) => {
        if (m.sender_id === user.id) return;
        const lr = readMap.get(m.conversation_id);
        if (!lr || new Date(m.created_at) > new Date(lr)) count += 1;
      });
      if (!cancelled) setUnread(count);
    };
    refresh();
    const ch = supabase
      .channel(`header-unread-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        () => refresh(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_participants" },
        () => refresh(),
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [user?.id]);

  // Build a single list of nav items based on role
  const navItems: NavItem[] = [];
  if (isPlatformAdmin) {
    // Plateforme : back-office uniquement (peut aussi voir le reste si autres rôles)
    navItems.push(
      { to: "/admin", label: "Admin plateforme", icon: ShieldCheck },
      { to: "/admin/verifications", label: "Vérifications", icon: BadgeCheck },
    );
  }
  if (isClinicAdmin) {
    // Admin de cabinet : médecin + gestion du cabinet
    navItems.push(
      { to: "/dashboard", label: "Accueil", icon: Home },
      { to: "/appointments", label: "RDV", icon: CalendarDays },
      { to: "/patients", label: "Patients", icon: Users },
      { to: "/clinic/queue", label: "File", icon: ListOrdered },
      { to: "/clinic/manage", label: "Clinique", icon: Building2 },
      { to: "/clinic/inventory", label: "Stock", icon: Package },
      { to: "/clinic/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/lab/samples", label: "Analyses", icon: TestTube },
      { to: "/social", label: "Social", icon: MessagesSquare },
    );
  } else if (isDoctor) {
    navItems.push(
      { to: "/dashboard", label: "Accueil", icon: Home },
      { to: "/appointments", label: "RDV", icon: CalendarDays },
      { to: "/patients", label: "Patients", icon: Users },
      { to: "/teleconsultations", label: "Visio", icon: Video },
      { to: "/clinic/queue", label: "File", icon: ListOrdered },
      { to: "/lab/samples", label: "Analyses", icon: TestTube },
      { to: "/social", label: "Social", icon: MessagesSquare },
    );
  } else if (isPatient) {
    navItems.push(
      { to: "/patient", label: t("patient_portal"), icon: HeartPulse },
      { to: "/appointments", label: "Mes RDV", icon: CalendarDays },
      { to: "/teleconsultations", label: "Visio", icon: Video },
      { to: "/social", label: "Social", icon: MessagesSquare },
    );
  } else if (isLab) {
    navItems.push(
      { to: "/lab", label: "Accueil", icon: Home },
      { to: "/lab/samples", label: t("lab_samples"), icon: TestTube },
      { to: "/lab/invoices", label: t("lab_invoices"), icon: FileText },
      { to: "/suppliers", label: t("suppliers"), icon: Truck },
      { to: "/social", label: "Social", icon: MessagesSquare },
    );
  } else if (isSupplier) {
    navItems.push(
      { to: "/shop", label: "Accueil", icon: Home },
      { to: "/suppliers/orders", label: "Commandes", icon: ShoppingBag },
      { to: "/shop/manage", label: "Produits", icon: Package },
      { to: "/social", label: "Social", icon: MessagesSquare },
    );
  } else if (user && isPlatformAdmin) {
    // platform_admin without any other role: nav already has /admin above
  } else if (user) {
    navItems.push(
      { to: "/social", label: t("social_feed") || "Social", icon: MessagesSquare },
    );
  }

  // Bottom tab bar: max 4 (+ "More") per role
  const primaryTabs: NavItem[] = user
    ? isPlatformAdmin && !isClinicAdmin && !isDoctor && !isLab && !isSupplier
      ? [
          { to: "/admin", label: "Admin", icon: ShieldCheck },
          { to: "/social", label: "Social", icon: MessagesSquare },
          { to: "/profile", label: "Profil", icon: UserCircle2 },
        ]
      : isClinicAdmin
        ? [
            { to: "/dashboard", label: "Accueil", icon: Home },
            { to: "/appointments", label: "RDV", icon: CalendarDays },
            { to: "/patients", label: "Patients", icon: Users },
            { to: "/clinic/manage", label: "Clinique", icon: Building2 },
          ]
        : isDoctor
          ? [
              { to: "/dashboard", label: "Accueil", icon: Home },
              { to: "/appointments", label: "RDV", icon: CalendarDays },
              { to: "/patients", label: "Patients", icon: Users },
              { to: "/clinic/queue", label: "File", icon: ListOrdered },
            ]
          : isPatient
            ? [
                { to: "/patient", label: "Accueil", icon: HeartPulse },
                { to: "/appointments", label: "RDV", icon: CalendarDays },
                { to: "/social", label: "Social", icon: MessagesSquare },
                { to: "/profile", label: "Profil", icon: UserCircle2 },
              ]
            : isLab
              ? [
                  { to: "/lab", label: "Accueil", icon: Home },
                  { to: "/lab/samples", label: "Échant.", icon: TestTube },
                  { to: "/lab/invoices", label: "Factures", icon: FileText },
                  { to: "/suppliers", label: "Fourn.", icon: Truck },
                ]
              : isSupplier
                ? [
                    { to: "/shop", label: "Accueil", icon: Home },
                    { to: "/suppliers/orders", label: "Cmd", icon: ShoppingBag },
                    { to: "/shop/manage", label: "Produits", icon: Package },
                    { to: "/social", label: "Social", icon: MessagesSquare },
                  ]
                : [
                    { to: "/social", label: "Social", icon: MessagesSquare },
                    { to: "/profile", label: "Profil", icon: UserCircle2 },
                  ]
    : [
        { to: "/", label: "Accueil", icon: Home },
        { to: "/pricing", label: "Tarifs", icon: DollarSign },
        { to: "/about", label: "À propos", icon: UserCircle2 },
        { to: "/contact", label: "Contact", icon: MessagesSquare },
      ];

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <>
      <header
        className="sticky top-0 z-40 w-full border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70 no-print"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="container mx-auto flex h-14 items-center justify-between gap-2 px-3 sm:px-4">
          {/* Mobile menu button */}
          {user && (
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side={lang === "ar" ? "right" : "left"}
                className="w-[85vw] max-w-sm overflow-y-auto p-0"
              >
                <SheetHeader className="border-b p-4">
                  <SheetTitle asChild>
                    <div><BrandWordmark size="sm" /></div>
                  </SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col p-2">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <SheetClose asChild key={item.to}>
                        <Link
                          to={item.to}
                          className={cn(
                            "flex items-center gap-3 rounded-md px-3 py-3 text-sm transition-colors",
                            isActive(item.to)
                              ? "bg-primary/10 text-primary font-medium"
                              : "hover:bg-accent",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </Link>
                      </SheetClose>
                    );
                  })}
                </nav>
                <div className="border-t p-2">
                  {isPatient && (
                    <>
                      <SheetClose asChild>
                        <Link to="/patient/requests" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <ClipboardList className="h-4 w-4" /> Mes demandes
                        </Link>
                      </SheetClose>
                      <SheetClose asChild>
                        <Link to="/patient/results" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <FlaskConical className="h-4 w-4" /> Mes résultats
                        </Link>
                      </SheetClose>
                      <SheetClose asChild>
                        <Link to="/patient/transactions" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <CreditCard className="h-4 w-4" /> Transactions
                        </Link>
                      </SheetClose>
                      <SheetClose asChild>
                        <Link to="/support" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <LifeBuoy className="h-4 w-4" /> Assistance
                        </Link>
                      </SheetClose>
                      <SheetClose asChild>
                        <Link to="/about" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <Info className="h-4 w-4" /> Qui sommes-nous ?
                        </Link>
                      </SheetClose>
                      <SheetClose asChild>
                        <Link to="/settings/account" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                          <Settings className="h-4 w-4" /> Paramètres
                        </Link>
                      </SheetClose>
                    </>
                  )}
                  <SheetClose asChild>
                    <Link to="/profile" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                      <UserCircle2 className="h-4 w-4" /> {t("profile") || "Profil"}
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link to="/verification" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                      <BadgeCheck className="h-4 w-4" /> Vérification
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link to="/notifications" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                      <Bell className="h-4 w-4" /> Notifications
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link to="/change-password" className="flex items-center gap-3 rounded-md px-3 py-3 text-sm hover:bg-accent">
                      <KeyRound className="h-4 w-4" /> {t("change_password") || "Mot de passe"}
                    </Link>
                  </SheetClose>
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      handleSignOut();
                    }}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-start text-sm text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="h-4 w-4" /> {t("logout")}
                  </button>
                  <div className="mt-2 flex items-center justify-between border-t pt-3 px-3 text-xs text-muted-foreground">
                    <span>Version</span>
                    <span className="font-medium">1.0.0</span>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          )}

          <Link to="/" aria-label={t("app_name")}>
            <BrandWordmark size="sm" />
          </Link>

          <BackAndHomeNav variant="compact" className="md:hidden" />
          <BackAndHomeNav variant="inline" className="hidden md:flex" />

          {user && (
            <nav className="hidden flex-1 items-center justify-center gap-1 md:flex flex-wrap">
              {navItems.slice(0, 10).map((item) => {
                const Icon = item.icon;
                return (
                  <Button key={item.to} asChild variant="ghost" size="sm">
                    <Link to={item.to}>
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </Button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-1 sm:gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="px-2" aria-label="Language">
                  <Languages className="h-4 w-4" />
                  <span className="hidden sm:inline uppercase">{lang}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {LANGS.map((l) => (
                  <DropdownMenuItem key={l.code} onClick={() => setLang(l.code)}>
                    <span aria-hidden="true">{l.flag}</span>
                    <span>{l.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {user && (
              <Button asChild variant="ghost" size="sm" className="relative px-2 hidden sm:inline-flex">
                <Link to="/wishlist">
                  <Heart className="h-5 w-5" />
                </Link>
              </Button>
            )}

            {compareIds.length > 0 && (
              <Button asChild variant="ghost" size="sm" className="relative px-2 hidden sm:inline-flex">
                <Link to="/compare">
                  <GitCompare className="h-5 w-5" />
                  <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-primary px-1 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
                    {compareIds.length}
                  </span>
                </Link>
              </Button>
            )}

            {user && (
              <Button asChild variant="ghost" size="sm" className="relative px-2">
                <Link to="/messages">
                  <MessagesSquare className="h-5 w-5" />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-primary px-1 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </Link>
              </Button>
            )}

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="px-2">
                    <UserCircle2 className="h-5 w-5" />
                    <span className="hidden max-w-[120px] truncate lg:inline">
                      {user.email}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem asChild>
                    <Link to="/profile">
                      <UserCircle2 className="h-4 w-4" /> {t("profile") || "Profil"}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/verification">
                      <BadgeCheck className="h-4 w-4" /> Vérification
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/notifications">
                      <Bell className="h-4 w-4" /> Notifications
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/change-password">
                      <KeyRound className="h-4 w-4" />{" "}
                      {t("change_password") || "Mot de passe"}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut}>
                    <LogOut className="h-4 w-4" /> {t("logout")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="sm">
                <Link to="/login">{t("login")}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* App-style bottom tab bar on mobile */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex items-stretch border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden no-print"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {primaryTabs.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("h-5 w-5", active && "scale-110 transition-transform")} />
              <span className="truncate max-w-[60px]">{item.label}</span>
            </Link>
          );
        })}
        {user && (
          <button
            onClick={() => setDrawerOpen(true)}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>Plus</span>
          </button>
        )}
      </nav>

      {/* Spacer so content isn't hidden behind bottom nav on mobile */}
      <div className="h-16 md:hidden no-print" aria-hidden="true" />
    </>
  );
}
