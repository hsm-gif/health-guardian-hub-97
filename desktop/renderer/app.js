// MediLink Desktop — local workspace UI (sandboxed renderer, talks to the main
// process only through window.medilink).
const api = window.medilink;

// ------------------------------------------------------------------ i18n
const T = {
  fr: {
    skip: "Aller au contenu",
    activate_title: "Activer cet ordinateur",
    activate_desc:
      "Connectez-vous une première fois avec votre compte MediLink. Une connexion Internet est nécessaire pour cette vérification.",
    email: "E-mail",
    password: "Mot de passe",
    activate_btn: "Vérifier et activer",
    mfa_title: "Double authentification",
    mfa_desc: "Saisissez le code à 6 chiffres de votre application d'authentification.",
    mfa_code: "Code",
    mfa_btn: "Valider",
    unlock_title: "Déverrouiller",
    unlock_desc: "Compte",
    unlock_btn: "Ouvrir mon espace",
    other_account: "Utiliser un autre compte sur cet ordinateur",
    open_online: "Plateforme en ligne",
    lock: "Verrouiller",
    sync: "Synchroniser",
    search: "Rechercher…",
    new: "Nouveau",
    empty: "Aucune donnée locale. Synchronisez lorsque vous êtes connecté.",
    detail: "Détail",
    offline_note: "Enregistré localement, envoyé automatiquement dès que la connexion revient.",
    cancel: "Annuler",
    save: "Enregistrer",
    online: "En ligne",
    offline: "Hors ligne",
    pending: "en attente d'envoi",
    last_sync: "Dernière synchronisation",
    never: "jamais",
    verified: "Appareil vérifié le",
    lang: "العربية",
    confirm_forget: "Effacer toutes les données locales de ce compte sur cet ordinateur ?",
    group_data: "Mes données",
    synced: "Synchronisé",
    update_ready: "La version {v} est prête. Elle s'installera au prochain démarrage.",
    update_mandatory:
      "Mise à jour de sécurité {v} obligatoire : redémarrez MediLink pour l'installer.",
    update_mandatory_dl: "Téléchargement d'une mise à jour de sécurité ({p} %)…",
    update_restart: "Redémarrer maintenant",
    update_later: "Plus tard",
    update_news: "Nouveautés",
    help: "Aide",
    close: "Fermer",
    help_title: "Aide de MediLink Desktop",
    help_activate:
      "Activation : la première connexion se fait en ligne, avec votre compte MediLink et, pour les professionnels, le code de double authentification.",
    help_unlock:
      "Déverrouillage : ensuite, votre mot de passe ouvre l'application, même sans Internet. Une vérification en ligne est demandée après 30 jours sans connexion.",
    help_sync:
      "Synchronisation : patients, rendez-vous, consultations, ordonnances et résultats saisis hors ligne sont envoyés au retour du réseau. « Synchroniser » force l'envoi. Si une fiche a aussi été modifiée en ligne, rien n'est écrasé : vous choisissez la version à garder.",
    edit: "Modifier",
    conflicts_badge: "{n} conflit(s) à résoudre",
    conflicts_title: "Modifications en conflit",
    conflicts_desc:
      "Ces fiches ont aussi été modifiées en ligne pendant que vous travailliez hors ligne. Choisissez la version à garder pour chacune.",
    conflict_field: "Champ",
    conflict_mine: "Ma version (hors ligne)",
    conflict_theirs: "Version en ligne",
    keep_mine: "Garder ma version",
    keep_theirs: "Garder la version en ligne",
    no_conflicts: "Aucun conflit.",
    choose: "Choisir…",
    unsigned_note:
      "Ordonnance non signée : signez-la sur la plateforme en ligne pour la remettre au patient.",
    help_security:
      "Sécurité : verrouillage après 15 minutes d'inactivité. Un ordinateur perdu se révoque depuis la plateforme (Sécurité › Ordinateurs) : ses données locales sont alors effacées.",
    help_updates:
      "Mises à jour : vérifiées à chaque démarrage ; un bandeau propose de redémarrer. Vos données locales ne sont jamais touchées.",
    help_online: "Centre d'aide en ligne",
    help_online_note: "Le centre d'aide en ligne nécessite une connexion Internet.",
    print_agent: "Poste d'impression",
    print_agent_desc:
      "Cet ordinateur peut imprimer pour tout le laboratoire sur les imprimantes qui y sont installées (cartes de groupage, documents, étiquettes). Créez le poste dans MediLink, menu Laboratoire › Imprimantes, puis collez sa clé ici.",
    print_agent_state: "État :",
    print_agent_key: "Clé du poste (lpa_…)",
    print_agent_save: "Enregistrer la clé",
    print_agent_disable: "Désactiver",
    print_agent_printers: "Imprimantes installées :",
    print_st_stopped: "Inactif",
    print_st_running: "Actif",
    print_st_key_refused: "Clé refusée",
    print_st_unreachable: "MediLink injoignable",
    print_err_INVALID_KEY: "Clé invalide : elle commence par lpa_.",
    print_err_NO_ENCRYPTION:
      "Le chiffrement du système n'est pas disponible : la clé ne peut pas être gardée en sécurité.",
    tables: {
      patients: "Patients",
      appointments: "Rendez-vous",
      visits: "Consultations",
      prescriptions: "Ordonnances",
      medical_history: "Antécédents",
      teleconsultations: "Téléconsultations",
      invoices: "Factures",
      clinic_inventory: "Stock",
      lab_samples: "Échantillons",
      lab_results: "Résultats",
      supplier_products: "Produits",
      supplier_orders: "Commandes",
      notifications: "Notifications",
    },
    errors: {
      OFFLINE: "Pas de connexion Internet : l'activation doit se faire en ligne.",
      INVALID_CREDENTIALS: "E-mail ou mot de passe incorrect.",
      INVALID_PASSWORD: "Mot de passe incorrect.",
      INVALID_MFA_CODE: "Code de vérification incorrect.",
      MFA_ENROLLMENT_REQUIRED:
        "Activez d'abord la double authentification sur la plateforme en ligne (Compte › Sécurité).",
      REVERIFY_REQUIRED:
        "Vérification en ligne requise (plus de 30 jours sans connexion, ou trop d'essais). Connectez-vous à Internet puis identifiez-vous.",
      REAUTH_REQUIRED:
        "Votre session a été fermée en ligne (mot de passe modifié ou compte désactivé). Identifiez-vous de nouveau en ligne.",
      TOO_MANY_ATTEMPTS: "Trop d'essais. Patientez quelques minutes avant de réessayer.",
      DEVICE_REVOKED:
        "Cet ordinateur a été révoqué depuis votre compte. Les données locales ont été effacées.",
      LOCAL_PASSWORD_MISMATCH:
        "Votre mot de passe a changé. Déverrouillez d'abord avec l'ancien pour envoyer les modifications en attente.",
      NOT_ACTIVATED: "Cet ordinateur n'est pas encore activé.",
      FORBIDDEN_TABLE: "Cette saisie n'est pas autorisée hors ligne pour votre rôle.",
      NOT_FOUND: "Fiche introuvable sur cet ordinateur.",
      ERROR: "Une erreur est survenue.",
    },
  },
  ar: {
    skip: "الانتقال إلى المحتوى",
    activate_title: "تفعيل هذا الحاسوب",
    activate_desc: "سجّل الدخول لأول مرة بحسابك في ميديلينك. يلزم الاتصال بالإنترنت لهذا التحقق.",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    activate_btn: "التحقق والتفعيل",
    mfa_title: "المصادقة الثنائية",
    mfa_desc: "أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة.",
    mfa_code: "الرمز",
    mfa_btn: "تأكيد",
    unlock_title: "فتح القفل",
    unlock_desc: "الحساب",
    unlock_btn: "فتح فضائي",
    other_account: "استخدام حساب آخر على هذا الحاسوب",
    open_online: "المنصة عبر الإنترنت",
    lock: "قفل",
    sync: "مزامنة",
    search: "بحث…",
    new: "جديد",
    empty: "لا توجد بيانات محلية. قم بالمزامنة عند الاتصال.",
    detail: "التفاصيل",
    offline_note: "حُفظ محلياً، وسيُرسل تلقائياً عند عودة الاتصال.",
    cancel: "إلغاء",
    save: "حفظ",
    online: "متصل",
    offline: "غير متصل",
    pending: "في انتظار الإرسال",
    last_sync: "آخر مزامنة",
    never: "أبداً",
    verified: "تم التحقق من الجهاز في",
    lang: "Français",
    confirm_forget: "حذف كل البيانات المحلية لهذا الحساب من هذا الحاسوب؟",
    group_data: "بياناتي",
    synced: "متزامن",
    update_ready: "الإصدار {v} جاهز. سيُثبَّت عند إعادة التشغيل القادمة.",
    update_mandatory: "تحديث أمني إلزامي {v}: أعد تشغيل ميديلينك لتثبيته.",
    update_mandatory_dl: "جارٍ تنزيل تحديث أمني ({p} %)…",
    update_restart: "إعادة التشغيل الآن",
    update_later: "لاحقاً",
    update_news: "المستجدات",
    help: "المساعدة",
    close: "إغلاق",
    help_title: "مساعدة MediLink Desktop",
    help_activate:
      "التفعيل: يتم أول دخول عبر الإنترنت بحسابك في ميديلينك، مع رمز المصادقة الثنائية للمهنيين.",
    help_unlock:
      "فتح القفل: بعد ذلك، تفتح كلمة المرور التطبيق حتى دون إنترنت. يُطلب تحقق عبر الإنترنت بعد 30 يوماً دون اتصال.",
    help_sync:
      "المزامنة: يُرسَل المرضى والمواعيد والاستشارات والوصفات والنتائج المدخلة دون اتصال عند عودة الشبكة. زر «مزامنة» يفرض الإرسال. إذا عُدّلت بطاقة أيضًا عبر الإنترنت، لا يُستبدل شيء: أنت من يختار النسخة التي تُحفظ.",
    edit: "تعديل",
    conflicts_badge: "{n} تعارض(ات) للحل",
    conflicts_title: "تعديلات متعارضة",
    conflicts_desc:
      "عُدّلت هذه البطاقات أيضًا عبر الإنترنت أثناء عملك دون اتصال. اختر النسخة التي تريد الاحتفاظ بها لكل واحدة.",
    conflict_field: "الحقل",
    conflict_mine: "نسختي (دون اتصال)",
    conflict_theirs: "النسخة على الإنترنت",
    keep_mine: "الاحتفاظ بنسختي",
    keep_theirs: "الاحتفاظ بالنسخة على الإنترنت",
    no_conflicts: "لا توجد تعارضات.",
    choose: "اختر…",
    unsigned_note: "وصفة غير موقّعة: وقّعها على المنصة عبر الإنترنت لتسليمها للمريض.",
    help_security:
      "الأمان: قفل بعد 15 دقيقة من عدم النشاط. يمكن إلغاء حاسوب مفقود من المنصة (الأمان › الحواسيب): تُحذف حينها بياناته المحلية.",
    help_updates:
      "التحديثات: يتم التحقق منها عند كل تشغيل؛ يقترح شريط إعادة التشغيل. لا تُمسّ بياناتك المحلية أبداً.",
    help_online: "مركز المساعدة عبر الإنترنت",
    help_online_note: "يتطلب مركز المساعدة عبر الإنترنت اتصالاً بالإنترنت.",
    print_agent: "حاسوب الطباعة",
    print_agent_desc:
      "يمكن لهذا الحاسوب أن يطبع لكل المخبر على الطابعات المثبتة عليه (بطاقات الفصيلة الدموية، الوثائق، الملصقات). أنشئ الحاسوب في ميديلينك، قائمة المخبر › الطابعات، ثم الصق مفتاحه هنا.",
    print_agent_state: "الحالة:",
    print_agent_key: "مفتاح الحاسوب (lpa_…)",
    print_agent_save: "حفظ المفتاح",
    print_agent_disable: "إيقاف",
    print_agent_printers: "الطابعات المثبتة:",
    print_st_stopped: "غير نشط",
    print_st_running: "نشط",
    print_st_key_refused: "المفتاح مرفوض",
    print_st_unreachable: "تعذر الاتصال بميديلينك",
    print_err_INVALID_KEY: "مفتاح غير صالح: يبدأ بـ lpa_.",
    print_err_NO_ENCRYPTION: "تشفير النظام غير متاح: لا يمكن حفظ المفتاح بأمان.",
    tables: {
      patients: "المرضى",
      appointments: "المواعيد",
      visits: "الاستشارات",
      prescriptions: "الوصفات",
      medical_history: "السوابق",
      teleconsultations: "الاستشارات عن بعد",
      invoices: "الفواتير",
      clinic_inventory: "المخزون",
      lab_samples: "العينات",
      lab_results: "النتائج",
      supplier_products: "المنتجات",
      supplier_orders: "الطلبات",
      notifications: "الإشعارات",
    },
    errors: {
      OFFLINE: "لا يوجد اتصال بالإنترنت: يجب التفعيل عبر الإنترنت.",
      INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      INVALID_PASSWORD: "كلمة المرور غير صحيحة.",
      INVALID_MFA_CODE: "رمز التحقق غير صحيح.",
      MFA_ENROLLMENT_REQUIRED:
        "فعّل أولاً المصادقة الثنائية على المنصة عبر الإنترنت (الحساب › الأمان).",
      REVERIFY_REQUIRED:
        "يلزم التحقق عبر الإنترنت (أكثر من 30 يوماً دون اتصال، أو محاولات كثيرة). اتصل بالإنترنت ثم سجّل الدخول.",
      REAUTH_REQUIRED:
        "أُغلقت جلستك عبر الإنترنت (تغيير كلمة المرور أو تعطيل الحساب). سجّل الدخول من جديد عبر الإنترنت.",
      TOO_MANY_ATTEMPTS: "محاولات كثيرة. انتظر بضع دقائق قبل إعادة المحاولة.",
      DEVICE_REVOKED: "تم إلغاء هذا الحاسوب من حسابك. تم حذف البيانات المحلية.",
      LOCAL_PASSWORD_MISMATCH:
        "تغيّرت كلمة المرور. افتح أولاً بكلمة المرور القديمة لإرسال التعديلات المعلّقة.",
      NOT_ACTIVATED: "هذا الحاسوب غير مفعّل بعد.",
      FORBIDDEN_TABLE: "هذا الإدخال غير مسموح به دون اتصال لدورك.",
      NOT_FOUND: "البطاقة غير موجودة على هذا الحاسوب.",
      ERROR: "حدث خطأ.",
    },
  },
};

let lang = localStorage.getItem("lang") === "ar" ? "ar" : "fr";
const t = (k) => T[lang][k] ?? T.fr[k] ?? k;
const tableName = (tbl) => T[lang].tables[tbl] ?? tbl;
const errText = (res) => T[lang].errors[res.code] ?? res.message ?? T[lang].errors.ERROR;

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document
    .querySelectorAll("[data-i18n-placeholder]")
    .forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
  $("#lang-btn").textContent = t("lang");
  $("#lang-btn-auth").textContent = t("lang");
}
function toggleLang() {
  lang = lang === "ar" ? "fr" : "ar";
  localStorage.setItem("lang", lang);
  applyLang();
  setNetBadge(netOnline);
  renderUpdate();
  $("#auth-error").textContent = "";
  if (!$("#app").hidden) refresh();
}

// ------------------------------------------------------------------ helpers
const $ = (s) => document.querySelector(s);
const show = (sel, on = true) => ($(sel).hidden = !on);
const fmtDate = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d)) return String(v);
  const hasTime = /T\d{2}:\d{2}/.test(String(v)) && !/T00:00:00/.test(String(v));
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "fr-DZ", {
    dateStyle: "medium",
    ...(hasTime ? { timeStyle: "short" } : {}),
  }).format(d);
};
const isDateKey = (k) => /(_at|_date|^date_of_birth|requested_at|occurred_at)$/.test(k);
const display = (k, v) =>
  v == null
    ? ""
    : isDateKey(k)
      ? fmtDate(v)
      : typeof v === "object"
        ? JSON.stringify(v)
        : (VALUES[lang]?.[v] ?? String(v));

/** Useful columns per table (others are visible in the detail panel). */
const COLUMNS = {
  patients: ["full_name", "phone", "date_of_birth", "gender", "blood_type", "allergies"],
  appointments: ["requested_at", "patient_name", "patient_phone", "reason", "status"],
  visits: ["visit_date", "diagnosis", "symptoms"],
  prescriptions: ["created_at", "medication", "dosage", "frequency", "duration"],
  medical_history: ["occurred_at", "type", "description"],
  teleconsultations: ["scheduled_at", "patient_name", "status", "payment_status"],
  invoices: ["created_at", "invoice_number", "patient_name", "total", "currency", "status"],
  clinic_inventory: ["name", "category", "quantity", "unit", "expiry_date", "batch_number"],
  lab_samples: ["collected_at", "sample_code", "patient_name", "test_type", "urgency", "status"],
  lab_results: ["observed_at", "analyte", "value", "unit", "flag", "status"],
  supplier_products: ["name", "category", "unit_price", "currency", "stock"],
  supplier_orders: ["created_at", "order_number", "buyer_name", "total", "status"],
  notifications: ["created_at", "title", "body"],
};
/** Column and value labels (fallback: the raw column name). */
const LABELS = {
  fr: {
    full_name: "Nom",
    phone: "Téléphone",
    date_of_birth: "Naissance",
    gender: "Sexe",
    blood_type: "Groupe sanguin",
    allergies: "Allergies",
    requested_at: "Date",
    patient_name: "Patient",
    patient_phone: "Téléphone",
    reason: "Motif",
    status: "Statut",
    visit_date: "Date",
    diagnosis: "Diagnostic",
    symptoms: "Symptômes",
    created_at: "Créé le",
    medication: "Médicament",
    dosage: "Posologie",
    frequency: "Fréquence",
    duration: "Durée",
    occurred_at: "Date",
    type: "Type",
    description: "Description",
    scheduled_at: "Prévue le",
    payment_status: "Paiement",
    invoice_number: "N° facture",
    total: "Total",
    currency: "Devise",
    name: "Nom",
    category: "Catégorie",
    quantity: "Quantité",
    unit: "Unité",
    expiry_date: "Péremption",
    batch_number: "Lot",
    collected_at: "Prélevé le",
    sample_code: "Code",
    test_type: "Analyse",
    urgency: "Urgence",
    observed_at: "Date",
    analyte: "Paramètre",
    value: "Valeur",
    flag: "Alerte",
    unit_price: "Prix",
    stock: "Stock",
    order_number: "N° commande",
    buyer_name: "Client",
    title: "Titre",
    body: "Message",
    notes: "Notes",
    address: "Adresse",
    wilaya_code: "Wilaya",
  },
  ar: {
    full_name: "الاسم",
    phone: "الهاتف",
    date_of_birth: "تاريخ الميلاد",
    gender: "الجنس",
    blood_type: "فصيلة الدم",
    allergies: "الحساسية",
    requested_at: "التاريخ",
    patient_name: "المريض",
    patient_phone: "الهاتف",
    reason: "السبب",
    status: "الحالة",
    visit_date: "التاريخ",
    diagnosis: "التشخيص",
    symptoms: "الأعراض",
    created_at: "أُنشئ في",
    medication: "الدواء",
    dosage: "الجرعة",
    frequency: "التكرار",
    duration: "المدة",
    occurred_at: "التاريخ",
    type: "النوع",
    description: "الوصف",
    scheduled_at: "الموعد",
    payment_status: "الدفع",
    invoice_number: "رقم الفاتورة",
    total: "المجموع",
    currency: "العملة",
    name: "الاسم",
    category: "الفئة",
    quantity: "الكمية",
    unit: "الوحدة",
    expiry_date: "انتهاء الصلاحية",
    batch_number: "الدفعة",
    collected_at: "تاريخ الأخذ",
    sample_code: "الرمز",
    test_type: "التحليل",
    urgency: "الاستعجال",
    observed_at: "التاريخ",
    analyte: "المؤشر",
    value: "القيمة",
    flag: "تنبيه",
    unit_price: "السعر",
    stock: "المخزون",
    order_number: "رقم الطلب",
    buyer_name: "الزبون",
    title: "العنوان",
    body: "الرسالة",
    notes: "ملاحظات",
    address: "العنوان",
    wilaya_code: "الولاية",
  },
};
const VALUES = {
  fr: {
    male: "Homme",
    female: "Femme",
    pending: "En attente",
    confirmed: "Confirmé",
    cancelled: "Annulé",
    completed: "Terminé",
    paid: "Payé",
    none: "—",
    collected: "Prélevé",
    received: "Reçu",
    in_progress: "En analyse",
    analyzed: "Analysé",
    validated: "Validé",
    rejected: "Non conforme",
  },
  ar: {
    male: "ذكر",
    female: "أنثى",
    pending: "قيد الانتظار",
    confirmed: "مؤكد",
    cancelled: "ملغى",
    completed: "منتهٍ",
    paid: "مدفوع",
    none: "—",
    collected: "مأخوذة",
    received: "مستلمة",
    in_progress: "قيد التحليل",
    analyzed: "تم التحليل",
    validated: "مُصادق عليها",
    rejected: "غير مطابقة",
  },
};
const colLabel = (k) => LABELS[lang][k] ?? k.replace(/_/g, " ");

const HIDDEN = new Set([
  "id",
  "doctor_id",
  "user_id",
  "patient_id",
  "supplier_id",
  "clinic_id",
  "_pending",
  "confidential_note",
]);

/** Offline creation forms. */
const FORMS = {
  patients: [
    {
      name: "full_name",
      type: "text",
      required: true,
      label: { fr: "Nom complet", ar: "الاسم الكامل" },
    },
    { name: "phone", type: "tel", label: { fr: "Téléphone", ar: "الهاتف" } },
    {
      name: "date_of_birth",
      type: "date",
      label: { fr: "Date de naissance", ar: "تاريخ الميلاد" },
    },
    {
      name: "gender",
      type: "select",
      options: ["male", "female"],
      label: { fr: "Sexe", ar: "الجنس" },
    },
    { name: "allergies", type: "text", label: { fr: "Allergies", ar: "الحساسية" } },
  ],
  appointments: [
    { name: "patient_name", type: "text", required: true, label: { fr: "Patient", ar: "المريض" } },
    {
      name: "patient_phone",
      type: "tel",
      required: true,
      label: { fr: "Téléphone", ar: "الهاتف" },
    },
    {
      name: "requested_at",
      type: "datetime-local",
      required: true,
      label: { fr: "Date et heure", ar: "التاريخ والساعة" },
    },
    { name: "reason", type: "text", label: { fr: "Motif", ar: "السبب" } },
  ],
  // D5: consultations, unsigned prescriptions and lab results entered offline.
  visits: [
    {
      name: "patient_id",
      type: "ref",
      ref: "patients",
      refLabel: (r) => r.full_name,
      required: true,
      label: { fr: "Patient", ar: "المريض" },
    },
    { name: "symptoms", type: "text", label: { fr: "Symptômes", ar: "الأعراض" } },
    { name: "diagnosis", type: "text", label: { fr: "Diagnostic", ar: "التشخيص" } },
    { name: "notes", type: "text", label: { fr: "Notes", ar: "ملاحظات" } },
  ],
  prescriptions: [
    {
      name: "patient_id",
      type: "ref",
      ref: "patients",
      refLabel: (r) => r.full_name,
      required: true,
      label: { fr: "Patient", ar: "المريض" },
    },
    { name: "medication", type: "text", required: true, label: { fr: "Médicament", ar: "الدواء" } },
    { name: "dosage", type: "text", label: { fr: "Posologie", ar: "الجرعة" } },
    { name: "frequency", type: "text", label: { fr: "Fréquence", ar: "التكرار" } },
    { name: "duration", type: "text", label: { fr: "Durée", ar: "المدة" } },
  ],
  lab_results: [
    {
      name: "sample_id",
      type: "ref",
      ref: "lab_samples",
      refLabel: (r) => [r.sample_code, r.patient_name, r.test_type].filter(Boolean).join(" · "),
      required: true,
      label: { fr: "Échantillon", ar: "العينة" },
    },
    { name: "analyte", type: "text", required: true, label: { fr: "Paramètre", ar: "المؤشر" } },
    { name: "value", type: "text", required: true, label: { fr: "Valeur", ar: "القيمة" } },
    { name: "unit", type: "text", label: { fr: "Unité", ar: "الوحدة" } },
    { name: "ref_text", type: "text", label: { fr: "Valeurs de référence", ar: "القيم المرجعية" } },
  ],
};

/** Offline edit forms (D5): only tables synchronised with updated_at. */
const EDIT_FORMS = {
  patients: [
    ...FORMS.patients,
    { name: "address", type: "text", label: { fr: "Adresse", ar: "العنوان" } },
  ],
  appointments: [
    {
      name: "requested_at",
      type: "datetime-local",
      required: true,
      label: { fr: "Date et heure", ar: "التاريخ والساعة" },
    },
    { name: "reason", type: "text", label: { fr: "Motif", ar: "السبب" } },
    {
      name: "status",
      type: "select",
      options: ["pending", "confirmed", "cancelled", "completed"],
      label: { fr: "Statut", ar: "الحالة" },
    },
  ],
  lab_samples: [
    {
      name: "status",
      type: "select",
      options: ["collected", "received", "in_progress", "analyzed", "rejected"],
      label: { fr: "Statut", ar: "الحالة" },
    },
    { name: "notes", type: "text", label: { fr: "Notes", ar: "ملاحظات" } },
  ],
};

// ------------------------------------------------------------------ state
let status = null;
let current = null;
let rows = [];

// ------------------------------------------------------------------ auth flow
async function boot() {
  applyLang();
  const res = await api.info();
  const info = res.data;
  appVersion = info.version;
  $("#version").textContent = `v${info.version}`;
  setNetBadge(info.online);
  show("#auth");
  show("#app", false);
  // Activated and still inside its offline period: the password unlocks.
  // Otherwise (new computer, or online verification required) sign in online;
  // the local data of the same account is kept.
  const canUnlock = info.activated && !info.reverify;
  show("#activate-form", !canUnlock);
  show("#unlock-form", canUnlock);
  show("#mfa-form", false);
  $("#unlock-email").textContent = info.email ?? "";
  if (info.reverify && info.email) $("#activate-form [name=email]").value = info.email;
  $("#auth-error").textContent = info.reverify ? T[lang].errors.REVERIFY_REQUIRED : "";
  (canUnlock
    ? $("#unlock-form [name=password]")
    : $(info.reverify ? "#activate-form [name=password]" : "#activate-form [name=email]")
  ).focus();
}

let netOnline = navigator.onLine;
function setNetBadge(online) {
  netOnline = online;
  const b = $("#net-badge");
  b.textContent = online ? t("online") : t("offline");
  b.className = `badge ${online ? "ok" : "off"}`;
}

async function withBusy(form, fn) {
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  $("#auth-error").textContent = "";
  try {
    await fn();
  } finally {
    btn.disabled = false;
  }
}

$("#activate-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  withBusy(f, async () => {
    const res = await api.activate({ email: f.email.value.trim(), password: f.password.value });
    if (!res.ok) return ($("#auth-error").textContent = errText(res));
    if (res.data.status === "mfa_required") {
      show("#activate-form", false);
      show("#mfa-form");
      $("#mfa-form [name=code]").focus();
      return;
    }
    f.reset();
    enterApp();
  });
});

$("#mfa-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  withBusy(f, async () => {
    const res = await api.verifyMfa({ code: f.code.value });
    if (!res.ok) return ($("#auth-error").textContent = errText(res));
    f.reset();
    $("#activate-form").reset();
    enterApp();
  });
});

$("#unlock-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  withBusy(f, async () => {
    const res = await api.unlock({ password: f.password.value });
    if (!res.ok) {
      $("#auth-error").textContent = errText(res);
      if (["DEVICE_REVOKED", "REVERIFY_REQUIRED", "REAUTH_REQUIRED"].includes(res.code))
        setTimeout(boot, 2500);
      return;
    }
    f.reset();
    enterApp();
  });
});

$("#forget-btn").addEventListener("click", async () => {
  if (!confirm(t("confirm_forget"))) return;
  await api.forget();
  boot();
});

// ------------------------------------------------------------------ workspace
async function enterApp() {
  show("#auth", false);
  show("#app");
  await refresh();
  if (status?.online) sync();
}

async function refresh() {
  const res = await api.status();
  if (!res.ok) return;
  status = res.data;
  if (!status.unlocked) return boot();
  const p = status.profile;
  $("#who").textContent = p.full_name || p.email;
  const conn = $("#conn-badge");
  conn.textContent = status.online ? t("online") : t("offline");
  conn.className = `badge ${status.online ? "ok" : "off"}`;
  const conflicts = status.pending.filter((p) => p.status === "conflict").length;
  const pending = status.pending.length - conflicts;
  $("#pending-badge").hidden = pending === 0;
  $("#pending-badge").textContent = `${pending} ${t("pending")}`;
  $("#conflict-btn").hidden = conflicts === 0;
  $("#conflict-btn").textContent = t("conflicts_badge").replace("{n}", conflicts);
  $("#sync-btn").disabled = !status.online;
  const last = status.syncStates
    .map((s) => s.last_sync)
    .filter(Boolean)
    .sort()
    .pop();
  $("#sync-info").textContent = `${t("last_sync")} : ${last ? fmtDate(last) : t("never")}`;

  const nav = $("#nav");
  nav.replaceChildren();
  const g = document.createElement("div");
  g.className = "group";
  g.textContent = t("group_data");
  nav.append(g);
  for (const tbl of status.datasets) {
    const b = document.createElement("button");
    b.type = "button";
    const name = document.createElement("span");
    name.textContent = tableName(tbl);
    const c = document.createElement("span");
    c.className = "count";
    c.textContent = status.counts[tbl] ?? 0;
    b.append(name, c);
    if (tbl === current) b.setAttribute("aria-current", "page");
    b.addEventListener("click", () => openTable(tbl));
    nav.append(b);
  }
  if (!current || !status.datasets.includes(current)) current = status.datasets[0] ?? null;
  if (current) await openTable(current, false);
  else {
    $("#table-title").textContent = "";
    $("#table-wrap").replaceChildren();
    show("#empty");
  }
}

async function openTable(tbl, rerenderNav = true) {
  current = tbl;
  if (rerenderNav) {
    document.querySelectorAll("#nav button").forEach((b, i) => {
      if (status.datasets[i] === tbl) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
  }
  $("#table-title").textContent = tableName(tbl);
  show("#new-btn", status.writable.includes(tbl));
  show("#detail", false);
  const res = await api.list({ tbl });
  rows = res.ok ? res.data : [];
  renderTable();
}

function renderTable() {
  const q = $("#search").value.trim().toLowerCase();
  const visible = q ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)) : rows;
  const cols =
    COLUMNS[current] ??
    Object.keys(rows[0] ?? {})
      .filter((k) => !HIDDEN.has(k))
      .slice(0, 6);
  show("#empty", visible.length === 0);
  if (!visible.length) return $("#table-wrap").replaceChildren();

  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  cols.forEach((c) => {
    const th = document.createElement("th");
    th.textContent = colLabel(c);
    head.append(th);
  });
  const body = table.createTBody();
  for (const r of visible.slice(0, 1000)) {
    const tr = body.insertRow();
    if (r._pending) tr.className = "pending";
    cols.forEach((c) => {
      // <bdi>: phone numbers, codes and Latin names keep their own direction in RTL
      const bdi = document.createElement("bdi");
      bdi.textContent = display(c, r[c]);
      tr.insertCell().append(bdi);
    });
    tr.addEventListener("click", () => showDetail(r));
  }
  $("#table-wrap").replaceChildren(table);
}

let selected = null;
function showDetail(r) {
  selected = r;
  show("#detail-edit", status.editable.includes(current) && Boolean(EDIT_FORMS[current]));
  const dl = $("#detail-body");
  dl.replaceChildren();
  for (const [k, v] of Object.entries(r)) {
    if (HIDDEN.has(k) || v == null || v === "") continue;
    const dt = document.createElement("dt");
    dt.textContent = colLabel(k);
    const dd = document.createElement("dd");
    const bdi = document.createElement("bdi");
    bdi.textContent = display(k, v);
    dd.append(bdi);
    dl.append(dt, dd);
  }
  show("#detail");
}

async function sync() {
  const btn = $("#sync-btn");
  btn.disabled = true;
  const res = await api.sync();
  btn.disabled = false;
  if (!res.ok && res.code !== "OFFLINE") alert(errText(res));
  await refresh();
}

// ------------------------------------------------------------------ create dialog
/** ISO date to the value of a datetime-local / date input. */
function inputValue(type, v) {
  if (v == null) return "";
  if (type === "datetime-local") {
    const d = new Date(v);
    if (isNaN(d)) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  if (type === "date") return String(v).slice(0, 10);
  return String(v);
}

let editing = null; // record being edited, null when creating
async function openForm(record = null) {
  editing = record;
  const fields = record ? EDIT_FORMS[current] : FORMS[current];
  if (!fields) return;
  $("#create-title").textContent = `${record ? t("edit") : t("new")} — ${tableName(current)}`;
  show("#unsigned-note", !record && current === "prescriptions");
  const wrap = $("#create-fields");
  wrap.replaceChildren();
  for (const f of fields) {
    const label = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = f.label[lang] ?? f.label.fr;
    let input;
    if (f.type === "select" || f.type === "ref") {
      input = document.createElement("select");
      input.append(new Option(f.type === "ref" ? t("choose") : "—", ""));
      if (f.type === "ref") {
        const res = await api.list({ tbl: f.ref });
        for (const r of res.ok ? res.data : [])
          input.append(new Option(f.refLabel(r) || r.id, r.id));
      } else {
        f.options.forEach((o) => input.append(new Option(VALUES[lang]?.[o] ?? o, o)));
      }
    } else {
      input = document.createElement("input");
      input.type = f.type;
    }
    input.name = f.name;
    input.required = Boolean(f.required);
    if (record) input.value = inputValue(f.type, record[f.name]);
    label.append(span, input);
    wrap.append(label);
  }
  $("#create-dialog").showModal();
}
const openCreate = () => openForm(null);

$("#create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const data = Object.fromEntries(form.entries());
  let res;
  if (editing) {
    // Only the fields actually changed are sent (smaller conflicts).
    const patch = {};
    for (const f of EDIT_FORMS[current]) {
      const after = String(form.get(f.name) ?? "");
      if (inputValue(f.type, editing[f.name]) === after) continue;
      patch[f.name] =
        after === "" ? null : f.type === "datetime-local" ? new Date(after).toISOString() : after;
    }
    if (!Object.keys(patch).length) return $("#create-dialog").close();
    res = await api.update({ tbl: current, id: editing.id, patch });
  } else {
    for (const k of Object.keys(data)) if (data[k] === "") delete data[k];
    if (data.requested_at) data.requested_at = new Date(data.requested_at).toISOString();
    if (current === "appointments") data.status = "pending";
    res = await api.create({ tbl: current, row: data });
  }
  if (!res.ok) return alert(errText(res));
  $("#create-dialog").close();
  show("#detail", false);
  await refresh();
});
$("#create-cancel").addEventListener("click", () => $("#create-dialog").close());

// ------------------------------------------------------------------ updates
let update = null;
let updateDismissed = false;
function renderUpdate(u = update) {
  update = u;
  const ready = u?.state === "ready";
  const mandatory = Boolean(u?.mandatory);
  const visible =
    (ready && (mandatory || !updateDismissed)) || (mandatory && u?.state === "downloading");
  show("#update-banner", visible);
  if (!visible) return;
  const fill = (k) =>
    t(k)
      .replace("{v}", u.version ?? "")
      .replace("{p}", String(u.percent ?? 0));
  $("#update-text").textContent = ready
    ? fill(mandatory ? "update_mandatory" : "update_ready")
    : fill("update_mandatory_dl");
  $("#update-notes").textContent = (lang === "ar" ? u.notes?.ar : "") || u.notes?.fr || "";
  show("#update-install", ready);
  show("#update-later", ready && !mandatory);
}
$("#update-install").addEventListener("click", async () => {
  $("#update-install").disabled = true;
  const res = await api.installUpdate();
  if (!res.ok) $("#update-install").disabled = false;
});
$("#update-news").addEventListener("click", () =>
  api.openOnline({
    pathname: `/aide/nouveautes?version=${encodeURIComponent(update?.version ?? "")}`,
  }),
);
$("#update-later").addEventListener("click", () => {
  updateDismissed = true;
  renderUpdate();
});
api.on("update:status", renderUpdate);
api.updateStatus().then((res) => res.ok && renderUpdate(res.data));

// ------------------------------------------------------------------ wiring
$("#search").addEventListener("input", renderTable);
$("#sync-btn").addEventListener("click", sync);
$("#new-btn").addEventListener("click", openCreate);
$("#detail-close").addEventListener("click", () => show("#detail", false));
$("#detail-edit").addEventListener("click", () => selected && openForm(selected));
$("#conflict-btn").addEventListener("click", openConflicts);
$("#conflict-close").addEventListener("click", () => $("#conflict-dialog").close());

// ------------------------------------------------------------------ conflicts (D7)
const SKIP_DIFF = new Set(["updated_at", "created_at", "_pending", "id"]);
async function openConflicts() {
  const res = await api.conflicts();
  const list = $("#conflict-list");
  list.replaceChildren();
  const items = res.ok ? res.data : [];
  if (!items.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = t("no_conflicts");
    list.append(p);
  }
  for (const c of items) {
    const box = document.createElement("section");
    box.className = "conflict";
    const h = document.createElement("h3");
    h.textContent = `${tableName(c.tbl)} — ${c.theirs?.full_name ?? c.theirs?.patient_name ?? c.theirs?.sample_code ?? c.record_id}`;
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const k of ["conflict_field", "conflict_mine", "conflict_theirs"]) {
      const th = document.createElement("th");
      th.textContent = t(k);
      head.append(th);
    }
    const body = table.createTBody();
    for (const k of Object.keys(c.mine).filter((k) => !SKIP_DIFF.has(k))) {
      const tr = body.insertRow();
      if (String(c.mine[k] ?? "") !== String(c.theirs?.[k] ?? "")) tr.className = "diff";
      for (const v of [colLabel(k), display(k, c.mine[k]), display(k, c.theirs?.[k])]) {
        const bdi = document.createElement("bdi");
        bdi.textContent = v;
        tr.insertCell().append(bdi);
      }
    }
    const actions = document.createElement("div");
    actions.className = "row-end";
    for (const [choice, label, cls] of [
      ["theirs", "keep_theirs", "ghost"],
      ["mine", "keep_mine", "primary"],
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = t(label);
      b.addEventListener("click", async () => {
        const r = await api.resolve({ seq: c.seq, choice });
        if (!r.ok) return alert(errText(r));
        await refresh();
        await openConflicts();
      });
      actions.append(b);
    }
    box.append(h, table, actions);
    list.append(box);
  }
  if (!$("#conflict-dialog").open) $("#conflict-dialog").showModal();
}
$("#lock-btn").addEventListener("click", async () => {
  await api.lock();
  boot();
});
$("#open-online").addEventListener("click", () => api.openOnline({ pathname: "/" }));

// ------------------------------------------------------------------ help
// Offline essentials in the app; the full help centre is on the platform.
let appVersion = "";
const openHelp = () => $("#help-dialog").showModal();
$("#help-btn").addEventListener("click", openHelp);
$("#help-btn-auth").addEventListener("click", openHelp);
$("#help-close").addEventListener("click", () => $("#help-dialog").close());
$("#help-online").addEventListener("click", () => {
  $("#help-dialog").close();
  api.openOnline({ pathname: `/aide?source=desktop&version=${encodeURIComponent(appVersion)}` });
});
// ------------------------------------------------------------------ print agent
// This computer prints for the whole lab on its own printers (L5).
async function showPrintStatus(status) {
  const st = status ?? (await api.printAgentStatus()).data ?? {};
  $("#print-state").textContent = t(`print_st_${st.state ?? "stopped"}`);
  $("#print-printers").textContent = st.printers?.length
    ? `${t("print_agent_printers")} ${st.printers.join(", ")}`
    : "";
}
$("#print-btn").addEventListener("click", async () => {
  $("#print-error").textContent = "";
  $("#print-key").value = "";
  await showPrintStatus();
  $("#print-dialog").showModal();
});
$("#print-close").addEventListener("click", () => $("#print-dialog").close());
$("#print-save").addEventListener("click", async () => {
  const res = await api.printAgentConfigure({ key: $("#print-key").value });
  if (!res.ok) {
    $("#print-error").textContent = t(`print_err_${res.code}`);
    return;
  }
  $("#print-key").value = "";
  await showPrintStatus();
});
$("#print-disable").addEventListener("click", async () => {
  await api.printAgentDisable();
  await showPrintStatus();
});
api.on("printAgent:status", (st) => {
  if ($("#print-dialog").open) $("#print-state").textContent = t(`print_st_${st.state}`);
});

$("#lang-btn").addEventListener("click", toggleLang);
$("#lang-btn-auth").addEventListener("click", toggleLang);
api.on("session:locked", () => boot());
api.on("sync:done", () => refresh());
window.addEventListener("online", () => setNetBadge(true));
window.addEventListener("offline", () => setNetBadge(false));

boot();
