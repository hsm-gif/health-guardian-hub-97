// Module registry (É9, PLAN-V2 B.3): optional modules plugged into the core.
// Each module declares its menu entry, its routes, the roles allowed and the
// flag that switches it on. The core (navigation, menus, access guard) reads
// only this registry and never imports a module's code: the module's pages
// load on demand from their own route.
import { Mail, type LucideIcon } from "lucide-react";
import type { AppRole } from "@/lib/auth";

export type ModuleId = "mail";

export type ModuleManifest = {
  id: ModuleId;
  /** Translation key of the menu entry. */
  label: string;
  icon: LucideIcon;
  /** Menu entry. */
  path: string;
  /** Path prefixes owned by the module (pages and API). */
  routes: readonly string[];
  /** Roles that may use it (app_role values); the server checks them again. */
  roles: readonly string[];
  /** Name of the build-time flag; "on" switches the module on. */
  flag: string;
};

export const MODULES: readonly ModuleManifest[] = [
  {
    // Professional mail @medilink.dz (lot B). Prototype on a local Stalwart
    // server (docs/MESSAGERIE-PROTOTYPE.md); off unless VITE_MODULE_MAIL=on.
    id: "mail",
    label: "nav_mail",
    icon: Mail,
    path: "/mail",
    routes: ["/mail"],
    roles: [
      "doctor",
      "clinic_admin",
      "assistant",
      "nurse",
      "lab_technician",
      "lab_biologist",
      "pharmacist",
    ],
    flag: "VITE_MODULE_MAIL",
  },
];

export type ModuleFlags = Partial<Record<string, string | boolean | undefined>>;

/** Build-time flags of the browser bundle (import.meta.env); none in tests. */
export function currentModuleFlags(): ModuleFlags {
  try {
    return ((import.meta as unknown as { env?: ModuleFlags }).env ?? {}) as ModuleFlags;
  } catch {
    return {};
  }
}

export function isModuleOn(m: ModuleManifest, flags: ModuleFlags): boolean {
  const v = flags[m.flag];
  return v === true || v === "on" || v === "true" || v === "1";
}

/** Modules switched on and allowed for one of the roles. */
export function enabledModules(
  roles: readonly AppRole[],
  flags: ModuleFlags = currentModuleFlags(),
): ModuleManifest[] {
  return MODULES.filter(
    (m) => isModuleOn(m, flags) && m.roles.some((r) => (roles as readonly string[]).includes(r)),
  );
}

/** The module that owns a path, if any (switched on or not). */
export function moduleForPath(pathname: string): ModuleManifest | undefined {
  return MODULES.find((m) => m.routes.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
}

// ---------------------------------------------------------------------------
// Optional areas of the platform (docs/PLAN-PERFECTIONNEMENT.md, P6 / R1):
// non-medical features that can be switched off without touching the core.
// On by default (decision D6 of the project owner: keep, switch off by
// default, or remove); VITE_FEATURE_<AREA>=off switches one off. When off,
// its menu entries disappear and its addresses lead to the role's home page.

export type FeatureId = "social" | "reels" | "live" | "ads" | "storefronts";

export type FeatureArea = {
  id: FeatureId;
  /** Build-time flag; "off" switches the area off. */
  flag: string;
  /** Path prefixes owned by the area. */
  routes: readonly string[];
};

export const FEATURES: readonly FeatureArea[] = [
  { id: "social", flag: "VITE_FEATURE_SOCIAL", routes: ["/social"] },
  { id: "reels", flag: "VITE_FEATURE_REELS", routes: ["/reels"] },
  { id: "live", flag: "VITE_FEATURE_LIVE", routes: ["/live"] },
  { id: "ads", flag: "VITE_FEATURE_ADS", routes: ["/ads", "/admin/ads"] },
  // Doctors' and suppliers' storefronts with their A/B experiments; the supply
  // marketplace of clinics (/shop, /cart) belongs to the core.
  { id: "storefronts", flag: "VITE_FEATURE_STOREFRONTS", routes: ["/storefronts", "/p"] },
];

export function isFeatureOn(f: FeatureArea, flags: ModuleFlags = currentModuleFlags()): boolean {
  const v = flags[f.flag];
  return !(v === false || v === "off" || v === "false" || v === "0");
}

/** The optional area that owns a path, if any. */
export function featureForPath(pathname: string): FeatureArea | undefined {
  return FEATURES.find((f) => f.routes.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
}

/** False when the path belongs to an optional area switched off. */
export function isPathAvailable(
  pathname: string,
  flags: ModuleFlags = currentModuleFlags(),
): boolean {
  const f = featureForPath(pathname);
  return !f || isFeatureOn(f, flags);
}
