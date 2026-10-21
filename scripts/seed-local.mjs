#!/usr/bin/env node
// Test data for a LOCAL Supabase (supabase start): one account per role and
// enough data to try the directory, slots, secretariat, "Mes données", the
// waitlist and the AI switch. Refuses to run against anything but localhost.
//
//   node scripts/seed-local.mjs            (reads `npx supabase status -o env`)
//
// Every account uses the password printed at the end. Professionals (doctor,
// secretary, lab, admin) set up their two-factor authentication on first login.
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { loadTs } from "../tests/unit/load-ts.mjs";

const PASSWORD = "Medilink-Test-2026!";

function localEnv() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  }
  const out = execSync("npx --yes supabase status -o env", { encoding: "utf8" });
  const get = (k) => out.match(new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m"))?.[1];
  return { url: get("API_URL"), key: get("SERVICE_ROLE_KEY") };
}

const { url, key } = localEnv();
if (!url || !key)
  throw new Error("Supabase local introuvable : lancez d'abord `npx supabase start`.");
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  throw new Error(`Refus : ${url} n'est pas une base locale.`);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what} : ${error.message}`);
  return data;
};

async function user(email, fullName, roles, profile = {}) {
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let u = list?.users.find((x) => x.email === email);
  if (!u) {
    u = must(
      await db.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      }),
      `compte ${email}`,
    ).user;
  }
  for (const role of roles) {
    must(
      await db.from("user_roles").upsert({ user_id: u.id, role }, { onConflict: "user_id,role" }),
      `rôle ${role}`,
    );
  }
  must(
    await db
      .from("profiles")
      .update({ full_name: fullName, account_status: "active", ...profile })
      .eq("id", u.id),
    `profil ${email}`,
  );
  return u.id;
}

const commune = async (wilaya, name) =>
  must(
    await db.from("communes").select("id").eq("wilaya_code", wilaya).eq("name", name).maybeSingle(),
    "commune",
  )?.id ?? null;

// ---------- Accounts ----------
const admin = await user("admin@medilink.test", "Admin MediLink", ["platform_admin"]);
const doctor = await user("docteur@medilink.test", "Dr Amina Benali", ["doctor"], {
  verification_status: "verified",
  verified_badge: true,
  specialty: "Médecine générale",
  specialties: ["Médecine générale", "Pédiatrie"],
  languages: ["Arabe", "Français", "Kabyle"],
  phone: "0550000001",
  country: "DZ",
  wilaya_code: "16",
  commune_id: await commune("16", "Bab El Oued"),
  city: "Alger",
  clinic_name: "Cabinet Benali",
  clinic_address: "12 rue Larbi Ben M'hidi, Alger",
});
const doctor2 = await user("docteur2@medilink.test", "Dr Karim Haddad", ["doctor"], {
  verification_status: "verified",
  specialty: "Cardiologie",
  languages: ["Arabe", "Anglais"],
  country: "DZ",
  wilaya_code: "31",
  city: "Oran",
  clinic_name: "Cabinet cardiologique d'Oran",
});
const secretary = await user("secretaire@medilink.test", "Sara Meziane", [], {
  phone: "0550000002",
});
const patientUser = await user("patient@medilink.test", "Yacine Larbi", ["patient"], {
  phone: "0661234567",
  country: "DZ",
  wilaya_code: "16",
});
const lab = await user("labo@medilink.test", "Labo Central", ["lab_technician"]);
const biologist = await user("biologiste@medilink.test", "Dr Leila Mansouri", ["lab_biologist"]);
void admin;

// ---------- Laboratory (docs/LABORATOIRE-PLAN.md): one lab, its technician
// and its biologist. The catalogue is imported from /lab/tests (button
// « Importer le catalogue de départ »), which is part of the test.
let labClinic = must(
  await db.from("clinics").select("id").eq("owner_id", lab).maybeSingle(),
  "laboratoire",
);
if (!labClinic) {
  labClinic = must(
    await db
      .from("clinics")
      .insert({
        owner_id: lab,
        name: "Laboratoire Central d'Alger",
        slug: "laboratoire-central-alger",
        city: "Alger",
        wilaya_code: "16",
      })
      .select("id")
      .single(),
    "laboratoire",
  );
}
// The owner (technician) is added as super_admin by a trigger; the biologist
// joins as staff.
must(
  await db
    .from("clinic_members")
    .upsert(
      { clinic_id: labClinic.id, user_id: biologist, role: "staff" },
      { onConflict: "clinic_id,user_id" },
    ),
  "biologiste du laboratoire",
);
// Starting catalogue (parameters and panels), as with the /lab/tests import
// button: only what the lab does not have yet is added.
const { importCatalog } = await loadTs("src/lib/lab/catalog-import.ts");
const catalog = await importCatalog(db, labClinic.id);
if (catalog.error) throw new Error(`catalogue du laboratoire : ${catalog.error}`);

// ---------- Doctor 1: clinic, hours, reasons ----------
let clinic = must(
  await db.from("clinics").select("id").eq("owner_id", doctor).maybeSingle(),
  "clinique",
);
if (!clinic) {
  clinic = must(
    await db
      .from("clinics")
      .insert({
        owner_id: doctor,
        name: "Cabinet Benali",
        slug: "cabinet-benali",
        city: "Alger",
        wilaya_code: "16",
      })
      .select("id")
      .single(),
    "clinique",
  );
}
must(await db.from("doctor_availability").delete().eq("doctor_id", doctor), "horaires");
must(
  await db.from("doctor_availability").insert(
    [6, 0, 1, 2, 3, 4].flatMap((weekday) => [
      { doctor_id: doctor, weekday, start_time: "09:00", end_time: "12:00", slot_minutes: 20 },
      { doctor_id: doctor, weekday, start_time: "14:00", end_time: "16:00", slot_minutes: 20 },
    ]),
  ),
  "horaires",
);
must(await db.from("consultation_reasons").delete().eq("doctor_id", doctor), "motifs");
must(
  await db.from("consultation_reasons").insert([
    {
      doctor_id: doctor,
      label: "Première consultation",
      label_ar: "استشارة أولى",
      duration_minutes: 40,
      sort_order: 0,
    },
    { doctor_id: doctor, label: "Suivi", label_ar: "متابعة", duration_minutes: 20, sort_order: 10 },
    {
      doctor_id: doctor,
      label: "Certificat médical",
      label_ar: "شهادة طبية",
      duration_minutes: 20,
      sort_order: 20,
    },
  ]),
  "motifs",
);

// ---------- Secretary delegated by doctor 1 ----------
must(
  await db
    .from("user_roles")
    .upsert({ user_id: secretary, role: "assistant" }, { onConflict: "user_id,role" }),
  "rôle secrétaire",
);
const member = must(
  await db
    .from("clinic_members")
    .upsert(
      { clinic_id: clinic.id, user_id: secretary, role: "staff" },
      { onConflict: "clinic_id,user_id" },
    )
    .select("id")
    .single(),
  "membre",
);
must(
  await db
    .from("doctor_assistants")
    .upsert(
      { doctor_id: doctor, assistant_id: secretary, added_clinic_member_ids: [member.id] },
      { onConflict: "doctor_id,assistant_id" },
    ),
  "délégation",
);

// ---------- Patient record, history and appointments ----------
let patient = must(
  await db
    .from("patients")
    .select("id")
    .eq("doctor_id", doctor)
    .eq("user_id", patientUser)
    .maybeSingle(),
  "patient",
);
if (!patient) {
  patient = must(
    await db
      .from("patients")
      .insert({
        doctor_id: doctor,
        user_id: patientUser,
        full_name: "Yacine Larbi",
        phone: "0661234567",
        gender: "male",
        date_of_birth: "1988-04-12",
        allergies: "Pénicilline",
        blood_type: "A+",
      })
      .select("id")
      .single(),
    "dossier patient",
  );
  const visit = must(
    await db
      .from("visits")
      .insert({
        doctor_id: doctor,
        patient_id: patient.id,
        visit_date: new Date(Date.now() - 20 * 86_400_000).toISOString(),
        symptoms: "Toux, fièvre 38,5",
        diagnosis: "Bronchite aiguë",
      })
      .select("id")
      .single(),
    "consultation",
  );
  must(
    await db.from("prescriptions").insert({
      doctor_id: doctor,
      patient_id: patient.id,
      visit_id: visit.id,
      medication: "Azithromycine 500 mg",
      dosage: "1 cp",
      frequency: "1 fois par jour",
      duration: "3 jours",
    }),
    "ordonnance",
  );
}

// ---------- Nurse (clinic of doctor 1) and verified pharmacist ----------
const nurse = await user("infirmiere@medilink.test", "Nadia Ferhat", ["nurse"], {
  phone: "0550000003",
});
must(
  await db
    .from("clinic_members")
    .upsert(
      { clinic_id: clinic.id, user_id: nurse, role: "staff" },
      { onConflict: "clinic_id,user_id" },
    ),
  "infirmière",
);
await user("pharmacien@medilink.test", "Pharmacie Centrale d'Alger", ["pharmacist"], {
  verification_status: "verified",
  verified_badge: true,
  clinic_name: "Pharmacie Centrale d'Alger",
  wilaya_code: "16",
  country: "DZ",
});

// A two-line ordonnance, signed, with a known code to scan: RX-DEMO-1.
const lines = must(
  await db
    .from("prescriptions")
    .select("id, visit_id")
    .eq("patient_id", patient.id)
    .order("created_at"),
  "ordonnance",
);
if (lines.length === 1) {
  must(
    await db.from("prescriptions").insert({
      doctor_id: doctor,
      patient_id: patient.id,
      visit_id: lines[0].visit_id,
      medication: "Paracétamol 1 g",
      dosage: "1 cp",
      frequency: "3 fois par jour si fièvre",
      duration: "5 jours",
    }),
    "ordonnance",
  );
}
const toSign = must(
  await db.from("prescriptions").select("id").eq("patient_id", patient.id).order("created_at"),
  "ordonnance",
);
for (const [i, p] of toSign.entries()) {
  must(
    await db
      .from("prescriptions")
      .update({
        signed_at: new Date().toISOString(),
        qr_token: `RX-DEMO-${i + 1}`,
        revoked_at: null,
      })
      .eq("id", p.id),
    "signature",
  );
}

// The n-th next working day (Friday is the weekend), at a UTC hour (Algiers = UTC+1).
const at = (n, hourUtc) => {
  const d = new Date();
  for (let found = 0; found < n; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 5) found++;
  }
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
};
must(await db.from("appointments").delete().eq("doctor_id", doctor), "rendez-vous");
must(
  await db.from("appointments").insert([
    {
      doctor_id: doctor,
      patient_id: patient.id,
      patient_name: "Yacine Larbi",
      patient_phone: "0661234567",
      requested_at: at(1, 8),
      status: "approved",
      service_type: "clinic_visit",
      reason: "Suivi",
    },
    {
      doctor_id: doctor,
      patient_name: "Nadia Bouzid",
      patient_phone: "0770123456",
      requested_at: at(1, 9),
      status: "pending",
      service_type: "clinic_visit",
      reason: "Première consultation",
      duration_minutes: 40,
    },
    {
      doctor_id: doctor,
      patient_name: "Omar Saidi",
      patient_phone: "0555123456",
      requested_at: at(2, 9),
      status: "approved",
      service_type: "clinic_visit",
    },
  ]),
  "rendez-vous",
);
must(await db.from("waitlist_entries").delete().eq("doctor_id", doctor), "liste d'attente");
must(
  await db.from("waitlist_entries").insert({
    doctor_id: doctor,
    patient_name: "Leila Hamdi",
    patient_phone: "0661987654",
    reason: "Disponible n'importe quand",
  }),
  "liste d'attente",
);
void doctor2;

console.log(`
Données de test prêtes (${url}).
Mot de passe de tous les comptes : ${PASSWORD}

  admin@medilink.test       administrateur plateforme
  docteur@medilink.test     médecin vérifié, Alger, horaires et motifs, 3 rendez-vous, 1 patient
  docteur2@medilink.test    médecin, Oran, sans horaires (horaires par défaut)
  secretaire@medilink.test  secrétaire du Dr Benali
  patient@medilink.test     patient lié au dossier de Yacine Larbi
  labo@medilink.test        technicien du Laboratoire Central d'Alger (catalogue de départ importé)
  biologiste@medilink.test  biologiste du même laboratoire (validation, signature)
  infirmiere@medilink.test  infirmière du cabinet Benali (ordonnances à imprimer)
  pharmacien@medilink.test  pharmacien vérifié ; ordonnance à scanner : code RX-DEMO-1

Les comptes professionnels configurent la double authentification à la première connexion.
Liste d'attente : annulez le rendez-vous de Nadia Bouzid pour déclencher une offre.
E-mails envoyés par l'application : http://127.0.0.1:54324
`);
