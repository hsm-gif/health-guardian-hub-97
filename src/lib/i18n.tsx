import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "ar" | "fr";

type Dict = Record<string, string>;

const ar: Dict = {
  app_name: "العيادة",
  app_tagline: "منصة طبية متكاملة لإدارة المرضى والملفات الطبية",
  // Nav
  dashboard: "لوحة التحكم",
  patients: "المرضى",
  logout: "تسجيل الخروج",
  login: "تسجيل الدخول",
  signup: "إنشاء حساب",
  language: "اللغة",
  // Auth
  email: "البريد الإلكتروني",
  password: "كلمة المرور",
  full_name: "الاسم الكامل",
  sign_in: "دخول",
  sign_up: "تسجيل",
  sign_in_google: "تسجيل الدخول بـ Google",
  no_account: "ليس لديك حساب؟",
  have_account: "لديك حساب؟",
  // Dashboard
  welcome: "مرحباً",
  total_patients: "إجمالي المرضى",
  recent_visits: "آخر الزيارات",
  view_all: "عرض الكل",
  // Patients
  add_patient: "إضافة مريض",
  search_patients: "بحث عن مريض...",
  no_patients: "لا يوجد مرضى",
  no_patients_hint: "ابدأ بإضافة مريض جديد",
  date_of_birth: "تاريخ الميلاد",
  gender: "الجنس",
  male: "ذكر",
  female: "أنثى",
  phone: "الهاتف",
  address: "العنوان",
  blood_type: "فصيلة الدم",
  allergies: "الحساسية",
  notes: "ملاحظات",
  save: "حفظ",
  cancel: "إلغاء",
  delete: "حذف",
  edit: "تعديل",
  age: "العمر",
  // Tabs
  info: "المعلومات",
  history: "التاريخ المرضي",
  visits: "الزيارات",
  prescriptions: "الوصفات",
  files: "الملفات",
  // History
  add_history: "إضافة سجل",
  type: "النوع",
  chronic: "مرض مزمن",
  surgery: "عملية جراحية",
  family: "تاريخ عائلي",
  other: "أخرى",
  description: "الوصف",
  occurred_at: "التاريخ",
  // Visits
  add_visit: "زيارة جديدة",
  visit_date: "تاريخ الزيارة",
  symptoms: "الأعراض",
  diagnosis: "التشخيص",
  no_visits: "لا توجد زيارات",
  // Prescriptions
  add_prescription: "إضافة دواء",
  medication: "الدواء",
  dosage: "الجرعة",
  frequency: "التكرار",
  duration: "المدة",
  print: "طباعة",
  print_prescription: "طباعة الوصفة",
  no_prescriptions: "لا توجد وصفات",
  // Files
  upload_file: "رفع ملف",
  drop_files_here: "اسحب الملفات هنا أو انقر للاختيار",
  file_too_large: "حجم الملف أكبر من 10 ميجابايت",
  no_files: "لا توجد ملفات",
  download: "تحميل",
  // Print
  prescription: "وصفة طبية",
  patient_name: "اسم المريض",
  date: "التاريخ",
  doctor: "الطبيب",
  signature: "التوقيع والختم",
  specialty: "التخصص",
  clinic: "العيادة",
  // Common
  loading: "جارٍ التحميل...",
  saved: "تم الحفظ",
  deleted: "تم الحذف",
  error: "حدث خطأ",
  confirm_delete: "هل أنت متأكد من الحذف؟",
  back: "رجوع",
  // Landing
  hero_title: "إدارة كاملة للسجلات الطبية لعيادتك",
  hero_desc: "احفظ ملفات مرضاك، التشخيص، الوصفات، والتاريخ المرضي في مكان آمن واحد.",
  get_started: "ابدأ الآن",
  feature_records: "سجلات طبية شاملة",
  feature_records_desc: "تشخيص، وصفات، تاريخ مرضي وعائلي",
  feature_files: "رفع الملفات",
  feature_files_desc: "صور أشعة، تحاليل، تقارير PDF و Word",
  feature_print: "طباعة الوصفات",
  feature_print_desc: "تنسيق احترافي جاهز للطباعة",
  // Prescription settings
  prescription_settings: "إعدادات الوصفة",
  prescription_settings_desc: "خصّص ترويسة وتذييل الوصفة الطبية المطبوعة",
  doctor_info: "معلومات الطبيب",
  clinic_info: "معلومات العيادة",
  clinic_name: "اسم العيادة",
  clinic_address: "عنوان العيادة",
  prescription_header: "الترويسة (أعلى الوصفة)",
  prescription_header_hint: "نص يظهر أعلى الوصفة (مثلاً: شعار، رقم الترخيص، تخصصات...)",
  prescription_footer: "التذييل (أسفل الوصفة)",
  prescription_footer_hint: "نص يظهر أسفل الوصفة (مثلاً: ساعات العمل، عنوان، توصيات...)",
  preview: "معاينة",
  settings: "الإعدادات",
  // Appointments
  appointments: "المواعيد",
  book_appointment: "حجز موعد",
  request_appointment: "طلب حجز موعد",
  patient_phone: "رقم الهاتف",
  reason: "سبب الزيارة",
  pick_date: "اختر التاريخ",
  pick_time: "اختر الوقت",
  submit_request: "إرسال الطلب",
  request_sent: "تم إرسال طلبك، سنتواصل معك قريباً",
  no_appointments: "لا توجد مواعيد",
  status_pending: "قيد الانتظار",
  status_approved: "موافق عليه",
  status_rejected: "مرفوض",
  status_completed: "مكتمل",
  status_cancelled: "ملغى",
  approve: "موافقة",
  reject: "رفض",
  mark_completed: "إنهاء",
  copy_booking_link: "نسخ رابط الحجز",
  link_copied: "تم نسخ الرابط",
  booking_for: "حجز موعد لدى",
  upcoming: "القادمة",
  past: "السابقة",
  all: "الكل",
  ai_analyze: "تحليل بالذكاء الاصطناعي",
  ai_analyzing: "جارٍ التحليل...",
  ai_disclaimer: "أداة دعم قرار طبي. لا تغني عن الحكم السريري للطبيب.",
  severity_safe: "آمن",
  severity_warning: "تحذير",
  severity_danger: "خطر",
  drug_interactions: "تضارب الأدوية",
  allergy_alerts: "تنبيهات الحساسية",
  dosage_advice: "نصائح الجرعة",
  recommendations: "التوصيات",
  suggested_diagnoses: "تشخيصات مقترحة",
  ai_summary: "ملخص التحليل",
  ai_no_issues: "لا توجد ملاحظات.",
  symptoms_label: "الأعراض (اختياري)",
  symptoms_hint: "صف أعراض المريض ليقترح الذكاء الاصطناعي تشخيصاً وأدوية مناسبة...",
  ai_failed: "فشل التحليل",
  ai_consult: "استشارة الذكاء الاصطناعي",
  suggested_medications: "أدوية مقترحة",
  apply: "تطبيق",
  view_file: "عرض الملف",
  new_prescription: "وصفة / تشخيص جديد",
  not_in_records: "غير مسجل",
  add_to_records: "أضف للمرضى",
  show_summary: "عرض ملخص الحالة",
  hide_summary: "إخفاء الملخص",
  last_diagnosis: "آخر تشخيص",
  lab_results: "نتائج التحاليل",
  results: "نتيجة",
  past_conditions: "الحالات السابقة",
  no_history: "لا يوجد تاريخ مرضي",
};

const fr: Dict = {
  app_name: "Cabinet",
  app_tagline: "Plateforme médicale complète pour gérer patients et dossiers",
  dashboard: "Tableau de bord",
  patients: "Patients",
  logout: "Déconnexion",
  login: "Connexion",
  signup: "Inscription",
  language: "Langue",
  email: "E-mail",
  password: "Mot de passe",
  full_name: "Nom complet",
  sign_in: "Se connecter",
  sign_up: "S'inscrire",
  sign_in_google: "Connexion avec Google",
  no_account: "Pas de compte ?",
  have_account: "Déjà un compte ?",
  welcome: "Bienvenue",
  total_patients: "Total patients",
  recent_visits: "Dernières visites",
  view_all: "Voir tout",
  add_patient: "Ajouter un patient",
  search_patients: "Rechercher un patient...",
  no_patients: "Aucun patient",
  no_patients_hint: "Commencez par ajouter un nouveau patient",
  date_of_birth: "Date de naissance",
  gender: "Sexe",
  male: "Homme",
  female: "Femme",
  phone: "Téléphone",
  address: "Adresse",
  blood_type: "Groupe sanguin",
  allergies: "Allergies",
  notes: "Notes",
  save: "Enregistrer",
  cancel: "Annuler",
  delete: "Supprimer",
  edit: "Modifier",
  age: "Âge",
  info: "Informations",
  history: "Antécédents",
  visits: "Visites",
  prescriptions: "Ordonnances",
  files: "Fichiers",
  add_history: "Ajouter antécédent",
  type: "Type",
  chronic: "Maladie chronique",
  surgery: "Chirurgie",
  family: "Antécédent familial",
  other: "Autre",
  description: "Description",
  occurred_at: "Date",
  add_visit: "Nouvelle visite",
  visit_date: "Date de visite",
  symptoms: "Symptômes",
  diagnosis: "Diagnostic",
  no_visits: "Aucune visite",
  add_prescription: "Ajouter médicament",
  medication: "Médicament",
  dosage: "Dosage",
  frequency: "Fréquence",
  duration: "Durée",
  print: "Imprimer",
  print_prescription: "Imprimer l'ordonnance",
  no_prescriptions: "Aucune ordonnance",
  upload_file: "Téléverser",
  drop_files_here: "Glissez vos fichiers ici ou cliquez pour choisir",
  file_too_large: "Fichier supérieur à 10 Mo",
  no_files: "Aucun fichier",
  download: "Télécharger",
  prescription: "Ordonnance",
  patient_name: "Nom du patient",
  date: "Date",
  doctor: "Médecin",
  signature: "Signature et cachet",
  specialty: "Spécialité",
  clinic: "Cabinet",
  loading: "Chargement...",
  saved: "Enregistré",
  deleted: "Supprimé",
  error: "Une erreur est survenue",
  confirm_delete: "Êtes-vous sûr de vouloir supprimer ?",
  back: "Retour",
  hero_title: "Gestion complète des dossiers médicaux",
  hero_desc:
    "Stockez les dossiers, diagnostics, ordonnances et antécédents de vos patients en toute sécurité.",
  get_started: "Commencer",
  feature_records: "Dossiers médicaux complets",
  feature_records_desc: "Diagnostic, ordonnances, antécédents médicaux et familiaux",
  feature_files: "Téléversement de fichiers",
  feature_files_desc: "Radios, analyses, rapports PDF et Word",
  feature_print: "Impression d'ordonnances",
  feature_print_desc: "Format professionnel prêt à imprimer",
  prescription_settings: "Paramètres d'ordonnance",
  prescription_settings_desc: "Personnalisez l'en-tête et le pied de l'ordonnance imprimée",
  doctor_info: "Informations du médecin",
  clinic_info: "Informations du cabinet",
  clinic_name: "Nom du cabinet",
  clinic_address: "Adresse du cabinet",
  prescription_header: "En-tête (haut de l'ordonnance)",
  prescription_header_hint: "Texte affiché en haut (logo, n° licence, spécialités...)",
  prescription_footer: "Pied (bas de l'ordonnance)",
  prescription_footer_hint: "Texte affiché en bas (horaires, adresse, recommandations...)",
  preview: "Aperçu",
  settings: "Paramètres",
  appointments: "Rendez-vous",
  book_appointment: "Prendre rendez-vous",
  request_appointment: "Demander un rendez-vous",
  patient_phone: "Téléphone",
  reason: "Motif de visite",
  pick_date: "Choisir la date",
  pick_time: "Choisir l'heure",
  submit_request: "Envoyer la demande",
  request_sent: "Demande envoyée, nous vous contacterons bientôt",
  no_appointments: "Aucun rendez-vous",
  status_pending: "En attente",
  status_approved: "Approuvé",
  status_rejected: "Refusé",
  status_completed: "Terminé",
  status_cancelled: "Annulé",
  approve: "Approuver",
  reject: "Refuser",
  mark_completed: "Terminer",
  copy_booking_link: "Copier le lien de réservation",
  link_copied: "Lien copié",
  booking_for: "Rendez-vous chez",
  upcoming: "À venir",
  past: "Passés",
  all: "Tous",
  ai_analyze: "Analyser avec l'IA",
  ai_analyzing: "Analyse en cours...",
  ai_disclaimer: "Outil d'aide à la décision. Ne remplace pas le jugement clinique.",
  severity_safe: "Sûr",
  severity_warning: "Attention",
  severity_danger: "Danger",
  drug_interactions: "Interactions médicamenteuses",
  allergy_alerts: "Alertes d'allergie",
  dosage_advice: "Conseils de posologie",
  recommendations: "Recommandations",
  suggested_diagnoses: "Diagnostics suggérés",
  ai_summary: "Résumé de l'analyse",
  ai_no_issues: "Aucun problème détecté.",
  symptoms_label: "Symptômes (facultatif)",
  ai_failed: "Échec de l'analyse",
};

const dicts: Record<Lang, Dict> = { ar, fr };

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: keyof typeof ar) => string;
  dir: "rtl" | "ltr";
};

const I18nContext = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ar");

  useEffect(() => {
    const saved = (typeof window !== "undefined"
      ? localStorage.getItem("lang")
      : null) as Lang | null;
    if (saved === "ar" || saved === "fr") setLangState(saved);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    }
  }, [lang]);

  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") localStorage.setItem("lang", l);
  };

  const t = (key: keyof typeof ar) => dicts[lang][key] ?? String(key);
  const dir: "rtl" | "ltr" = lang === "ar" ? "rtl" : "ltr";

  return (
    <I18nContext.Provider value={{ lang, setLang, t, dir }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
