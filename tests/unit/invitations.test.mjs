// Invitations (É5 / 3.7): who may invite whom, as decided by the product owner.
import { loadTs, check, done } from "./load-ts.mjs";

const { canInvite, invitableRoles } = await loadTs("src/lib/invitation-rules.ts");

const nobody = { isPlatformAdmin: false, isDoctor: false, administersClinic: false };
const admin = { ...nobody, isPlatformAdmin: true };
const doctor = { ...nobody, isDoctor: true };
const clinicAdmin = { ...nobody, administersClinic: true };

for (const r of ["clinic_admin", "lab_technician", "pharmacist"]) {
  check(`platform admin invites ${r}`, canInvite(admin, r));
  check(`doctor cannot invite ${r}`, !canInvite(doctor, r));
  check(`clinic admin cannot invite ${r}`, !canInvite(clinicAdmin, r));
}
for (const r of ["nurse", "clinic_staff"]) {
  check(`clinic admin invites ${r}`, canInvite(clinicAdmin, r));
  check(`platform admin alone cannot invite ${r} into a clinic`, !canInvite(admin, r));
}
check("doctor invites a secretary", canInvite(doctor, "assistant"));
check("clinic admin cannot invite a secretary", !canInvite(clinicAdmin, "assistant"));
check("nobody invites nothing", invitableRoles(nobody, false).length === 0);
check(
  "doctor owning a clinic: secretary, nurse, staff",
  invitableRoles({ isPlatformAdmin: false, isDoctor: true }, true).join() ===
    "nurse,clinic_staff,assistant",
);

done();
