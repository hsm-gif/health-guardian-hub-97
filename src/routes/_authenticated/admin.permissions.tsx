import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/permissions")({
  component: PermissionsMatrixPage,
  head: () => ({
    meta: [
      { title: "Matrice des permissions par rôle" },
      {
        name: "description",
        content: "Vue d'ensemble RGPD des accès aux données médicales par rôle utilisateur.",
      },
    ],
  }),
});

type Cell = "yes" | "no" | "own" | "confidential";

const ROLES = [
  { key: "platform_admin", label: "role_platform_admin" },
  { key: "clinic_admin", label: "role_clinic_admin" },
  { key: "doctor", label: "doctor" },
  { key: "assistant", label: "perm_role_assistant" },
  { key: "lab_technician", label: "perm_role_lab" },
  { key: "supplier", label: "supplier" },
  { key: "patient", label: "dash_patient" },
] as const;

type RoleKey = (typeof ROLES)[number]["key"];

const RESOURCES: { resource: string; perms: Record<RoleKey, Cell> }[] = [
  {
    resource: "perm_res_record",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      // Secretary: agenda only, never the record (secretary_role migration).
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_diagnosis",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_confidential",
    perms: {
      platform_admin: "no",
      clinic_admin: "no",
      doctor: "confidential",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "no",
    },
  },
  {
    resource: "prescriptions",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "appointments",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "yes",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_billing",
    perms: {
      platform_admin: "yes",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "yes",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_lab",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "no",
      lab_technician: "yes",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_dicom",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "yes",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "own",
    },
  },
  {
    resource: "perm_res_stock",
    perms: {
      platform_admin: "no",
      clinic_admin: "yes",
      doctor: "no",
      assistant: "yes",
      lab_technician: "no",
      supplier: "no",
      patient: "no",
    },
  },
  {
    resource: "perm_res_shop",
    perms: {
      platform_admin: "yes",
      clinic_admin: "no",
      doctor: "no",
      assistant: "no",
      lab_technician: "no",
      supplier: "yes",
      patient: "no",
    },
  },
  {
    resource: "perm_res_audit",
    perms: {
      platform_admin: "yes",
      clinic_admin: "yes",
      doctor: "no",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "no",
    },
  },
  {
    resource: "perm_res_users",
    perms: {
      platform_admin: "yes",
      clinic_admin: "yes",
      doctor: "no",
      assistant: "no",
      lab_technician: "no",
      supplier: "no",
      patient: "no",
    },
  },
];

function CellIcon({ value }: { value: Cell }) {
  const { t } = useI18n();
  if (value === "yes")
    return <Check className="h-4 w-4 mx-auto text-success" aria-label={t("perm_allowed")} />;
  if (value === "no")
    return (
      <X className="h-4 w-4 mx-auto text-muted-foreground/40" aria-label={t("status_rejected")} />
    );
  if (value === "own")
    return (
      <Badge variant="outline" className="text-[10px] py-0 px-1.5">
        {t("perm_self")}
      </Badge>
    );
  return (
    <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-warning text-warning-ink">
      <Lock className="h-2.5 w-2.5 me-0.5" />
      {t("perm_creator")}
    </Badge>
  );
}

function PermissionsMatrixPage() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("perm_title")}</h1>
        <p className="text-muted-foreground mt-1">{t("perm_desc")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("perm_by_resource")}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-start py-2 px-2 font-medium">{t("perm_resource")}</th>
                {ROLES.map((r) => (
                  <th key={r.key} className="text-center py-2 px-2 font-medium text-xs">
                    {t(r.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RESOURCES.map((row) => (
                <tr key={row.resource} className="border-b last:border-0">
                  <td className="py-2 px-2 font-medium">{t(row.resource)}</td>
                  {ROLES.map((r) => (
                    <td key={r.key} className="py-2 px-2 text-center">
                      <CellIcon value={row.perms[r.key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("perm_legend")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-success" />
            <span>{t("perm_full")}</span>
          </div>
          <div className="flex items-center gap-2">
            <X className="h-4 w-4 text-muted-foreground/40" />
            <span>{t("perm_no_access")}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] py-0 px-1.5">
              {t("perm_self")}
            </Badge>
            <span>{t("perm_own")}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="text-[10px] py-0 px-1.5 border-warning text-warning-ink"
            >
              <Lock className="h-2.5 w-2.5 me-0.5" />
              {t("perm_creator")}
            </Badge>
            <span>{t("perm_creator_only")}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("perm_compliance")}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            {t("perm_audit_intro")}{" "}
            <a href="/clinic/medical-audit" className="text-primary underline">
              {t("perm_audit_link")}
            </a>{" "}
            {t("perm_append_only")}
          </p>
          <p>{t("perm_confidential_rls")}</p>
          <p>{t("perm_idle_logout")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
