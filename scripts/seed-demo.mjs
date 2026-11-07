#!/usr/bin/env node
// Demonstration data for a LOCAL Supabase, on top of `npm run db:seed`:
// 10 accounts of each kind (doctor, secretary, nurse, patient, pharmacist,
// lab technician, biologist, supplier, clinic manager), their clinics and
// labs, patient records, appointments, and a living social network (posts,
// comments, reactions, follows, groups, direct conversations, blog articles).
// Also creates the project owner's administrator account.
//
//   npm run db:seed:demo
//
// Refuses to run against anything but localhost. Re-running it is safe:
// accounts are reused, and the demo content of demo accounts is replaced.
// Everything here is fictitious; the health advice in posts is general and
// not medical content to rely on.
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { loadTs } from "../tests/unit/load-ts.mjs";

const PASSWORD = "Medilink-Test-2026!";
const OWNER_EMAIL = "porteur@medilink.test";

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
  throw new Error("Supabase local introuvable : lancez d'abord `npm run db:start`.");
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  throw new Error(`Refus : ${url} n'est pas une base locale.`);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what} : ${error.message}`);
  return data;
};
const pick = (list, i) => list[i % list.length];
const daysAgo = (d, h = 0) => new Date(Date.now() - d * 86_400_000 - h * 3_600_000).toISOString();

// ---------- Accounts ----------
const existing = new Map();
for (let page = 1; ; page++) {
  const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  for (const u of data?.users ?? []) existing.set(u.email, u.id);
  if ((data?.users ?? []).length < 1000) break;
}

async function user(email, fullName, roles, profile = {}) {
  let id = existing.get(email);
  if (!id) {
    id = must(
      await db.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      }),
      `compte ${email}`,
    ).user.id;
    existing.set(email, id);
  }
  if (roles.length) {
    must(
      await db.from("user_roles").upsert(
        roles.map((role) => ({ user_id: id, role })),
        { onConflict: "user_id,role" },
      ),
      `rôles ${email}`,
    );
  }
  must(
    await db
      .from("profiles")
      .update({ full_name: fullName, account_status: "active", country: "DZ", ...profile })
      .eq("id", id),
    `profil ${email}`,
  );
  return id;
}

const FIRST_F = [
  "Amina",
  "Lynda",
  "Sabrina",
  "Imane",
  "Kahina",
  "Meriem",
  "Nesrine",
  "Yasmine",
  "Samia",
  "Souad",
  "Rania",
  "Houria",
  "Lamia",
  "Feriel",
  "Wafa",
];
const FIRST_M = [
  "Karim",
  "Yacine",
  "Mourad",
  "Sofiane",
  "Rachid",
  "Nabil",
  "Amine",
  "Walid",
  "Hichem",
  "Fares",
  "Djamel",
  "Bilal",
  "Riad",
  "Samir",
  "Anis",
];
const LAST = [
  "Benali",
  "Haddad",
  "Mansouri",
  "Boudiaf",
  "Belkacem",
  "Cherif",
  "Ziani",
  "Saadi",
  "Hamidi",
  "Brahimi",
  "Toumi",
  "Khelifi",
  "Amrani",
  "Bouzid",
  "Ouali",
  "Djebbar",
  "Rahmani",
  "Meziane",
  "Ferhat",
  "Larbi",
];
const PLACES = [
  ["16", "Alger"],
  ["31", "Oran"],
  ["25", "Constantine"],
  ["09", "Blida"],
  ["06", "Béjaïa"],
  ["15", "Tizi Ouzou"],
  ["19", "Sétif"],
  ["23", "Annaba"],
  ["13", "Tlemcen"],
  ["30", "Ouargla"],
];
const SPECIALTIES = [
  "Médecine générale",
  "Pédiatrie",
  "Cardiologie",
  "Gynécologie",
  "Dermatologie",
  "Endocrinologie",
  "Pneumologie",
  "ORL",
  "Ophtalmologie",
  "Rhumatologie",
];
const LANGS = [
  ["Arabe", "Français"],
  ["Arabe", "Français", "Kabyle"],
  ["Arabe", "Anglais"],
  ["Arabe", "Français", "Anglais"],
];

// n-th person of a list, alternating women and men, names never repeated together.
const person = (n, offset = 0) => {
  const k = n + offset;
  const first = k % 2 ? pick(FIRST_M, k * 7) : pick(FIRST_F, k * 5);
  return `${first} ${pick(LAST, k * 3 + 1)}`;
};
const two = (i) => String(i + 1).padStart(2, "0");
const phone = (prefix, i) => `0${prefix}${String(1000000 + i * 7919).slice(-7)}0`.slice(0, 10);

const commune = async (wilaya, name) =>
  must(
    await db.from("communes").select("id").eq("wilaya_code", wilaya).eq("name", name).maybeSingle(),
    "commune",
  )?.id ?? null;

async function ownClinic(owner, name, slug, wilaya, city, extra = {}) {
  const found = must(
    await db.from("clinics").select("id").eq("owner_id", owner).maybeSingle(),
    "clinique",
  );
  if (found) return found.id;
  return must(
    await db
      .from("clinics")
      .insert({ owner_id: owner, name, slug, city, wilaya_code: wilaya, country: "DZ", ...extra })
      .select("id")
      .single(),
    `clinique ${name}`,
  ).id;
}
const staff = async (clinicId, userId) =>
  must(
    await db
      .from("clinic_members")
      .upsert(
        { clinic_id: clinicId, user_id: userId, role: "staff" },
        { onConflict: "clinic_id,user_id" },
      )
      .select("id")
      .single(),
    "membre de clinique",
  ).id;

console.log("Comptes…");
const owner = await user(OWNER_EMAIL, "Porteur du projet", ["platform_admin"]);

const doctors = [];
const doctorClinics = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[i];
  const name = `Dr ${person(i)}`;
  const id = await user(`demo-medecin-${two(i)}@medilink.test`, name, ["doctor"], {
    verification_status: i < 8 ? "verified" : "pending",
    verified_badge: i < 6,
    specialty: SPECIALTIES[i],
    specialties: [SPECIALTIES[i]],
    languages: pick(LANGS, i),
    phone: phone("55", i),
    wilaya_code: w,
    commune_id: await commune(w, city),
    city,
    clinic_name: `Cabinet ${name.replace("Dr ", "")}`,
    clinic_address: `${10 + i} boulevard de l'Indépendance, ${city}`,
    bio: `${SPECIALTIES[i]} à ${city}. Consultations sur rendez-vous.`,
  });
  doctors.push(id);
  doctorClinics.push(
    await ownClinic(id, `Cabinet ${name.replace("Dr ", "")}`, `demo-cabinet-${two(i)}`, w, city, {
      specialties: [SPECIALTIES[i]],
      address: `${10 + i} boulevard de l'Indépendance, ${city}`,
    }),
  );
}

// Hours and reasons for each doctor.
must(await db.from("doctor_availability").delete().in("doctor_id", doctors), "horaires");
must(
  await db.from("doctor_availability").insert(
    doctors.flatMap((doctor_id, i) =>
      [6, 0, 1, 2, 3, 4].flatMap((weekday) => [
        {
          doctor_id,
          weekday,
          start_time: "08:30",
          end_time: "12:00",
          slot_minutes: i % 2 ? 30 : 20,
        },
        {
          doctor_id,
          weekday,
          start_time: "14:00",
          end_time: "17:00",
          slot_minutes: i % 2 ? 30 : 20,
        },
      ]),
    ),
  ),
  "horaires",
);
must(await db.from("consultation_reasons").delete().in("doctor_id", doctors), "motifs");
must(
  await db.from("consultation_reasons").insert(
    doctors.flatMap((doctor_id) => [
      {
        doctor_id,
        label: "Première consultation",
        label_ar: "استشارة أولى",
        duration_minutes: 40,
        sort_order: 0,
      },
      { doctor_id, label: "Suivi", label_ar: "متابعة", duration_minutes: 20, sort_order: 10 },
      {
        doctor_id,
        label: "Certificat médical",
        label_ar: "شهادة طبية",
        duration_minutes: 20,
        sort_order: 20,
      },
    ]),
  ),
  "motifs",
);

const secretaries = [];
const nurses = [];
for (let i = 0; i < 10; i++) {
  const sec = await user(`demo-secretaire-${two(i)}@medilink.test`, person(i, 20), ["assistant"], {
    phone: phone("56", i),
    wilaya_code: PLACES[i][0],
    city: PLACES[i][1],
  });
  const memberId = await staff(doctorClinics[i], sec);
  must(
    await db
      .from("doctor_assistants")
      .upsert(
        { doctor_id: doctors[i], assistant_id: sec, added_clinic_member_ids: [memberId] },
        { onConflict: "doctor_id,assistant_id" },
      ),
    "délégation",
  );
  secretaries.push(sec);

  const nurse = await user(`demo-infirmiere-${two(i)}@medilink.test`, person(i, 40), ["nurse"], {
    phone: phone("57", i),
    wilaya_code: PLACES[i][0],
    city: PLACES[i][1],
  });
  await staff(doctorClinics[i], nurse);
  nurses.push(nurse);
}

const pharmacists = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[i];
  pharmacists.push(
    await user(
      `demo-pharmacien-${two(i)}@medilink.test`,
      `Pharmacie ${pick(LAST, i + 5)} — ${city}`,
      ["pharmacist"],
      {
        verification_status: "verified",
        verified_badge: i < 7,
        clinic_name: `Pharmacie ${pick(LAST, i + 5)}`,
        clinic_address: `${3 + i} rue Didouche Mourad, ${city}`,
        wilaya_code: w,
        city,
        phone: phone("58", i),
      },
    ),
  );
}

console.log("Laboratoires (catalogue de départ importé pour chacun)…");
const { importCatalog } = await loadTs("src/lib/lab/catalog-import.ts");
const labTechs = [];
const biologists = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[i];
  const tech = await user(`demo-labo-${two(i)}@medilink.test`, person(i, 60), ["lab_technician"], {
    wilaya_code: w,
    city,
    phone: phone("59", i),
  });
  const labId = await ownClinic(
    tech,
    `Laboratoire d'analyses de ${city}`,
    `demo-labo-${two(i)}`,
    w,
    city,
    {
      address: `${20 + i} avenue de l'ALN, ${city}`,
    },
  );
  const res = await importCatalog(db, labId);
  if (res.error) throw new Error(`catalogue du laboratoire ${city} : ${res.error}`);
  const bio = await user(
    `demo-biologiste-${two(i)}@medilink.test`,
    `Dr ${person(i, 80)}`,
    ["lab_biologist"],
    {
      wilaya_code: w,
      city,
    },
  );
  await staff(labId, bio);
  labTechs.push(tech);
  biologists.push(bio);
}

const managers = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[i];
  const id = await user(
    `demo-gestionnaire-${two(i)}@medilink.test`,
    person(i, 100),
    ["clinic_admin"],
    {
      wilaya_code: w,
      city,
      clinic_name: `Polyclinique El Amel ${city}`,
    },
  );
  await ownClinic(id, `Polyclinique El Amel ${city}`, `demo-polyclinique-${two(i)}`, w, city, {
    bio: "Polyclinique pluridisciplinaire : consultations, imagerie, petite chirurgie.",
    specialties: [SPECIALTIES[i], SPECIALTIES[(i + 3) % 10]],
  });
  managers.push(id);
}

const SUPPLY = [
  "Matériel médical",
  "Consommables",
  "Réactifs de laboratoire",
  "Mobilier médical",
  "Imagerie",
];
const suppliers = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[i];
  const name = `${pick(["Medi", "Santé", "Bio", "Pharma", "Clinic"], i)}${pick(["Equip", "Plus", "Sud", "Nord", "Dz"], i + 2)} ${city}`;
  const id = await user(`demo-fournisseur-${two(i)}@medilink.test`, name, ["supplier"], {
    wilaya_code: w,
    city,
  });
  const has = must(
    await db.from("suppliers").select("id").eq("owner_id", id).maybeSingle(),
    "fournisseur",
  );
  if (!has) {
    must(
      await db.from("suppliers").insert({
        owner_id: id,
        name,
        category: pick(SUPPLY, i),
        contact_name: person(i, 120),
        email: `demo-fournisseur-${two(i)}@medilink.test`,
        phone: phone("21", i),
        city,
      }),
      "fournisseur",
    );
  }
  suppliers.push(id);
}

const patients = [];
for (let i = 0; i < 10; i++) {
  const [w, city] = PLACES[(i + 3) % 10];
  patients.push(
    await user(`demo-patient-${two(i)}@medilink.test`, person(i, 140), ["patient"], {
      phone: phone("66", i),
      wilaya_code: w,
      city,
    }),
  );
}

// ---------- Patient records, history, prescriptions, appointments ----------
console.log("Dossiers patients et rendez-vous…");
const CASES = [
  [
    "Toux, fièvre 38,5",
    "Bronchite aiguë",
    "Azithromycine 500 mg",
    "1 cp",
    "1 fois par jour",
    "3 jours",
  ],
  [
    "Céphalées, fatigue",
    "Hypertension artérielle à confirmer",
    "Amlodipine 5 mg",
    "1 cp",
    "le matin",
    "30 jours",
  ],
  [
    "Douleurs abdominales",
    "Gastrite",
    "Oméprazole 20 mg",
    "1 gélule",
    "avant le petit-déjeuner",
    "28 jours",
  ],
  [
    "Mal de gorge",
    "Angine virale",
    "Paracétamol 1 g",
    "1 cp",
    "3 fois par jour si fièvre",
    "5 jours",
  ],
  [
    "Soif, amaigrissement",
    "Diabète de type 2 à explorer",
    "Metformine 500 mg",
    "1 cp",
    "2 fois par jour",
    "30 jours",
  ],
  [
    "Éruption cutanée",
    "Eczéma de contact",
    "Crème émolliente",
    "1 application",
    "2 fois par jour",
    "15 jours",
  ],
  [
    "Douleurs lombaires",
    "Lombalgie commune",
    "Ibuprofène 400 mg",
    "1 cp",
    "3 fois par jour au repas",
    "5 jours",
  ],
  [
    "Rhinorrhée, éternuements",
    "Rhinite allergique",
    "Desloratadine 5 mg",
    "1 cp",
    "1 fois par jour",
    "15 jours",
  ],
  [
    "Contrôle annuel",
    "Bilan de santé normal",
    "Vitamine D 1000 UI",
    "1 cp",
    "1 fois par jour",
    "60 jours",
  ],
  ["Palpitations", "Anxiété", "Exercices de respiration", "—", "matin et soir", "30 jours"],
];
const BLOOD = ["A+", "O+", "B+", "AB+", "O-", "A-"];
must(await db.from("appointments").delete().in("doctor_id", doctors), "rendez-vous");
const at = (n, hourUtc) => {
  const d = new Date();
  for (let found = 0; found < n;) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 5) found++;
  }
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
};
const appointments = [];
for (let i = 0; i < 10; i++) {
  const doctor = doctors[i];
  const patientUser = patients[i];
  const name = person(i, 140);
  let rec = must(
    await db
      .from("patients")
      .select("id")
      .eq("doctor_id", doctor)
      .eq("user_id", patientUser)
      .maybeSingle(),
    "dossier",
  );
  if (!rec) {
    rec = must(
      await db
        .from("patients")
        .insert({
          doctor_id: doctor,
          user_id: patientUser,
          full_name: name,
          phone: phone("66", i),
          gender: i % 2 ? "male" : "female",
          date_of_birth: `${1960 + i * 4}-0${(i % 9) + 1}-1${i % 9}`,
          blood_type: pick(BLOOD, i),
          allergies: i % 3 === 0 ? "Pénicilline" : null,
        })
        .select("id")
        .single(),
      "dossier",
    );
    const [symptoms, diagnosis, medication, dosage, frequency, duration] = CASES[i];
    const visit = must(
      await db
        .from("visits")
        .insert({
          doctor_id: doctor,
          patient_id: rec.id,
          visit_date: daysAgo(10 + i),
          symptoms,
          diagnosis,
        })
        .select("id")
        .single(),
      "consultation",
    );
    must(
      await db.from("prescriptions").insert({
        doctor_id: doctor,
        patient_id: rec.id,
        visit_id: visit.id,
        medication,
        dosage,
        frequency,
        duration,
        signed_at: daysAgo(10 + i),
        qr_token: `RX-DEMO-P${two(i)}`,
      }),
      "ordonnance",
    );
  }
  appointments.push(
    {
      doctor_id: doctor,
      patient_id: rec.id,
      patient_name: name,
      patient_phone: phone("66", i),
      requested_at: at(1 + (i % 3), 8 + (i % 4)),
      status: "approved",
      service_type: "clinic_visit",
      reason: "Suivi",
    },
    {
      doctor_id: doctor,
      patient_name: person(i, 160),
      patient_phone: phone("77", i),
      requested_at: at(2 + (i % 4), 9 + (i % 3)),
      status: "pending",
      service_type: "clinic_visit",
      reason: "Première consultation",
      duration_minutes: 40,
    },
  );
}
must(await db.from("appointments").insert(appointments), "rendez-vous");

// ---------- Social network ----------
console.log("Réseau social…");
const demoIds = [
  owner,
  ...doctors,
  ...secretaries,
  ...nurses,
  ...pharmacists,
  ...labTechs,
  ...biologists,
  ...managers,
  ...suppliers,
  ...patients,
];
const everyone = demoIds.slice(1);
// Previous demo content (comments and reactions go with their posts).
must(await db.from("social_groups").delete().in("created_by", demoIds), "groupes");
must(await db.from("social_posts").delete().in("author_id", demoIds), "publications");
must(await db.from("conversations").delete().in("created_by", demoIds), "conversations");
must(await db.from("blog_posts").delete().in("author_id", demoIds), "articles");

const POSTS = [
  [
    doctors,
    "Rappel de saison : la vaccination antigrippale est recommandée aux plus de 65 ans, aux femmes enceintes et aux malades chroniques. Parlez-en à votre médecin.",
    ["prevention", "grippe"],
  ],
  [
    doctors,
    "Ramadan et diabète : avant de jeûner, faites le point avec votre médecin sur votre traitement. Ne modifiez jamais vos doses seul.",
    ["diabete", "ramadan"],
  ],
  [
    patients,
    "Bonjour à tous, quelqu'un connaît un bon pédiatre à Blida qui reçoit le samedi ? Merci d'avance 🙏",
    ["pediatrie"],
  ],
  [
    doctors,
    "La chaleur arrive : buvez régulièrement, même sans soif, surtout les enfants et les personnes âgées. Évitez de sortir entre 12 h et 16 h.",
    ["canicule", "prevention"],
  ],
  [
    pharmacists,
    "Notre pharmacie est de garde ce week-end. Pensez à apporter votre ordonnance avec le code QR, la délivrance est plus rapide.",
    ["garde"],
  ],
  [
    patients,
    "J'ai pris mon rendez-vous en ligne hier soir et j'ai eu un rappel par SMS ce matin, très pratique !",
    ["temoignage"],
  ],
  [
    nurses,
    "Petit conseil pour les prises de sang : venez à jeun si c'est demandé, et buvez un verre d'eau, les veines sont plus faciles à trouver.",
    ["conseil"],
  ],
  [
    biologists,
    "Rappel : un résultat d'analyse s'interprète toujours avec votre médecin. Les valeurs de référence dépendent de l'âge, du sexe et de la méthode.",
    ["laboratoire"],
  ],
  [
    doctors,
    "L'activité physique, 30 minutes de marche par jour, réduit le risque cardiovasculaire. Le meilleur sport est celui que vous pratiquez régulièrement.",
    ["coeur", "sport"],
  ],
  [
    patients,
    "Mon fils a de la fièvre depuis hier soir, 38,2. À partir de quand faut-il consulter ?",
    ["pediatrie", "fievre"],
  ],
  [
    managers,
    "Notre polyclinique ouvre un service de radiologie le mois prochain. Les rendez-vous seront disponibles directement sur MediLink.",
    ["annonce"],
  ],
  [
    doctors,
    "Le tabac reste la première cause de mortalité évitable. Il n'est jamais trop tard pour arrêter : votre médecin peut vous accompagner.",
    ["tabac"],
  ],
  [
    patients,
    "مرحبا، هل يوجد طبيب أمراض جلدية في وهران يتحدث العربية والفرنسية؟ شكرا",
    ["dermatologie"],
  ],
  [
    doctors,
    "نذكّر بأهمية قياس ضغط الدم بانتظام بعد سن الأربعين، حتى في غياب الأعراض.",
    ["ضغط_الدم"],
  ],
  [
    secretaries,
    "Pour annuler un rendez-vous, merci de le faire au moins 24 h à l'avance depuis l'application : la place est proposée à un autre patient.",
    ["rendezvous"],
  ],
  [
    patients,
    "Merci au Dr pour sa patience et ses explications claires lors de ma consultation de suivi.",
    ["merci"],
  ],
  [
    labTechs,
    "Nouveau : vos résultats d'analyses sont disponibles dans votre espace dès leur validation par le biologiste, avec une notification.",
    ["laboratoire"],
  ],
  [
    doctors,
    "Sommeil : un adulte a besoin de 7 à 9 heures. Les écrans le soir retardent l'endormissement.",
    ["sommeil"],
  ],
  [
    suppliers,
    "Nouvel arrivage de tensiomètres automatiques et d'oxymètres pour les cabinets. Catalogue disponible sur notre vitrine.",
    ["materiel"],
  ],
  [
    patients,
    "Est-ce que la téléconsultation fonctionne bien avec une connexion 4G moyenne ? Des retours ?",
    ["teleconsultation"],
  ],
];
const COMMENTS = [
  "Merci pour ce rappel très utile.",
  "Bonne initiative 👍",
  "Je partage avec ma famille, merci docteur.",
  "Très clair, merci.",
  "Est-ce valable aussi pour les enfants ?",
  "Bonne question, je me la posais aussi.",
  "شكرا جزيلا على هذه المعلومات",
  "Consultez votre médecin traitant pour un avis adapté à votre cas.",
  "Ça marche très bien chez moi, même en 4G.",
  "Le Dr Haddad à Blida reçoit le samedi matin, je recommande.",
];
const REACTIONS = ["pulse", "refer", "opinion"];

const postRows = POSTS.map(([authors, content, tags], i) => ({
  author_id: pick(authors, i * 3),
  content,
  tags,
  hashtags: tags,
  audience: "public",
  created_at: daysAgo(20 - i, i % 5),
}));
const posts = must(
  await db.from("social_posts").insert(postRows).select("id, author_id"),
  "publications",
);

const commentRows = [];
posts.forEach((p, i) => {
  for (let c = 0; c < 2 + (i % 3); c++) {
    const author = pick(everyone, i * 11 + c * 17);
    if (author === p.author_id) continue;
    commentRows.push({
      author_id: author,
      parent_id: p.id,
      content: pick(COMMENTS, i + c * 3),
      audience: "public",
      created_at: daysAgo(19 - i, -c - 1),
    });
  }
});
must(await db.from("social_posts").insert(commentRows), "commentaires");

const reactionRows = [];
posts.forEach((p, i) => {
  const seen = new Set();
  for (let r = 0; r < 4 + (i % 6); r++) {
    const u = pick(everyone, i * 13 + r * 7);
    if (u === p.author_id || seen.has(u)) continue;
    seen.add(u);
    reactionRows.push({ post_id: p.id, user_id: u, reaction: pick(REACTIONS, i + r) });
  }
});
must(await db.from("post_reactions").insert(reactionRows), "réactions");

// Follows: every patient, nurse and secretary follows a few doctors; doctors follow each other.
const followRows = [];
const follow = (a, b) => a !== b && followRows.push({ follower_id: a, followee_id: b });
[...patients, ...nurses, ...secretaries].forEach((u, i) => {
  for (let k = 0; k < 3; k++) follow(u, pick(doctors, i + k * 3));
});
doctors.forEach((d, i) => {
  follow(d, pick(doctors, i + 1));
  follow(d, pick(doctors, i + 4));
  follow(d, pick(pharmacists, i));
});
must(
  await db.from("follows").upsert(followRows, { onConflict: "follower_id,followee_id" }),
  "abonnements",
);

// Groups.
const GROUPS = [
  [
    "Diabète : vivre au quotidien",
    "demo-diabete-quotidien",
    "Échanges entre patients et soignants sur le diabète au quotidien.",
    doctors[5],
  ],
  [
    "Jeunes parents d'Alger",
    "demo-jeunes-parents-alger",
    "Questions de parents, conseils de pédiatres.",
    doctors[1],
  ],
  [
    "Infirmières et infirmiers d'Algérie",
    "demo-infirmiers-algerie",
    "Entraide entre infirmiers : pratiques, formations, offres.",
    nurses[0],
  ],
];
const groupPosts = [
  [
    "Quels sont vos petits-déjeuners préférés pendant le jeûne ? Partagez vos idées équilibrées.",
    "Pensez à mesurer votre glycémie au cours de la journée de jeûne, surtout les premiers jours.",
  ],
  [
    "Mon bébé de 6 mois refuse la cuillère, des astuces ?",
    "Proposez sans forcer, en petites quantités, et recommencez quelques jours plus tard : c'est souvent temporaire.",
  ],
  [
    "Formation continue en soins de plaies à Oran le mois prochain, qui est intéressé ?",
    "Partagez vos fiches de transmission, on peut construire un modèle commun.",
  ],
];
for (const [g, [name, slug, description, creator]] of GROUPS.entries()) {
  const group = must(
    await db
      .from("social_groups")
      .insert({ name, slug, description, created_by: creator, privacy: "public" })
      .select("id")
      .single(),
    `groupe ${name}`,
  );
  const members = (
    g === 2 ? nurses : [...patients, ...doctors.slice(0, 5), ...nurses.slice(0, 3)]
  ).filter((u) => u !== creator);
  must(
    await db.from("social_group_members").upsert(
      members.map((user_id) => ({ group_id: group.id, user_id, role: "member", status: "active" })),
      { onConflict: "group_id,user_id" },
    ),
    "membres du groupe",
  );
  for (const [k, content] of groupPosts[g].entries()) {
    const p = must(
      await db
        .from("social_posts")
        .insert({
          author_id: k ? creator : pick(members, g + 2),
          content,
          audience: "public",
          created_at: daysAgo(6 - k * 2),
        })
        .select("id")
        .single(),
      "publication de groupe",
    );
    must(
      await db
        .from("social_group_posts")
        .insert({ post_id: p.id, group_id: group.id, status: "approved" }),
      "publication de groupe",
    );
  }
}

// Direct conversations between professionals and with patients.
const DIALOGS = [
  [
    doctors[0],
    doctors[2],
    [
      "Bonjour confrère, je vous adresse un patient de 58 ans pour avis cardiologique, palpitations à l'effort.",
      "Bonjour, avec plaisir. Envoyez-moi son ECG et je le reçois cette semaine.",
      "Parfait, je vous partage le dossier depuis MediLink.",
      "Reçu, rendez-vous fixé jeudi à 10 h.",
    ],
  ],
  [
    secretaries[0],
    doctors[0],
    [
      "Docteur, le patient de 10 h a annulé, j'ai proposé la place à la liste d'attente.",
      "Très bien, merci Sara.",
      "Mme Bouzid a accepté, elle arrive à 10 h.",
    ],
  ],
  [
    pharmacists[0],
    doctors[0],
    [
      "Bonjour docteur, l'Azithromycine 500 est en rupture chez notre grossiste. Puis-je proposer le générique ?",
      "Oui bien sûr, même dosage et même durée.",
      "Merci, je l'indique au patient.",
    ],
  ],
  [
    nurses[1],
    doctors[1],
    [
      "Les vaccins de 18 mois sont arrivés, on peut programmer les rappels.",
      "Super, prévoyez les créneaux du mardi après-midi.",
      "C'est noté.",
    ],
  ],
  [
    biologists[0],
    labTechs[0],
    [
      "Les contrôles qualité du matin sont dans les limites, tu peux lancer la série.",
      "Très bien, je lance les 40 échantillons.",
      "Pense à valider les résultats critiques en priorité.",
    ],
  ],
  [
    managers[0],
    doctors[3],
    [
      "Bonjour Docteur, seriez-vous intéressé par des vacations dans notre polyclinique le samedi ?",
      "Bonjour, pourquoi pas, quelles plages horaires ?",
      "De 8 h à 13 h, à partir du mois prochain.",
      "Je vous confirme d'ici la fin de la semaine.",
    ],
  ],
  [
    suppliers[0],
    managers[0],
    [
      "Bonjour, voici notre offre pour les 10 lits médicalisés demandés.",
      "Merci, le délai de livraison ?",
      "Trois semaines après le bon de commande.",
    ],
  ],
  [
    patients[0],
    doctors[0],
    [
      "Bonjour docteur, je dois refaire ma prise de sang avant le prochain rendez-vous ?",
      "Bonjour, oui, à jeun, deux ou trois jours avant le rendez-vous.",
      "Très bien, merci docteur.",
    ],
  ],
  [
    patients[1],
    doctors[1],
    [
      "Bonjour, puis-je décaler mon rendez-vous de mardi ?",
      "Bonjour, ma secrétaire vous propose un autre créneau depuis l'application.",
      "Merci, c'est fait pour jeudi.",
    ],
  ],
  [
    doctors[4],
    doctors[6],
    [
      "Salut, tu as vu le nouveau module de téléconsultation ?",
      "Oui, je l'ai testé hier, la qualité vidéo est bonne.",
      "Je vais le proposer à mes patients éloignés.",
    ],
  ],
];
for (const [k, [a, b, lines]] of DIALOGS.entries()) {
  const conv = must(
    await db
      .from("conversations")
      .insert({ kind: "direct", created_by: a, created_at: daysAgo(5 + k) })
      .select("id")
      .single(),
    "conversation",
  );
  must(
    await db.from("conversation_participants").insert([
      { conversation_id: conv.id, user_id: a, last_read_at: daysAgo(0) },
      { conversation_id: conv.id, user_id: b, last_read_at: daysAgo(0) },
    ]),
    "participants",
  );
  must(
    await db.from("messages").insert(
      lines.map((body, n) => ({
        conversation_id: conv.id,
        sender_id: n % 2 ? b : a,
        body,
        created_at: daysAgo(5 + k, -n * 0.5),
      })),
    ),
    "messages",
  );
}

// Blog articles by doctors, with comments.
const ARTICLES = [
  [
    "Bien gérer la fièvre de l'enfant",
    "fievre-enfant",
    "Quand s'inquiéter, comment soulager, quand consulter.",
    "## Quand consulter ?\n\nConsultez rapidement si l'enfant a moins de 3 mois, s'il est très abattu, s'il respire mal ou si la fièvre dure plus de 48 heures.\n\n## Soulager\n\nDécouvrez l'enfant, proposez-lui à boire souvent. Le traitement et sa dose sont à voir avec votre médecin ou votre pharmacien.\n\n*Article de démonstration, à valider par un médecin.*",
    1,
  ],
  [
    "Hypertension : le tueur silencieux",
    "hypertension-tueur-silencieux",
    "Pourquoi mesurer sa tension même sans symptôme.",
    "## Un risque sans signe\n\nL'hypertension ne donne souvent aucun symptôme, mais elle abîme le cœur, les reins et les vaisseaux.\n\n## Que faire ?\n\nFaites mesurer votre tension au moins une fois par an après 40 ans.\n\n*Article de démonstration, à valider par un médecin.*",
    2,
  ],
  [
    "Diabète et jeûne du Ramadan",
    "diabete-ramadan",
    "Préparer son jeûne avec son médecin.",
    "## Avant le Ramadan\n\nUne consultation permet d'adapter le traitement et de savoir si le jeûne est possible.\n\n## Signes d'alerte\n\nSueurs, tremblements, malaise : rompez le jeûne et contrôlez votre glycémie.\n\n*Article de démonstration, à valider par un médecin.*",
    5,
  ],
  [
    "Protéger sa peau du soleil",
    "peau-soleil",
    "Les bons réflexes en été.",
    "## Les bons réflexes\n\nÉvitez l'exposition aux heures chaudes, couvrez-vous, utilisez une protection adaptée.\n\n*Article de démonstration, à valider par un médecin.*",
    4,
  ],
  [
    "Asthme : reconnaître une crise",
    "asthme-crise",
    "Les signes qui doivent alerter.",
    "## Les signes\n\nEssoufflement, sifflement, toux nocturne.\n\n## Que faire ?\n\nSuivez le plan d'action remis par votre médecin.\n\n*Article de démonstration, à valider par un médecin.*",
    6,
  ],
];
for (const [k, [title, slug, excerpt, content_md, d]] of ARTICLES.entries()) {
  const post = must(
    await db
      .from("blog_posts")
      .insert({
        title,
        slug: `demo-${slug}`,
        excerpt,
        content_md,
        author_id: doctors[d],
        author_role: "doctor",
        status: "published",
        published_at: daysAgo(15 - k * 3),
        tags: ["santé", "démonstration"],
        reading_minutes: 3,
      })
      .select("id")
      .single(),
    `article ${title}`,
  );
  must(
    await db.from("blog_comments").insert([
      {
        post_id: post.id,
        author_id: pick(patients, k),
        body: "Merci docteur, article très clair.",
      },
      {
        post_id: post.id,
        author_id: pick(nurses, k + 2),
        body: "Je le partage avec nos patients.",
      },
    ]),
    "commentaires d'article",
  );
}

console.log(`
Données de démonstration prêtes (${url}).
Mot de passe de tous les comptes : ${PASSWORD}

  ${OWNER_EMAIL}            VOTRE compte administrateur (toute l'administration)

  10 comptes par type, numérotés de 01 à 10 :
  demo-medecin-NN@medilink.test        médecins (cabinet, horaires, motifs, 2 rendez-vous, 1 patient)
  demo-secretaire-NN@medilink.test     secrétaire du médecin NN
  demo-infirmiere-NN@medilink.test     infirmière du cabinet NN
  demo-patient-NN@medilink.test        patient suivi par le médecin NN (consultation, ordonnance RX-DEMO-PNN)
  demo-pharmacien-NN@medilink.test     pharmaciens vérifiés
  demo-labo-NN@medilink.test           technicien, propriétaire d'un laboratoire (catalogue importé)
  demo-biologiste-NN@medilink.test     biologiste du laboratoire NN
  demo-gestionnaire-NN@medilink.test   gestionnaire d'une polyclinique
  demo-fournisseur-NN@medilink.test    fournisseurs

  Réseau social : ${posts.length} publications, ${commentRows.length} commentaires, ${reactionRows.length} réactions,
  ${followRows.length} abonnements, ${GROUPS.length} groupes, ${DIALOGS.length} conversations, ${ARTICLES.length} articles de blog.

Les comptes professionnels (dont l'administrateur) configurent la double
authentification à la première connexion : scannez le code avec une
application d'authentification (Google Authenticator, Microsoft Authenticator…).
`);
