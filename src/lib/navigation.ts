// Single source of truth for role-based navigation and route access.
// Used by the login flow, the authenticated layout guard, the app shell
// (sidebar + mobile tabs), breadcrumbs and public CTAs.
import {
  BellRing,
  Syringe,
  Share2,
  BadgeCheck,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Heart,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  ListOrdered,
  Megaphone,
  MessageSquareWarning,
  MessagesSquare,
  Microscope,
  ListChecks,
  Activity,
  Bug,
  Send,
  Boxes,
  Gauge,
  Droplet,
  Printer,
  Cpu,
  Package,
  PackageSearch,
  PenSquare,
  Pill,
  Radio,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  TestTube,
  Truck,
  UserCircle2,
  UserCog,
  Users,
  Video,
  Wallet,
  Warehouse,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/auth";
import {
  currentModuleFlags,
  enabledModules,
  featureForPath,
  isFeatureOn,
  isPathAvailable,
  FEATURES,
  moduleForPath,
  type ModuleFlags,
} from "../modules/registry";

export type NavItem = {
  to: string;
  /** i18n key */
  label: string;
  icon: LucideIcon;
  search?: Record<string, string>;
};

export type NavSection = {
  id: string;
  /** i18n key */
  label: string;
  items: NavItem[];
};

export type RoleFlags = {
  isPlatformAdmin: boolean;
  isClinicAdmin: boolean;
  isDoctor: boolean;
  isLab: boolean;
  isSupplier: boolean;
  /** Secretary (É5 / 3.6): a doctor's agenda and queue, no medical record. */
  isAssistant: boolean;
  /** Nurse of a clinic: prescriptions of its doctors, no record (secret médical). */
  isNurse: boolean;
  /** Pharmacist (verified): opens an ordonnance by its code, dispenses. */
  isPharmacist: boolean;
  isPatient: boolean;
};

export function roleFlags(roles: readonly AppRole[]): RoleFlags {
  return {
    isPlatformAdmin: roles.includes("platform_admin"),
    isClinicAdmin: roles.includes("clinic_admin"),
    isDoctor: roles.includes("doctor"),
    isLab: roles.includes("lab_technician") || roles.includes("lab_biologist"),
    isSupplier: roles.includes("supplier"),
    isAssistant: roles.includes("assistant"),
    isNurse: roles.includes("nurse"),
    isPharmacist: roles.includes("pharmacist"),
    isPatient: roles.includes("patient"),
  };
}

export function isProRole(roles: readonly AppRole[]): boolean {
  const f = roleFlags(roles);
  return (
    f.isDoctor ||
    f.isClinicAdmin ||
    f.isLab ||
    f.isSupplier ||
    f.isAssistant ||
    f.isNurse ||
    f.isPharmacist ||
    f.isPlatformAdmin
  );
}

/** True when the user only has the patient experience (no professional role). */
export function isPatientOnly(roles: readonly AppRole[]): boolean {
  return roles.includes("patient") && !isProRole(roles);
}

/** Landing page of the user's space after login / MFA / "home" fallback. */
export function getRoleHome(
  roles: readonly AppRole[],
  flags: ModuleFlags = currentModuleFlags(),
): string {
  const f = roleFlags(roles);
  if (f.isPlatformAdmin && !f.isClinicAdmin && !f.isDoctor) return "/admin";
  if (f.isClinicAdmin || f.isDoctor) return "/dashboard";
  if (f.isLab) return "/lab";
  if (f.isSupplier) return "/shop";
  if (f.isPharmacist) return "/pharmacy";
  if (f.isNurse) return "/ordonnances";
  if (f.isAssistant) return "/secretariat";
  if (f.isPatient) return "/patient";
  if (f.isPlatformAdmin) return "/admin";
  // The social network may be switched off (optional area, P6 / R1).
  const social = FEATURES.find((x) => x.id === "social");
  return social && isFeatureOn(social, flags) ? "/social" : "/profile";
}

/** Segment-aware prefix match: "/patient" matches "/patient/results" but not "/patients". */
export function matchesPath(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

const matchesAny = (pathname: string, prefixes: readonly string[]) =>
  prefixes.some((p) => matchesPath(pathname, p));

// ---------------------------------------------------------------------------
// Access rules
// ---------------------------------------------------------------------------

/** Pages every signed-in user may open, whatever their role. */
const COMMON_ALLOWED = [
  "/profile",
  "/notifications",
  "/messages",
  "/support",
  "/aide",
  "/change-password",
  "/security",
  // Loi 18-07: every account can reach its consents, export and deletion.
  "/settings/data",
  "/settings/notifications",
  "/social",
  "/reels",
  "/live",
] as const;

const PATIENT_ALLOWED = [
  ...COMMON_ALLOWED,
  "/patient",
  "/teleconsultation",
  "/teleconsultations",
  "/settings/account",
  "/cart",
  "/wishlist",
  "/my-orders",
  "/storefronts/my-orders",
];

const LAB_TECH_ALLOWED = [
  ...COMMON_ALLOWED,
  "/lab",
  "/suppliers",
  "/billing",
  "/cart",
  "/my-orders",
];

const SUPPLIER_ALLOWED = [
  ...COMMON_ALLOWED,
  "/shop",
  "/my-orders",
  "/suppliers/orders",
  "/storefronts",
  "/ads",
  "/wishlist",
  "/billing",
];

const ASSISTANT_ALLOWED = [
  ...COMMON_ALLOWED,
  "/secretariat",
  "/ordonnances",
  "/clinic/queue",
  "/settings/availability",
  "/settings/account",
];

const NURSE_ALLOWED = [...COMMON_ALLOWED, "/ordonnances", "/clinic/queue", "/settings/account"];

const PHARMACIST_ALLOWED = [...COMMON_ALLOWED, "/pharmacy", "/verification", "/settings/account"];

const DOCTOR_UNVERIFIED_ALLOWED = [
  "/verification",
  "/profile",
  "/messages",
  "/notifications",
  "/support",
  "/aide",
  "/change-password",
  "/security",
];

const CLINIC_ADMIN_ONLY = [
  "/clinic/manage",
  "/clinic/inventory",
  "/clinic/inventory-lots",
  "/clinic/analytics",
  "/clinic/backup",
  "/clinic/accounting",
  "/clinic/accounting-export",
  "/clinic/staff",
  "/clinic/medical-audit",
  "/clinic/documents",
];

const DOCTOR_OR_CLINIC_ADMIN = [
  "/dashboard",
  "/patients",
  "/appointments",
  "/settings",
  "/clinic/queue",
  "/clinic/resources",
  "/clinic/rfq",
  "/lab",
];

export type AccessState = {
  primaryRole: AppRole | null;
  mustChangePassword: boolean;
  /** null while loading */
  verificationStatus: string | null;
  /** null while loading */
  accountStatus: string | null;
  mfaState: "loading" | "ok" | "needs_challenge" | "needs_enrollment";
};

/**
 * Returns the path the user must be redirected to, or null when `pathname`
 * is allowed. Pure function — unit-testable without React.
 */
export function resolveRedirect(
  pathname: string,
  roles: readonly AppRole[],
  state: AccessState,
  flags: ModuleFlags = currentModuleFlags(),
): string | null {
  const f = roleFlags(roles);
  const pro = isProRole(roles);
  const home = getRoleHome(roles, flags);
  const redirect = (to: string) => (matchesPath(pathname, to) ? null : to);

  // Frozen account (expired trial)
  if (pro && state.accountStatus === "frozen") {
    return matchesAny(pathname, ["/account/frozen", "/contact"]) ? null : "/account/frozen";
  }

  if (state.mustChangePassword) return redirect("/change-password");

  // MFA is mandatory for professionals
  if (pro && state.mfaState === "needs_challenge") return redirect("/mfa-challenge");
  if (pro && state.mfaState === "needs_enrollment") {
    return matchesAny(pathname, ["/security", "/change-password"]) ? null : "/security";
  }

  // Doctor not yet verified
  if (
    f.isDoctor &&
    !f.isPlatformAdmin &&
    state.verificationStatus !== null &&
    state.verificationStatus !== "verified"
  ) {
    return matchesAny(pathname, DOCTOR_UNVERIFIED_ALLOWED) ? null : "/verification";
  }

  // Optional areas switched off (social, reels, live, ads, storefronts): home.
  const area = featureForPath(pathname);
  if (area && !isFeatureOn(area, flags)) return home;

  // Optional modules (src/modules/registry.ts): reachable only when switched
  // on and allowed for the role; an unverified pharmacist waits like for the rest.
  const mod = moduleForPath(pathname);
  if (mod) {
    const pending =
      f.isPharmacist &&
      !f.isDoctor &&
      state.verificationStatus !== null &&
      state.verificationStatus !== "verified";
    return !pending && enabledModules(roles, flags).includes(mod) ? null : home;
  }

  // Pharmacist: nothing before an admin verifies the account, like doctors.
  if (f.isPharmacist && !f.isDoctor && !f.isPlatformAdmin) {
    if (state.verificationStatus !== null && state.verificationStatus !== "verified") {
      return matchesAny(pathname, DOCTOR_UNVERIFIED_ALLOWED) ? null : "/verification";
    }
    return matchesAny(pathname, PHARMACIST_ALLOWED) ? null : "/pharmacy";
  }

  if (state.primaryRole === "patient") {
    return matchesAny(pathname, PATIENT_ALLOWED) ? null : "/patient";
  }

  // Nurse: prescriptions of her clinic's doctors and the queue, never the record.
  if (f.isNurse && !f.isDoctor && !f.isClinicAdmin && !f.isAssistant) {
    return matchesAny(pathname, NURSE_ALLOWED) ? null : "/ordonnances";
  }

  if (f.isLab && !f.isClinicAdmin && !f.isDoctor) {
    return matchesAny(pathname, LAB_TECH_ALLOWED) ? null : "/lab";
  }

  if (f.isSupplier && !f.isClinicAdmin && !f.isDoctor && !f.isLab) {
    return matchesAny(pathname, SUPPLIER_ALLOWED) ? null : "/shop";
  }

  // Secretary: agenda, queue and availability of their doctors, never the medical record.
  if (f.isAssistant && !f.isClinicAdmin && !f.isDoctor && !f.isLab && !f.isSupplier) {
    const allowed = f.isPatient ? [...ASSISTANT_ALLOWED, ...PATIENT_ALLOWED] : ASSISTANT_ALLOWED;
    return matchesAny(pathname, allowed) ? null : "/secretariat";
  }

  // Professionals should not land on the patient portal
  if (matchesPath(pathname, "/patient")) return home;

  // /admin/blog is shared by platform admins and doctors
  if (matchesPath(pathname, "/admin/blog")) {
    return f.isPlatformAdmin || f.isDoctor ? null : home;
  }
  if (matchesPath(pathname, "/admin")) return f.isPlatformAdmin ? null : home;

  if (matchesAny(pathname, CLINIC_ADMIN_ONLY)) return f.isClinicAdmin ? null : home;

  if (matchesAny(pathname, DOCTOR_OR_CLINIC_ADMIN)) {
    return f.isDoctor || f.isClinicAdmin || f.isPlatformAdmin ? null : home;
  }

  if (matchesPath(pathname, "/verification")) {
    return f.isDoctor || f.isClinicAdmin || f.isPlatformAdmin ? null : home;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

const COMMUNITY: NavSection = {
  id: "community",
  label: "nav_section_community",
  items: [
    { to: "/social", label: "nav_social", icon: MessagesSquare },
    { to: "/reels", label: "nav_reels", icon: Smartphone },
    { to: "/live", label: "nav_live", icon: Radio },
  ],
};

const BLOG_ITEM: NavItem = { to: "/admin/blog", label: "nav_write_article", icon: BookOpen };

/** Menu of the roles, without the entries of optional areas switched off. */
export function getNavSections(
  roles: readonly AppRole[],
  flags: ModuleFlags = currentModuleFlags(),
): NavSection[] {
  return buildNavSections(roles, flags)
    .map((s) => ({ ...s, items: s.items.filter((i) => isPathAvailable(i.to, flags)) }))
    .filter((s) => s.items.length > 0);
}

function buildNavSections(roles: readonly AppRole[], flags: ModuleFlags): NavSection[] {
  const f = roleFlags(roles);
  const sections: NavSection[] = [];

  if (isPatientOnly(roles)) {
    sections.push(
      {
        id: "health",
        label: "nav_section_health",
        items: [
          { to: "/patient", label: "nav_my_space", icon: HeartPulse },
          { to: "/patient", label: "nav_book", icon: CalendarPlus, search: { tab: "book" } },
          { to: "/teleconsultations", label: "nav_teleconsultations", icon: Video },
          { to: "/patient/record", label: "nav_my_record", icon: FileText },
          { to: "/patient/results", label: "nav_my_results", icon: FlaskConical },
          { to: "/patient/vaccinations", label: "nav_my_vaccinations", icon: Syringe },
          { to: "/patient/requests", label: "nav_my_requests", icon: ClipboardList },
        ],
      },
      {
        id: "shopping",
        label: "nav_section_shopping",
        items: [
          { to: "/cart", label: "nav_cart", icon: ShoppingCart },
          { to: "/my-orders", label: "nav_my_orders", icon: ShoppingBag },
          { to: "/wishlist", label: "nav_wishlist", icon: Heart },
          { to: "/patient/transactions", label: "nav_transactions", icon: CreditCard },
        ],
      },
      COMMUNITY,
      {
        id: "account",
        label: "nav_section_account",
        items: [
          { to: "/messages", label: "nav_messages", icon: MessagesSquare },
          { to: "/notifications", label: "nav_notifications", icon: Bell },
          { to: "/settings/account", label: "nav_settings", icon: Settings },
          { to: "/aide", label: "nav_help", icon: BookOpen },
          { to: "/support", label: "nav_support", icon: LifeBuoy },
        ],
      },
    );
    return sections;
  }

  if (f.isDoctor || f.isClinicAdmin) {
    sections.push({
      id: "care",
      label: "nav_section_care",
      items: [
        { to: "/dashboard", label: "nav_dashboard", icon: LayoutDashboard },
        { to: "/appointments", label: "nav_appointments", icon: CalendarDays },
        { to: "/settings/availability", label: "nav_availability", icon: CalendarClock },
        { to: "/patients", label: "nav_patients", icon: Users },
        { to: "/patients/shared", label: "nav_shared_records", icon: Share2 },
        { to: "/clinic/queue", label: "nav_queue", icon: ListOrdered },
        { to: "/teleconsultations", label: "nav_teleconsultations", icon: Video },
        { to: "/lab/samples", label: "nav_lab_samples", icon: TestTube },
        { to: "/settings/prescription", label: "nav_prescription_template", icon: Pill },
      ],
    });
    const management: NavItem[] = [
      { to: "/clinic/resources", label: "nav_resources", icon: CalendarClock },
      { to: "/clinic/rfq", label: "nav_rfq", icon: PackageSearch },
      { to: "/suppliers", label: "nav_suppliers", icon: Truck },
    ];
    if (f.isClinicAdmin) {
      management.unshift(
        { to: "/clinic/manage", label: "nav_clinic", icon: Building2 },
        { to: "/clinic/staff", label: "nav_staff", icon: UserCog },
        { to: "/clinic/inventory", label: "nav_inventory", icon: Package },
        { to: "/clinic/inventory-lots", label: "nav_inventory_lots", icon: Warehouse },
        { to: "/clinic/documents", label: "nav_print_documents", icon: FileText },
      );
      management.push(
        { to: "/clinic/accounting", label: "nav_accounting", icon: Landmark },
        { to: "/clinic/accounting-export", label: "nav_accounting_export", icon: FileSpreadsheet },
        { to: "/clinic/analytics", label: "nav_analytics", icon: BarChart3 },
        { to: "/clinic/medical-audit", label: "nav_medical_audit", icon: ScrollText },
        { to: "/clinic/backup", label: "nav_backup", icon: Database },
      );
    }
    sections.push({ id: "management", label: "nav_section_management", items: management });
  }

  if (f.isAssistant && !f.isDoctor && !f.isClinicAdmin) {
    sections.push({
      id: "secretariat",
      label: "nav_section_secretariat",
      items: [
        { to: "/secretariat", label: "nav_secretariat", icon: CalendarDays },
        { to: "/ordonnances", label: "nav_staff_prescriptions", icon: Pill },
        { to: "/clinic/queue", label: "nav_queue", icon: ListOrdered },
        { to: "/settings/availability", label: "nav_availability", icon: CalendarClock },
      ],
    });
  }

  if (f.isNurse && !f.isDoctor) {
    sections.push({
      id: "care-staff",
      label: "nav_section_care",
      items: [
        { to: "/ordonnances", label: "nav_staff_prescriptions", icon: Pill },
        { to: "/clinic/queue", label: "nav_queue", icon: ListOrdered },
      ],
    });
  }

  if (f.isPharmacist) {
    sections.push({
      id: "pharmacy",
      label: "nav_section_pharmacy",
      items: [
        { to: "/pharmacy", label: "nav_pharmacy", icon: Pill },
        { to: "/pharmacy/documents", label: "nav_print_documents", icon: FileText },
      ],
    });
  }

  if (f.isLab && !f.isDoctor && !f.isClinicAdmin) {
    sections.push({
      id: "lab",
      label: "nav_section_lab",
      items: [
        { to: "/lab", label: "nav_dashboard", icon: LayoutDashboard },
        { to: "/lab/samples", label: "nav_lab_samples", icon: Microscope },
        { to: "/lab/tests", label: "nav_lab_tests", icon: ListChecks },
        { to: "/lab/analyzers", label: "nav_lab_analyzers", icon: Cpu },
        { to: "/lab/qc", label: "nav_lab_qc", icon: Activity },
        { to: "/lab/microbiology", label: "nav_lab_micro", icon: Bug },
        { to: "/lab/referrals", label: "nav_lab_referrals", icon: Send },
        { to: "/lab/reagents", label: "nav_lab_reagents", icon: Boxes },
        { to: "/lab/indicators", label: "nav_lab_indicators", icon: Gauge },
        { to: "/lab/blood-groups", label: "nav_lab_blood_groups", icon: Droplet },
        { to: "/lab/printers", label: "nav_lab_printers", icon: Printer },
        { to: "/lab/invoices", label: "nav_lab_invoices", icon: Receipt },
        { to: "/lab/documents", label: "nav_print_documents", icon: FileText },
        { to: "/suppliers", label: "nav_suppliers", icon: Truck },
      ],
    });
  }

  if (f.isSupplier) {
    sections.push({
      id: "commerce",
      label: "nav_section_commerce",
      items: [
        { to: "/shop", label: "nav_dashboard", icon: LayoutDashboard },
        { to: "/shop/manage", label: "nav_products", icon: Package },
        { to: "/suppliers/orders", label: "nav_orders_received", icon: ShoppingBag },
        { to: "/storefronts", label: "nav_storefronts", icon: Store },
        { to: "/storefronts/orders", label: "nav_storefront_orders", icon: Receipt },
        { to: "/ads/mine", label: "nav_ads", icon: Megaphone },
        { to: "/ads/analytics", label: "nav_ads_analytics", icon: BarChart3 },
      ],
    });
  } else if (f.isDoctor || f.isClinicAdmin) {
    sections.push({
      id: "commerce",
      label: "nav_section_commerce",
      items: [
        { to: "/storefronts", label: "nav_storefronts", icon: Store },
        { to: "/ads/mine", label: "nav_ads", icon: Megaphone },
        { to: "/ads/analytics", label: "nav_ads_analytics", icon: BarChart3 },
      ],
    });
  }

  if (f.isPlatformAdmin) {
    sections.push({
      id: "platform",
      label: "nav_section_platform",
      items: [
        { to: "/admin", label: "nav_admin", icon: ShieldCheck },
        { to: "/admin/verifications", label: "nav_verifications", icon: BadgeCheck },
        { to: "/admin/kpi", label: "nav_kpi", icon: BarChart3 },
        { to: "/admin/payments", label: "nav_payments", icon: Wallet },
        { to: "/admin/moderation", label: "nav_moderation", icon: MessageSquareWarning },
        { to: "/admin/blog", label: "nav_blog_admin", icon: PenSquare },
        { to: "/admin/sms", label: "nav_sms", icon: MessagesSquare },
        { to: "/admin/webhooks", label: "nav_integrations", icon: Webhook },
        { to: "/admin/medicaments", label: "nav_medications", icon: Pill },
        { to: "/admin/sante", label: "nav_health", icon: Activity },
      ],
    });
  }

  // Optional modules switched on for these roles (registry, never imported here).
  const modules = enabledModules(roles, flags);
  if (modules.length)
    sections.push({
      id: "modules",
      label: "nav_section_modules",
      items: modules.map((m) => ({ to: m.path, label: m.label, icon: m.icon })),
    });

  // Doctors can publish health articles; platform admins reach the blog via "Plateforme".
  sections.push(
    f.isDoctor && !f.isPlatformAdmin
      ? { ...COMMUNITY, items: [...COMMUNITY.items, BLOG_ITEM] }
      : COMMUNITY,
  );

  // Secretaries, nurses and pharmacists have no subscription of their own.
  const secretaryOnly =
    (f.isAssistant || f.isNurse || f.isPharmacist) &&
    !f.isDoctor &&
    !f.isClinicAdmin &&
    !f.isLab &&
    !f.isSupplier;
  const account: NavItem[] = [
    { to: "/profile", label: "nav_profile", icon: UserCircle2 },
    ...(secretaryOnly ? [] : [{ to: "/billing", label: "nav_billing", icon: CreditCard }]),
    { to: "/security", label: "nav_security", icon: KeyRound },
    { to: "/settings/data", label: "md_title", icon: ShieldCheck },
    { to: "/settings/notifications", label: "np_title", icon: BellRing },
  ];
  if (f.isDoctor || f.isClinicAdmin) {
    account.push(
      { to: "/verification", label: "nav_verification", icon: BadgeCheck },
      { to: "/settings/calendar", label: "nav_calendar_sync", icon: CalendarDays },
      { to: "/settings/account", label: "nav_settings", icon: Settings },
    );
  }
  if (f.isDoctor)
    account.push({ to: "/settings/assistants", label: "nav_assistants", icon: Users });
  account.push(
    { to: "/aide", label: "nav_help", icon: BookOpen },
    { to: "/support", label: "nav_support", icon: LifeBuoy },
  );
  sections.push({ id: "account", label: "nav_section_account", items: account });

  return sections;
}

/** Up to 4 primary destinations for the mobile bottom bar. */
export function getMobileTabs(
  roles: readonly AppRole[],
  flags: ModuleFlags = currentModuleFlags(),
): NavItem[] {
  return buildMobileTabs(roles).filter((i) => isPathAvailable(i.to, flags));
}

function buildMobileTabs(roles: readonly AppRole[]): NavItem[] {
  const f = roleFlags(roles);
  if (isPatientOnly(roles)) {
    return [
      { to: "/patient", label: "nav_my_space", icon: HeartPulse },
      { to: "/teleconsultations", label: "nav_teleconsultations", icon: Video },
      { to: "/messages", label: "nav_messages", icon: MessagesSquare },
      { to: "/social", label: "nav_social", icon: Users },
    ];
  }
  if (f.isDoctor || f.isClinicAdmin) {
    return [
      { to: "/dashboard", label: "nav_home", icon: Home },
      { to: "/appointments", label: "nav_appointments", icon: CalendarDays },
      { to: "/patients", label: "nav_patients", icon: Users },
      { to: "/clinic/queue", label: "nav_queue", icon: ListOrdered },
    ];
  }
  if (f.isLab) {
    return [
      { to: "/lab", label: "nav_home", icon: Home },
      { to: "/lab/samples", label: "nav_lab_samples", icon: TestTube },
      { to: "/lab/invoices", label: "nav_lab_invoices", icon: FileText },
      { to: "/messages", label: "nav_messages", icon: MessagesSquare },
    ];
  }
  if (f.isSupplier) {
    return [
      { to: "/shop", label: "nav_home", icon: Home },
      { to: "/suppliers/orders", label: "nav_orders_received", icon: ShoppingBag },
      { to: "/shop/manage", label: "nav_products", icon: Package },
      { to: "/messages", label: "nav_messages", icon: MessagesSquare },
    ];
  }
  if (f.isPlatformAdmin) {
    return [
      { to: "/admin", label: "nav_admin", icon: ShieldCheck },
      { to: "/admin/verifications", label: "nav_verifications", icon: BadgeCheck },
      { to: "/messages", label: "nav_messages", icon: MessagesSquare },
      { to: "/social", label: "nav_social", icon: Users },
    ];
  }
  return [
    { to: "/social", label: "nav_social", icon: MessagesSquare },
    { to: "/messages", label: "nav_messages", icon: MessagesSquare },
    { to: "/profile", label: "nav_profile", icon: UserCircle2 },
  ];
}

/** Public marketing navigation. */
export const PUBLIC_NAV: NavItem[] = [
  { to: "/", label: "nav_home", icon: Home },
  { to: "/pricing", label: "nav_pricing", icon: CreditCard },
  { to: "/blog", label: "nav_blog", icon: BookOpen },
  { to: "/faq", label: "nav_faq", icon: LifeBuoy },
  { to: "/about", label: "nav_about", icon: Building2 },
  { to: "/contact", label: "nav_contact", icon: MessagesSquare },
];

/** Finds the nav item (and its section) matching the current path, longest prefix wins. */
export function findActiveNav(
  pathname: string,
  sections: readonly NavSection[],
): { section: NavSection; item: NavItem } | null {
  let best: { section: NavSection; item: NavItem } | null = null;
  for (const section of sections) {
    for (const item of section.items) {
      if (item.search) continue;
      if (!matchesPath(pathname, item.to)) continue;
      if (!best || item.to.length > best.item.to.length) best = { section, item };
    }
  }
  return best;
}
