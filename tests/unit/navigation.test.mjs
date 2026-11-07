// Access rules & menus (src/lib/navigation.ts): every menu link must be
// reachable by the role that sees it, and no redirect may loop.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const nav = await loadTs("src/lib/navigation.ts", ["lucide-react"]);

const routes = readdirSync(join(ROOT, "src/routes/_authenticated")).map(
  (f) =>
    "/" +
    f
      .replace(/\.tsx$/, "")
      .replace(/_\./g, ".")
      .replace(/\.index$/, "")
      .replace(/\$[a-z]+/gi, "x")
      .split(".")
      .join("/"),
);

const ok = {
  mustChangePassword: false,
  verificationStatus: "verified",
  accountStatus: "active",
  mfaState: "ok",
};
const personas = {
  patient: ["patient"],
  doctor: ["doctor"],
  clinic_admin: ["clinic_admin", "doctor"],
  lab: ["lab_technician"],
  supplier: ["supplier"],
  platform_admin: ["platform_admin"],
  assistant: ["assistant"],
  assistant_patient: ["assistant", "patient"],
  nurse: ["nurse"],
  pharmacist: ["pharmacist"],
};

for (const [name, roles] of Object.entries(personas)) {
  const state = { ...ok, primaryRole: roles[0] };
  const home = nav.getRoleHome(roles);
  check(`${name}: home ${home} is allowed`, !nav.resolveRedirect(home, roles, state));
  const items = [...nav.getNavSections(roles).flatMap((s) => s.items), ...nav.getMobileTabs(roles)];
  const dead = items.filter((it) => nav.resolveRedirect(it.to, roles, state)).map((it) => it.to);
  check(
    `${name}: all ${items.length} menu links reachable${dead.length ? ` (dead: ${dead})` : ""}`,
    !dead.length,
  );
  const loops = routes.filter((r) => {
    const to = nav.resolveRedirect(r, roles, state);
    return to && nav.resolveRedirect(to, roles, state);
  });
  check(`${name}: no redirect loops${loops.length ? ` (${loops})` : ""}`, !loops.length);
}

const as = (role, extra = {}) => ({ ...ok, primaryRole: role, ...extra });
check(
  "patient cannot open /patients",
  nav.resolveRedirect("/patients", ["patient"], as("patient")) === "/patient",
);
check(
  "doctor cannot open clinic admin pages",
  nav.resolveRedirect("/clinic/staff", ["doctor"], as("doctor")) === "/dashboard",
);
check(
  "doctor cannot open /admin",
  nav.resolveRedirect("/admin/kpi", ["doctor"], as("doctor")) === "/dashboard",
);
check("doctor can open /admin/blog", !nav.resolveRedirect("/admin/blog", ["doctor"], as("doctor")));
check(
  "pro without MFA goes to /security",
  nav.resolveRedirect(
    "/lab",
    ["lab_technician"],
    as("lab_technician", { mfaState: "needs_enrollment" }),
  ) === "/security",
);
check(
  "MFA enrollment page reachable for lab",
  !nav.resolveRedirect(
    "/security",
    ["lab_technician"],
    as("lab_technician", { mfaState: "needs_enrollment" }),
  ),
);
check(
  "unverified doctor goes to /verification",
  nav.resolveRedirect("/dashboard", ["doctor"], as("doctor", { verificationStatus: "pending" })) ===
    "/verification",
);
check(
  "frozen pro goes to /account/frozen",
  nav.resolveRedirect("/patients", ["doctor"], as("doctor", { accountStatus: "frozen" })) ===
    "/account/frozen",
);
check(
  "pro is sent away from patient portal",
  nav.resolveRedirect("/patient/results", ["clinic_admin"], as("clinic_admin")) === "/dashboard",
);
check(
  "matchesPath is segment-aware",
  nav.matchesPath("/patient/results", "/patient") && !nav.matchesPath("/patients", "/patient"),
);

// Secretary (É5 / 3.6): agenda and queue, never a medical page.
const sec = { ...ok, primaryRole: "assistant" };
for (const path of [
  "/patients",
  "/patients/x",
  "/appointments",
  "/dashboard",
  "/lab/samples",
  "/teleconsultations",
  "/clinic/medical-audit",
]) {
  check(
    `assistant: ${path} redirected`,
    nav.resolveRedirect(path, ["assistant"], sec) === "/secretariat",
  );
}
check(
  "assistant: MFA required like other professionals",
  nav.resolveRedirect("/secretariat", ["assistant"], { ...sec, mfaState: "needs_enrollment" }) ===
    "/security",
);
check(
  "assistant + patient keeps the patient portal",
  nav.resolveRedirect("/patient", ["assistant", "patient"], sec) === null,
);

// Nurse and pharmacist (secret médical): prescriptions only, never the record.
for (const [role, home] of [
  ["nurse", "/ordonnances"],
  ["pharmacist", "/pharmacy"],
]) {
  const st = { ...ok, primaryRole: role };
  for (const path of ["/patients", "/patients/x", "/appointments", "/lab/samples"]) {
    check(`${role}: ${path} redirected to ${home}`, nav.resolveRedirect(path, [role], st) === home);
  }
}
check(
  "pharmacist: unverified account sent to /verification",
  nav.resolveRedirect("/pharmacy", ["pharmacist"], {
    ...ok,
    primaryRole: "pharmacist",
    verificationStatus: "pending",
  }) === "/verification",
);
check(
  "pharmacist: MFA required like other professionals",
  nav.resolveRedirect("/pharmacy", ["pharmacist"], {
    ...ok,
    primaryRole: "pharmacist",
    mfaState: "needs_enrollment",
  }) === "/security",
);

// Biologist (laboratoire L2): a lab role of its own, with the lab space.
check("biologist: home is the lab", nav.getRoleHome(["lab_biologist"]) === "/lab");
check(
  "biologist: lab pages open, medical record closed",
  nav.resolveRedirect("/lab/analyzers", ["lab_biologist"], {
    ...ok,
    primaryRole: "lab_biologist",
  }) === null &&
    nav.resolveRedirect("/patients", ["lab_biologist"], { ...ok, primaryRole: "lab_biologist" }) ===
      "/lab",
);

// Optional areas (P6 / R1): on by default, switched off by VITE_FEATURE_<AREA>=off.
const off = {
  VITE_FEATURE_SOCIAL: "off",
  VITE_FEATURE_ADS: "off",
  VITE_FEATURE_STOREFRONTS: "off",
};
const doc = as("doctor");
check("areas on by default: /social opens", !nav.resolveRedirect("/social", ["doctor"], doc, {}));
check(
  "area off: /social and /admin/ads lead home",
  nav.resolveRedirect("/social/groups", ["doctor"], doc, off) === "/dashboard" &&
    nav.resolveRedirect(
      "/admin/ads",
      ["platform_admin"],
      { ...ok, primaryRole: "platform_admin" },
      off,
    ) === "/admin",
);
check(
  "area off: storefronts closed, clinic shop kept",
  nav.resolveRedirect("/storefronts", ["doctor"], doc, off) === "/dashboard" &&
    !nav.resolveRedirect("/shop", ["doctor"], doc, off),
);
check(
  "social off: home without role is /profile",
  nav.getRoleHome([], off) === "/profile" && nav.getRoleHome([], {}) === "/social",
);
for (const roles of [["doctor"], ["platform_admin"], ["patient"], []]) {
  const shown = [
    ...nav.getNavSections(roles, off).flatMap((s) => s.items),
    ...nav.getMobileTabs(roles, off),
  ].map((i) => i.to);
  check(
    `${roles.join("+") || "no role"}: no menu entry of a disabled area`,
    !shown.some((p) => /^\/(social|ads|admin\/ads|storefronts)(\/|$)/.test(p)),
  );
  check(
    `${roles.join("+") || "no role"}: no empty menu section`,
    nav.getNavSections(roles, off).every((s) => s.items.length > 0),
  );
}

done();
