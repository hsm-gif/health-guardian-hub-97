import { Link, useNavigate } from "@tanstack/react-router";
import {
  Stethoscope,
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export function AppHeader() {
  const { t, lang, setLang } = useI18n();
  const { user, signOut, roles, primaryRole } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  const isDoctor = roles.includes("doctor");
  const isAdmin = roles.includes("clinic_admin");
  const isPatient = primaryRole === "patient";
  const isLab = roles.includes("lab_technician");

  const labLinks = (isLab || isAdmin) && (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link to="/lab/samples">
          <TestTube className="h-4 w-4" />
          {t("lab_samples")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/lab/invoices">
          <FileText className="h-4 w-4" />
          {t("lab_invoices")}
        </Link>
      </Button>
    </>
  );

  const suppliersLink = (isLab || isAdmin || isDoctor) && (
    <Button asChild variant="ghost" size="sm">
      <Link to="/suppliers">
        <Truck className="h-4 w-4" />
        {t("suppliers")}
      </Link>
    </Button>
  );

  const doctorLinks = (
    <>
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
        <Link to="/clinic/manage">
          <Building2 className="h-4 w-4" />
          {t("my_clinic") || "Ma clinique"}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/clinic/queue">
          <ListOrdered className="h-4 w-4" />
          File d'attente
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/clinic/inventory">
          <Package className="h-4 w-4" />
          Stock
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/clinic/analytics">
          <BarChart3 className="h-4 w-4" />
          KPIs
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/settings/prescription">
          <Settings className="h-4 w-4" />
          {t("prescription_settings")}
        </Link>
      </Button>
    </>
  );

  const patientLinks = (
    <Button asChild variant="ghost" size="sm">
      <Link to="/patient">
        <HeartPulse className="h-4 w-4" />
        {t("patient_portal")}
      </Link>
    </Button>
  );

  const adminLinks = isAdmin && (
    <>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/doctors">
          <ShieldCheck className="h-4 w-4" />
          {t("manage_doctors")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/diseases">
          <Pill className="h-4 w-4" />
          {t("admin_diseases")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/pricing">
          <DollarSign className="h-4 w-4" />
          {t("admin_pricing")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/billing-codes">
          <Code2 className="h-4 w-4" />
          {t("billing_codes")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/label-templates">
          <Tag className="h-4 w-4" />
          {t("label_templates")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/suppliers">
          <Truck className="h-4 w-4" />
          {t("manage_suppliers")}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm">
        <Link to="/admin/ads">
          <Megaphone className="h-4 w-4" />
          Publicités
        </Link>
      </Button>
    </>
  );

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur no-print">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <Stethoscope className="h-5 w-5 text-primary" />
          <span>{t("app_name")}</span>
        </Link>

        {user && (
          <nav className="hidden items-center gap-1 md:flex">
            {isDoctor && doctorLinks}
            {isPatient && patientLinks}
            {labLinks}
            {suppliersLink}
            {adminLinks}
            <Button asChild variant="ghost" size="sm">
              <Link to="/social">
                <MessagesSquare className="h-4 w-4" />
                {t("social_feed") || "Social"}
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/shop/manage">
                <Store className="h-4 w-4" />
                Ma boutique
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/cart">
                <ShoppingCart className="h-4 w-4" />
                Panier
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/my-orders">
                <ShoppingBag className="h-4 w-4" />
                Commandes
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <UserCircle2 className="h-5 w-5" />
                  <span className="hidden max-w-[120px] truncate sm:inline">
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

      {user && (isDoctor || isPatient || isAdmin) && (
        <nav className="flex items-center justify-around overflow-x-auto border-t md:hidden">
          {isDoctor && (
            <>
              <Link to="/dashboard" className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent">
                <LayoutDashboard className="h-4 w-4" /> {t("dashboard")}
              </Link>
              <Link to="/patients" className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent">
                <Users className="h-4 w-4" /> {t("patients")}
              </Link>
              <Link to="/appointments" className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent">
                <CalendarDays className="h-4 w-4" /> {t("appointments")}
              </Link>
            </>
          )}
          {isPatient && (
            <Link to="/patient" className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent">
              <HeartPulse className="h-4 w-4" /> {t("patient_portal")}
            </Link>
          )}
          {isAdmin && (
            <Link to="/admin/doctors" className="flex flex-1 items-center justify-center gap-2 py-2 text-sm hover:bg-accent">
              <ShieldCheck className="h-4 w-4" /> {t("manage_doctors")}
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
