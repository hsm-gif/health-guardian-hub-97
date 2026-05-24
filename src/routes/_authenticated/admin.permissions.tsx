import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, X, Lock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/permissions")({
  component: PermissionsMatrixPage,
  head: () => ({
    meta: [
      { title: "Matrice des permissions par rôle" },
      {
        name: "description",
        content:
          "Vue d'ensemble RGPD des accès aux données médicales par rôle utilisateur.",
      },
    ],
  }),
});

type Cell = "yes" | "no" | "own" | "confidential";

const ROLES = [
  { key: "platform_admin", label: "Admin plateforme" },
  { key: "clinic_admin", label: "Admin clinique" },
  { key: "doctor", label: "Médecin" },
  { key: "assistant", label: "Réception / Assistant" },
  { key: "lab_technician", label: "Technicien labo" },
  { key: "supplier", label: "Fournisseur" },
  { key: "patient", label: "Patient" },
] as const;

type RoleKey = (typeof ROLES)[number]["key"];

const RESOURCES: { resource: string; perms: Record<RoleKey, Cell> }[] = [
  {
    resource: "Dossier patient (lecture)",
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
    resource: "Diagnostic / Symptômes",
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
    resource: "Notes confidentielles médecin",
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
    resource: "Ordonnances",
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
    resource: "Rendez-vous",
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
    resource: "Facturation / Paiements",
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
    resource: "Résultats laboratoire",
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
    resource: "Imagerie DICOM",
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
    resource: "Stock / Inventaire clinique",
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
    resource: "Catalogue boutique",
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
    resource: "Journal d'audit médical",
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
    resource: "Gestion utilisateurs / rôles",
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
  if (value === "yes")
    return <Check className="h-4 w-4 mx-auto text-green-600" aria-label="Autorisé" />;
  if (value === "no")
    return <X className="h-4 w-4 mx-auto text-muted-foreground/40" aria-label="Refusé" />;
  if (value === "own")
    return (
      <Badge variant="outline" className="text-[10px] py-0 px-1.5">
        Soi
      </Badge>
    );
  return (
    <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-amber-500 text-amber-700">
      <Lock className="h-2.5 w-2.5 mr-0.5" />
      Créateur
    </Badge>
  );
}

function PermissionsMatrixPage() {
  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Matrice des permissions</h1>
        <p className="text-muted-foreground mt-1">
          Cloisonnement des données médicales par rôle. Application combinée des
          règles RLS PostgreSQL et des contrôles UI.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Accès par ressource</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 px-2 font-medium">Ressource</th>
                {ROLES.map((r) => (
                  <th key={r.key} className="text-center py-2 px-2 font-medium text-xs">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RESOURCES.map((row) => (
                <tr key={row.resource} className="border-b last:border-0">
                  <td className="py-2 px-2 font-medium">{row.resource}</td>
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
          <CardTitle>Légende</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-600" />
            <span>Accès complet à la ressource</span>
          </div>
          <div className="flex items-center gap-2">
            <X className="h-4 w-4 text-muted-foreground/40" />
            <span>Aucun accès</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] py-0 px-1.5">
              Soi
            </Badge>
            <span>Accès uniquement à ses propres données</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-amber-500 text-amber-700">
              <Lock className="h-2.5 w-2.5 mr-0.5" />
              Créateur
            </Badge>
            <span>Visible seulement par l'utilisateur qui a créé la donnée</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Conformité RGPD</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            Chaque accès aux données médicales sensibles est journalisé dans le{" "}
            <a href="/clinic/medical-audit" className="text-primary underline">
              journal d'audit médical
            </a>{" "}
            (append-only).
          </p>
          <p>
            Les notes confidentielles du médecin sont protégées par RLS PostgreSQL :
            seul le médecin qui a créé la visite peut les lire ou les modifier.
          </p>
          <p>
            Déconnexion automatique après 15 minutes d'inactivité avec
            avertissement à T-60s.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
