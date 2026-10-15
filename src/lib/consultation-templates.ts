// É5 / 3.8 — Consultation templates. Built-in templates are note skeletons
// per specialty (what to examine and write down), never a treatment: the
// doctor decides. Personal templates are stored in public.consultation_templates.
// Pure module, tested in tests/unit/consultation-templates.test.mjs.

export type TemplateLang = "fr" | "ar" | "en";
type Text = Record<TemplateLang, string>;

export type BuiltinTemplate = {
  id: string;
  /** Lower-case, accent-free fragments matched against the doctor's free-text specialty. */
  match: string[];
  name: Text;
  symptoms: Text;
  notes: Text;
};

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    id: "general",
    match: ["general", "generale", "famil", "عام", "عامة"],
    name: {
      fr: "Médecine générale : consultation",
      ar: "الطب العام: استشارة",
      en: "General practice: consultation",
    },
    symptoms: {
      fr: "Motif :\nDébut et évolution :",
      ar: "سبب الاستشارة:\nالبداية والتطور:",
      en: "Reason for visit:\nOnset and course:",
    },
    notes: {
      fr: "Antécédents utiles :\nExamen : TA … mmHg, FC … /min, T° … °C, poids … kg\nConduite à tenir :",
      ar: "سوابق مفيدة:\nالفحص: الضغط … ملم زئبق، النبض … /د، الحرارة … °م، الوزن … كغ\nالإجراء المتبع:",
      en: "Relevant history:\nExam: BP … mmHg, HR … /min, T … °C, weight … kg\nPlan:",
    },
  },
  {
    id: "pediatrics",
    match: ["pediat", "enfant", "child", "اطفال"],
    name: {
      fr: "Pédiatrie : suivi de l'enfant",
      ar: "طب الأطفال: متابعة الطفل",
      en: "Paediatrics: child follow-up",
    },
    symptoms: {
      fr: "Motif :\nAlimentation et sommeil :",
      ar: "سبب الاستشارة:\nالتغذية والنوم:",
      en: "Reason for visit:\nFeeding and sleep:",
    },
    notes: {
      fr: "Poids … kg, taille … cm, périmètre crânien … cm (courbes)\nDéveloppement psychomoteur :\nVaccinations : voir le carnet de vaccination\nConduite à tenir :",
      ar: "الوزن … كغ، الطول … سم، محيط الرأس … سم (المنحنيات)\nالنمو النفسي الحركي:\nالتلقيحات: انظر دفتر التلقيح\nالإجراء المتبع:",
      en: "Weight … kg, height … cm, head circumference … cm (charts)\nPsychomotor development:\nVaccinations: see the vaccination record\nPlan:",
    },
  },
  {
    id: "cardiology",
    match: ["cardio", "قلب"],
    name: {
      fr: "Cardiologie : suivi de l'hypertension",
      ar: "أمراض القلب: متابعة ارتفاع الضغط",
      en: "Cardiology: hypertension follow-up",
    },
    symptoms: {
      fr: "Douleur thoracique, dyspnée, palpitations, œdèmes :",
      ar: "ألم صدري، ضيق تنفس، خفقان، وذمات:",
      en: "Chest pain, dyspnoea, palpitations, oedema:",
    },
    notes: {
      fr: "TA bras droit … / bras gauche … mmHg, FC … /min\nAuscultation :\nECG :\nFacteurs de risque et observance :\nConduite à tenir :",
      ar: "الضغط الذراع الأيمن … / الأيسر … ملم زئبق، النبض … /د\nالإصغاء:\nتخطيط القلب:\nعوامل الخطر والالتزام بالعلاج:\nالإجراء المتبع:",
      en: "BP right arm … / left arm … mmHg, HR … /min\nAuscultation:\nECG:\nRisk factors and adherence:\nPlan:",
    },
  },
  {
    id: "diabetes",
    match: ["endocrin", "diabet", "سكري", "غدد"],
    name: {
      fr: "Endocrinologie : suivi du diabète",
      ar: "الغدد: متابعة السكري",
      en: "Endocrinology: diabetes follow-up",
    },
    symptoms: {
      fr: "Hypoglycémies, polyurie, polydipsie :",
      ar: "انخفاض السكر، كثرة التبول، كثرة العطش:",
      en: "Hypoglycaemia, polyuria, polydipsia:",
    },
    notes: {
      fr: "HbA1c … % (date), glycémies à jeun …\nPoids … kg, TA … mmHg\nExamen des pieds :\nDernier fond d'œil :\nFonction rénale (créatinine, microalbuminurie) :\nConduite à tenir :",
      ar: "الهيموغلوبين السكري … % (التاريخ)، سكر الصيام …\nالوزن … كغ، الضغط … ملم زئبق\nفحص القدمين:\nآخر فحص لقاع العين:\nوظيفة الكلى (الكرياتينين، الألبومين الدقيق):\nالإجراء المتبع:",
      en: "HbA1c … % (date), fasting glucose …\nWeight … kg, BP … mmHg\nFoot exam:\nLast fundus exam:\nKidney function (creatinine, microalbuminuria):\nPlan:",
    },
  },
  {
    id: "prenatal",
    match: ["gyneco", "obstet", "sage", "midwi", "نساء", "توليد"],
    name: {
      fr: "Gynécologie : consultation prénatale",
      ar: "أمراض النساء: استشارة ما قبل الولادة",
      en: "Obstetrics: antenatal visit",
    },
    symptoms: {
      fr: "Terme … SA\nSaignements, contractions, mouvements actifs :",
      ar: "عمر الحمل … أسبوع\nنزيف، تقلصات، حركات الجنين:",
      en: "Gestational age … weeks\nBleeding, contractions, fetal movements:",
    },
    notes: {
      fr: "TA … mmHg, poids … kg\nHauteur utérine … cm, bruits du cœur fœtal …\nBandelette urinaire :\nBilan et échographies prévus :\nConduite à tenir :",
      ar: "الضغط … ملم زئبق، الوزن … كغ\nارتفاع الرحم … سم، نبض قلب الجنين …\nشريط البول:\nالتحاليل والفحوص بالصدى المبرمجة:\nالإجراء المتبع:",
      en: "BP … mmHg, weight … kg\nFundal height … cm, fetal heart rate …\nUrine dipstick:\nPlanned tests and ultrasounds:\nPlan:",
    },
  },
  {
    id: "pulmonology",
    match: ["pneumo", "pulmo", "respir", "صدر", "رئة"],
    name: {
      fr: "Pneumologie : suivi de l'asthme ou de la BPCO",
      ar: "أمراض الصدر: متابعة الربو أو الانسداد الرئوي",
      en: "Pulmonology: asthma or COPD follow-up",
    },
    symptoms: {
      fr: "Dyspnée, toux, crises (fréquence, réveils nocturnes) :",
      ar: "ضيق التنفس، السعال، النوبات (التكرار، الاستيقاظ ليلًا):",
      en: "Dyspnoea, cough, attacks (frequency, night waking):",
    },
    notes: {
      fr: "SpO2 … %, FR … /min, DEP … L/min\nAuscultation :\nTechnique d'inhalation vérifiée :\nTabac :\nConduite à tenir :",
      ar: "تشبع الأكسجين … %، التنفس … /د، ذروة التدفق … ل/د\nالإصغاء:\nالتحقق من تقنية الاستنشاق:\nالتدخين:\nالإجراء المتبع:",
      en: "SpO2 … %, RR … /min, PEF … L/min\nAuscultation:\nInhaler technique checked:\nSmoking:\nPlan:",
    },
  },
  {
    id: "dermatology",
    match: ["dermato", "peau", "skin", "جلد"],
    name: {
      fr: "Dermatologie : lésion cutanée",
      ar: "الأمراض الجلدية: آفة جلدية",
      en: "Dermatology: skin lesion",
    },
    symptoms: {
      fr: "Ancienneté, évolution, prurit, douleur :",
      ar: "المدة، التطور، الحكة، الألم:",
      en: "Duration, course, itching, pain:",
    },
    notes: {
      fr: "Siège :\nTaille … mm, aspect, couleur, bords :\nPhoto jointe (onglet Fichiers) :\nConduite à tenir :",
      ar: "الموضع:\nالحجم … ملم، المظهر، اللون، الحواف:\nصورة مرفقة (تبويب الملفات):\nالإجراء المتبع:",
      en: "Site:\nSize … mm, appearance, colour, borders:\nPhoto attached (Files tab):\nPlan:",
    },
  },
  {
    id: "ent",
    match: ["orl", "oto", "otolaryng", "ear, nose", "انف", "اذن"],
    name: {
      fr: "ORL : examen",
      ar: "الأنف والأذن والحنجرة: فحص",
      en: "ENT: examination",
    },
    symptoms: {
      fr: "Otalgie, hypoacousie, obstruction nasale, dysphagie :",
      ar: "ألم الأذن، ضعف السمع، انسداد الأنف، صعوبة البلع:",
      en: "Ear pain, hearing loss, nasal obstruction, dysphagia:",
    },
    notes: {
      fr: "Otoscopie droite / gauche :\nRhinoscopie :\nOropharynx :\nAires ganglionnaires :\nConduite à tenir :",
      ar: "تنظير الأذن اليمنى / اليسرى:\nتنظير الأنف:\nالبلعوم الفموي:\nالعقد اللمفاوية:\nالإجراء المتبع:",
      en: "Otoscopy right / left:\nRhinoscopy:\nOropharynx:\nLymph nodes:\nPlan:",
    },
  },
  {
    id: "ophthalmology",
    match: ["ophtalm", "ophthalm", "oeil", "eye", "عيون"],
    name: {
      fr: "Ophtalmologie : examen",
      ar: "طب العيون: فحص",
      en: "Ophthalmology: examination",
    },
    symptoms: {
      fr: "Baisse de vision, douleur, rougeur :",
      ar: "ضعف البصر، الألم، الاحمرار:",
      en: "Vision loss, pain, redness:",
    },
    notes: {
      fr: "Acuité visuelle OD … / OG …\nTonus OD … / OG … mmHg\nLampe à fente :\nFond d'œil :\nConduite à tenir :",
      ar: "حدة البصر العين اليمنى … / اليسرى …\nضغط العين اليمنى … / اليسرى … ملم زئبق\nالمصباح الشقي:\nقاع العين:\nالإجراء المتبع:",
      en: "Visual acuity RE … / LE …\nIOP RE … / LE … mmHg\nSlit lamp:\nFundus:\nPlan:",
    },
  },
];

/** Lower case without Latin accents nor Arabic hamza and vowel marks ("أطفال" = "اطفال"). */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ًͯ-ٰٟ]/g, "");
}

/** Built-in templates, those matching the doctor's specialties first. */
export function builtinTemplatesFor(specialties: (string | null | undefined)[]): BuiltinTemplate[] {
  const text = normalize(specialties.filter(Boolean).join(" "));
  const matches = (t: BuiltinTemplate) => t.match.some((m) => text.includes(normalize(m)));
  return [...BUILTIN_TEMPLATES.filter(matches), ...BUILTIN_TEMPLATES.filter((t) => !matches(t))];
}

export type TemplateFields = { symptoms: string; notes: string };

/** Fills the form: empty fields take the template, filled ones keep the doctor's text first. */
export function applyTemplate(current: TemplateFields, template: TemplateFields): TemplateFields {
  const merge = (a: string, b: string) => (!a.trim() ? b : !b.trim() ? a : `${a.trimEnd()}\n${b}`);
  return {
    symptoms: merge(current.symptoms, template.symptoms),
    notes: merge(current.notes, template.notes),
  };
}
