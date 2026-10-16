// Starting catalogue offered to a new laboratory (docs/LABORATOIRE-PLAN.md, L2).
// Codes are the lab's own short codes; LOINC codes come from the LOINC
// database (https://loinc.org, Regenstrief Institute). Units are those most
// used in Algerian laboratories.
//
// No reference interval and no price here, on purpose: reference intervals
// depend on the method, the reagent and the analyzer, and must be set by the
// lab's biologist. The whole list is « à valider par un biologiste ».

export type TubeType =
  | "dry"
  | "edta"
  | "heparin"
  | "citrate"
  | "fluoride"
  | "urine"
  | "stool"
  | "swab"
  | "other";

export type LabSection =
  | "biochemistry"
  | "hematology"
  | "immunology"
  | "serology"
  | "hormonology"
  | "microbiology"
  | "immunohematology"
  | "molecular"
  | "urine"
  | "other";

export type CatalogDefault = {
  code: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  loinc_code: string;
  section: LabSection;
  tube_type: TubeType;
  unit: string | null;
  decimals: number;
};

export const TUBE_TYPES: TubeType[] = [
  "dry",
  "edta",
  "heparin",
  "citrate",
  "fluoride",
  "urine",
  "stool",
  "swab",
  "other",
];

export const LAB_SECTIONS: LabSection[] = [
  "biochemistry",
  "hematology",
  "immunology",
  "serology",
  "hormonology",
  "microbiology",
  "immunohematology",
  "molecular",
  "urine",
  "other",
];

/** Cap colour of each tube type (ISO 6710), for labels and the sampling screen. */
export const TUBE_COLORS: Record<TubeType, string> = {
  dry: "#C0392B",
  edta: "#7D3C98",
  heparin: "#1E8449",
  citrate: "#2E86C1",
  fluoride: "#7F8C8D",
  urine: "#D4AC0D",
  stool: "#6E4B2A",
  swab: "#E67E22",
  other: "#34495E",
};

export const CATALOG_DEFAULTS: CatalogDefault[] = [
  // Biochemistry
  {
    code: "GLU",
    name_fr: "Glycémie à jeun",
    name_ar: "سكر الدم على الريق",
    name_en: "Fasting glucose",
    loinc_code: "2345-7",
    section: "biochemistry",
    tube_type: "fluoride",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "UREE",
    name_fr: "Urée",
    name_ar: "اليوريا",
    name_en: "Urea",
    loinc_code: "3091-6",
    section: "biochemistry",
    tube_type: "dry",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "CREA",
    name_fr: "Créatinine",
    name_ar: "الكرياتينين",
    name_en: "Creatinine",
    loinc_code: "2160-0",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mg/L",
    decimals: 1,
  },
  {
    code: "AU",
    name_fr: "Acide urique",
    name_ar: "حمض اليوريك",
    name_en: "Uric acid",
    loinc_code: "3084-1",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mg/L",
    decimals: 1,
  },
  {
    code: "CHOL",
    name_fr: "Cholestérol total",
    name_ar: "الكوليسترول الكلي",
    name_en: "Total cholesterol",
    loinc_code: "2093-3",
    section: "biochemistry",
    tube_type: "dry",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "TG",
    name_fr: "Triglycérides",
    name_ar: "الدهون الثلاثية",
    name_en: "Triglycerides",
    loinc_code: "2571-8",
    section: "biochemistry",
    tube_type: "dry",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "HDL",
    name_fr: "Cholestérol HDL",
    name_ar: "الكوليسترول HDL",
    name_en: "HDL cholesterol",
    loinc_code: "2085-9",
    section: "biochemistry",
    tube_type: "dry",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "LDL",
    name_fr: "Cholestérol LDL (calculé)",
    name_ar: "الكوليسترول LDL (محسوب)",
    name_en: "LDL cholesterol (calculated)",
    loinc_code: "13457-7",
    section: "biochemistry",
    tube_type: "dry",
    unit: "g/L",
    decimals: 2,
  },
  {
    code: "ASAT",
    name_fr: "Transaminases ASAT (TGO)",
    name_ar: "ناقلة الأمين ASAT",
    name_en: "AST",
    loinc_code: "1920-8",
    section: "biochemistry",
    tube_type: "dry",
    unit: "UI/L",
    decimals: 0,
  },
  {
    code: "ALAT",
    name_fr: "Transaminases ALAT (TGP)",
    name_ar: "ناقلة الأمين ALAT",
    name_en: "ALT",
    loinc_code: "1742-6",
    section: "biochemistry",
    tube_type: "dry",
    unit: "UI/L",
    decimals: 0,
  },
  {
    code: "GGT",
    name_fr: "Gamma-glutamyl transférase",
    name_ar: "غاما غلوتاميل ترانسفيراز",
    name_en: "Gamma-GT",
    loinc_code: "2324-2",
    section: "biochemistry",
    tube_type: "dry",
    unit: "UI/L",
    decimals: 0,
  },
  {
    code: "PAL",
    name_fr: "Phosphatases alcalines",
    name_ar: "الفوسفاتاز القلوية",
    name_en: "Alkaline phosphatase",
    loinc_code: "6768-6",
    section: "biochemistry",
    tube_type: "dry",
    unit: "UI/L",
    decimals: 0,
  },
  {
    code: "BILT",
    name_fr: "Bilirubine totale",
    name_ar: "البيليروبين الكلي",
    name_en: "Total bilirubin",
    loinc_code: "1975-2",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mg/L",
    decimals: 1,
  },
  {
    code: "NA",
    name_fr: "Sodium",
    name_ar: "الصوديوم",
    name_en: "Sodium",
    loinc_code: "2951-2",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mmol/L",
    decimals: 0,
  },
  {
    code: "K",
    name_fr: "Potassium",
    name_ar: "البوتاسيوم",
    name_en: "Potassium",
    loinc_code: "2823-3",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mmol/L",
    decimals: 1,
  },
  {
    code: "CL",
    name_fr: "Chlore",
    name_ar: "الكلور",
    name_en: "Chloride",
    loinc_code: "2075-0",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mmol/L",
    decimals: 0,
  },
  {
    code: "CA",
    name_fr: "Calcium",
    name_ar: "الكالسيوم",
    name_en: "Calcium",
    loinc_code: "17861-6",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mg/L",
    decimals: 0,
  },
  {
    code: "CRP",
    name_fr: "Protéine C réactive",
    name_ar: "البروتين المتفاعل C",
    name_en: "C-reactive protein",
    loinc_code: "1988-5",
    section: "biochemistry",
    tube_type: "dry",
    unit: "mg/L",
    decimals: 1,
  },
  {
    code: "FER",
    name_fr: "Ferritine",
    name_ar: "الفيريتين",
    name_en: "Ferritin",
    loinc_code: "2276-4",
    section: "biochemistry",
    tube_type: "dry",
    unit: "ng/mL",
    decimals: 0,
  },
  {
    code: "HBA1C",
    name_fr: "Hémoglobine glyquée (HbA1c)",
    name_ar: "الهيموغلوبين السكري",
    name_en: "Glycated haemoglobin (HbA1c)",
    loinc_code: "4548-4",
    section: "biochemistry",
    tube_type: "edta",
    unit: "%",
    decimals: 1,
  },
  // Hormonology
  {
    code: "TSH",
    name_fr: "TSH",
    name_ar: "الهرمون المنبه للدرقية",
    name_en: "TSH",
    loinc_code: "3016-3",
    section: "hormonology",
    tube_type: "dry",
    unit: "mUI/L",
    decimals: 2,
  },
  {
    code: "FT4",
    name_fr: "T4 libre",
    name_ar: "T4 الحر",
    name_en: "Free T4",
    loinc_code: "3024-7",
    section: "hormonology",
    tube_type: "dry",
    unit: "pmol/L",
    decimals: 1,
  },
  {
    code: "VITD",
    name_fr: "Vitamine D (25-OH)",
    name_ar: "فيتامين د",
    name_en: "Vitamin D (25-OH)",
    loinc_code: "1989-3",
    section: "hormonology",
    tube_type: "dry",
    unit: "ng/mL",
    decimals: 1,
  },
  // Hematology
  {
    code: "HB",
    name_fr: "Hémoglobine",
    name_ar: "الهيموغلوبين",
    name_en: "Haemoglobin",
    loinc_code: "718-7",
    section: "hematology",
    tube_type: "edta",
    unit: "g/dL",
    decimals: 1,
  },
  {
    code: "HT",
    name_fr: "Hématocrite",
    name_ar: "الهيماتوكريت",
    name_en: "Haematocrit",
    loinc_code: "4544-3",
    section: "hematology",
    tube_type: "edta",
    unit: "%",
    decimals: 1,
  },
  {
    code: "GR",
    name_fr: "Globules rouges",
    name_ar: "الكريات الحمراء",
    name_en: "Red blood cells",
    loinc_code: "789-8",
    section: "hematology",
    tube_type: "edta",
    unit: "10⁶/µL",
    decimals: 2,
  },
  {
    code: "GB",
    name_fr: "Globules blancs",
    name_ar: "الكريات البيضاء",
    name_en: "White blood cells",
    loinc_code: "6690-2",
    section: "hematology",
    tube_type: "edta",
    unit: "10³/µL",
    decimals: 1,
  },
  {
    code: "PLQ",
    name_fr: "Plaquettes",
    name_ar: "الصفائح الدموية",
    name_en: "Platelets",
    loinc_code: "777-3",
    section: "hematology",
    tube_type: "edta",
    unit: "10³/µL",
    decimals: 0,
  },
  {
    code: "VS",
    name_fr: "Vitesse de sédimentation",
    name_ar: "سرعة الترسب",
    name_en: "Erythrocyte sedimentation rate",
    loinc_code: "4537-7",
    section: "hematology",
    tube_type: "citrate",
    unit: "mm/h",
    decimals: 0,
  },
  {
    code: "TP",
    name_fr: "Taux de prothrombine",
    name_ar: "زمن البروثرومبين",
    name_en: "Prothrombin time",
    loinc_code: "5902-2",
    section: "hematology",
    tube_type: "citrate",
    unit: "s",
    decimals: 1,
  },
  {
    code: "INR",
    name_fr: "INR",
    name_ar: "INR",
    name_en: "INR",
    loinc_code: "6301-6",
    section: "hematology",
    tube_type: "citrate",
    unit: null,
    decimals: 2,
  },
  {
    code: "TCA",
    name_fr: "Temps de céphaline activée",
    name_ar: "زمن الثرومبوبلاستين الجزئي",
    name_en: "aPTT",
    loinc_code: "3173-2",
    section: "hematology",
    tube_type: "citrate",
    unit: "s",
    decimals: 1,
  },
  // Immunohematology (blood group card: step L6)
  {
    code: "ABO",
    name_fr: "Groupe sanguin ABO",
    name_ar: "فصيلة الدم ABO",
    name_en: "ABO blood group",
    loinc_code: "883-9",
    section: "immunohematology",
    tube_type: "edta",
    unit: null,
    decimals: 0,
  },
  {
    code: "RH",
    name_fr: "Rhésus RH1 (D)",
    name_ar: "عامل الريزوس RH1 (D)",
    name_en: "Rh(D) type",
    loinc_code: "10331-7",
    section: "immunohematology",
    tube_type: "edta",
    unit: null,
    decimals: 0,
  },
  {
    code: "RAI",
    name_fr: "Recherche d'agglutinines irrégulières",
    name_ar: "البحث عن الأجسام المضادة غير المنتظمة",
    name_en: "Antibody screen",
    loinc_code: "890-4",
    section: "immunohematology",
    tube_type: "edta",
    unit: null,
    decimals: 0,
  },
];
