import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { LifeBuoy, LogOut, Menu, MoreHorizontal } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { BrandWordmark } from "@/components/brand/Logo";
import { BackAndHomeNav } from "@/components/BackAndHomeNav";
import { TrialBanner } from "@/components/TrialBanner";
import {
  LanguageMenu,
  MessagesButton,
  NotificationsButton,
  SkipToContent,
  ThemeToggle,
  UserMenu,
} from "@/components/layout/HeaderControls";
import { HelpButton } from "@/components/help/HelpButton";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  findActiveNav,
  getMobileTabs,
  getNavSections,
  getRoleHome,
  isPatientOnly,
  matchesPath,
  type NavItem,
  type NavSection,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { appPageTitle } from "@/lib/page-titles";

const APP_VERSION = "1.1.0";

function useNavIsActive() {
  const { pathname, search } = useLocation();
  const tab = (search as Record<string, unknown>)?.tab;
  return (item: NavItem, all: readonly NavSection[]) => {
    if (item.search) {
      return matchesPath(pathname, item.to) && tab === item.search.tab;
    }
    const best = findActiveNav(pathname, all);
    return best?.item === item && !tab;
  };
}

function NavLink({
  item,
  className,
  onNavigate,
  children,
}: {
  item: NavItem;
  className?: string;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      to={item.to}
      search={(item.search ?? {}) as never}
      className={className}
      onClick={onNavigate}
    >
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Professional sidebar
// ---------------------------------------------------------------------------

function AppSidebar({ sections }: { sections: NavSection[] }) {
  const { t, dir } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { setOpenMobile, isMobile } = useSidebar();
  const isActive = useNavIsActive();
  const close = () => isMobile && setOpenMobile(false);

  return (
    <Sidebar side={dir === "rtl" ? "right" : "left"} collapsible="icon" className="no-print">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-3">
        <Link to="/" aria-label={t("app_name")} onClick={close} className="flex items-center">
          <BrandWordmark size="sm" />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {sections.map((section) => (
          <SidebarGroup key={section.id}>
            <SidebarGroupLabel>{t(section.label)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.to + (item.search?.tab ?? "")}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(item, sections)}
                      tooltip={t(item.label)}
                    >
                      <NavLink item={item} onNavigate={close}>
                        <item.icon />
                        <span>{t(item.label)}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={async () => {
                await signOut();
                navigate({ to: "/" });
              }}
              tooltip={t("logout")}
            >
              <LogOut />
              <span>{t("logout")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className="px-2 text-[11px] text-muted-foreground group-data-[collapsible=icon]:hidden">
          MediLink v{APP_VERSION}
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

// ---------------------------------------------------------------------------
// Patient drawer (patients have no permanent sidebar)
// ---------------------------------------------------------------------------

function NavDrawer({
  sections,
  open,
  onOpenChange,
}: {
  sections: NavSection[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, dir } = useI18n();
  const isActive = useNavIsActive();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={dir === "rtl" ? "right" : "left"}
        className="w-[85vw] max-w-sm overflow-y-auto p-0"
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle asChild>
            <div>
              <BrandWordmark size="sm" />
            </div>
          </SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col gap-4 p-3" aria-label={t("nav_menu")}>
          {sections.map((section) => (
            <div key={section.id}>
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {t(section.label)}
              </p>
              {section.items.map((item) => (
                <NavLink
                  key={item.to + (item.search?.tab ?? "")}
                  item={item}
                  onNavigate={() => onOpenChange(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
                    isActive(item, sections)
                      ? "bg-primary/10 font-medium text-primary"
                      : "hover:bg-accent/40",
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {t(item.label)}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Breadcrumbs
// ---------------------------------------------------------------------------

function AppBreadcrumbs({ sections }: { sections: NavSection[] }) {
  const { pathname } = useLocation();
  const { roles } = useAuth();
  const { t } = useI18n();
  const home = getRoleHome(roles);
  const active = findActiveNav(pathname, sections);
  // Tab title from the menu label, in the reader's language (É10).
  const activeLabel = active ? t(active.item.label) : null;
  useEffect(() => {
    if (activeLabel) document.title = appPageTitle(activeLabel);
  }, [activeLabel]);
  if (!active || pathname === home) return null;
  const isLeaf = pathname === active.item.to;

  return (
    <Breadcrumb className="hidden min-w-0 md:block">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="text-muted-foreground">{t(active.section.label)}</BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem className="min-w-0">
          {isLeaf ? (
            <BreadcrumbPage className="truncate">{t(active.item.label)}</BreadcrumbPage>
          ) : (
            <BreadcrumbLink asChild>
              <Link to={active.item.to} className="truncate">
                {t(active.item.label)}
              </Link>
            </BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {!isLeaf && (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-muted-foreground">…</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

// ---------------------------------------------------------------------------
// Mobile bottom bar
// ---------------------------------------------------------------------------

function MobileTabBar({
  tabs,
  sections,
  onMore,
}: {
  tabs: NavItem[];
  sections: NavSection[];
  onMore: () => void;
}) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const activeTab = tabs
    .filter((tab) => matchesPath(pathname, tab.to))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const coveredByTab = !!activeTab;
  const activeInMenu = !coveredByTab && !!findActiveNav(pathname, sections);

  return (
    <nav
      aria-label={t("nav_menu")}
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden no-print"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {tabs.map((item) => {
        const active = item === activeTab;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors",
              active ? "text-primary" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <item.icon className="h-5 w-5" />
            <span className="max-w-[72px] truncate">{t(item.label)}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium",
          activeInMenu ? "text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <MoreHorizontal className="h-5 w-5" />
        <span>{t("nav_more")}</span>
      </button>
    </nav>
  );
}

function ProMoreButton({ tabs, sections }: { tabs: NavItem[]; sections: NavSection[] }) {
  const { setOpenMobile } = useSidebar();
  return <MobileTabBar tabs={tabs} sections={sections} onMore={() => setOpenMobile(true)} />;
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------

function TopbarActions({ children }: { children?: ReactNode }) {
  return (
    <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
      {children}
      <CommandPalette />
      <HelpButton />
      <LanguageMenu />
      <ThemeToggle />
      <NotificationsButton className="hidden sm:inline-flex" />
      <MessagesButton />
      <UserMenu />
    </div>
  );
}

const topbarClass =
  "sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-4 no-print";

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

const mainClass = "flex-1 px-4 pb-24 pt-6 md:px-6 md:pb-10";

export function AppShell({ children }: { children: ReactNode }) {
  const { roles } = useAuth();
  const sections = getNavSections(roles);
  const tabs = getMobileTabs(roles);

  if (isPatientOnly(roles)) {
    return (
      <PatientShell sections={sections} tabs={tabs}>
        {children}
      </PatientShell>
    );
  }

  return (
    <SidebarProvider>
      <SkipToContent />
      <AppSidebar sections={sections} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={topbarClass} style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <SidebarTrigger className="hidden md:inline-flex" />
          <Link to="/" className="md:hidden" aria-label="MediLink">
            <BrandWordmark size="sm" />
          </Link>
          <BackAndHomeNav />
          <AppBreadcrumbs sections={sections} />
          <TopbarActions />
        </header>
        <TrialBanner />
        <main id="main-content" tabIndex={-1} className={cn(mainClass, "mx-auto w-full max-w-7xl")}>
          {children}
        </main>
      </div>
      <ProMoreButton tabs={tabs} sections={sections} />
    </SidebarProvider>
  );
}

function PatientShell({
  sections,
  tabs,
  children,
}: {
  sections: NavSection[];
  tabs: NavItem[];
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isActive = useNavIsActive();
  const primary = sections[0]?.items ?? [];

  return (
    <div className="flex min-h-screen flex-col">
      <SkipToContent />
      <header className={topbarClass} style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            aria-label={t("nav_menu")}
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Link to="/" aria-label="MediLink">
            <BrandWordmark size="sm" />
          </Link>
          <BackAndHomeNav />
          <nav className="hidden items-center gap-1 lg:flex" aria-label={t("nav_section_health")}>
            {primary.map((item) => (
              <Button
                key={item.to + (item.search?.tab ?? "")}
                asChild
                variant="ghost"
                size="sm"
                className={cn(isActive(item, sections) && "bg-primary/10 text-primary")}
              >
                <NavLink item={item}>
                  <item.icon className="h-4 w-4" />
                  {t(item.label)}
                </NavLink>
              </Button>
            ))}
          </nav>
          <TopbarActions>
            <Button asChild variant="ghost" size="sm" className="hidden px-2 sm:inline-flex">
              <Link to="/support" aria-label={t("nav_support")}>
                <LifeBuoy className="h-5 w-5" />
              </Link>
            </Button>
          </TopbarActions>
        </div>
      </header>
      <NavDrawer sections={sections} open={drawerOpen} onOpenChange={setDrawerOpen} />
      <main id="main-content" tabIndex={-1} className={cn(mainClass, "mx-auto w-full max-w-6xl")}>
        {children}
      </main>
      <MobileTabBar tabs={tabs} sections={sections} onMore={() => setDrawerOpen(true)} />
    </div>
  );
}
