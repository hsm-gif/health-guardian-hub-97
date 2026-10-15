// Who may invite whom (É5 / 3.7, decided by the product owner). Pure, shared
// by the server check and the UI, tested in tests/unit/invitations.test.mjs.

export const INVITE_ROLES = [
  "clinic_admin",
  "lab_technician",
  "pharmacist",
  "nurse",
  "clinic_staff",
  "assistant",
] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

/** Roles that join a clinic: the invitation needs the clinic. */
export const CLINIC_ROLES: readonly InviteRole[] = ["nurse", "clinic_staff"];

export type Inviter = {
  isPlatformAdmin: boolean;
  isDoctor: boolean;
  /** Owner, super_admin or admin of the clinic of the invitation. */
  administersClinic: boolean;
};

export function canInvite(inviter: Inviter, role: InviteRole): boolean {
  switch (role) {
    case "clinic_admin":
    case "lab_technician":
    case "pharmacist":
      return inviter.isPlatformAdmin;
    case "nurse":
    case "clinic_staff":
      return inviter.administersClinic;
    case "assistant":
      return inviter.isDoctor;
  }
}

/** Roles an inviter can choose from, in the order shown in the UI. */
export function invitableRoles(
  inviter: Omit<Inviter, "administersClinic">,
  administersAClinic: boolean,
) {
  return INVITE_ROLES.filter((r) =>
    canInvite({ ...inviter, administersClinic: administersAClinic }, r),
  );
}
