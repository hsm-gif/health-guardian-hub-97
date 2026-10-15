// guide: "Comment ça marche" page and built-in FAQ by audience (É10). Only
// features that exist in the platform; no price, certification or medical
// promise.
import type { DictModule } from "./types";

export const guide: DictModule = {
  fr: {
    how_title: "Comment ça marche",
    how_intro:
      "Une même plateforme pour chacun, avec un rôle et des accès précis. Choisissez votre profil.",
    how_tab_patients: "Patients",
    how_tab_doctors: "Médecins",
    how_tab_pharmacies: "Pharmacies",
    how_tab_labs: "Laboratoires",
    how_tab_clinics: "Cliniques",
    how_step: "Étape {n}",
    how_patients_lead:
      "Trouver un médecin, consulter et suivre sa santé, sans multiplier les déplacements.",
    how_patients_1_t: "Trouvez un médecin",
    how_patients_1_d:
      "Cherchez par wilaya, commune, spécialité ou langue parlée, et voyez la prochaine disponibilité.",
    how_patients_2_t: "Réservez un créneau",
    how_patients_2_d:
      "Choisissez l'horaire et le motif. Si tout est pris, inscrivez-vous sur la liste d'attente.",
    how_patients_3_t: "Consultez au cabinet ou en vidéo",
    how_patients_3_d:
      "La téléconsultation se fait depuis le téléphone, sans application à installer.",
    how_patients_4_t: "Retrouvez ordonnances et résultats",
    how_patients_4_d:
      "L'ordonnance porte un code à présenter en pharmacie ; les résultats d'analyse arrivent par lien sécurisé.",
    how_patients_cta: "Trouver un médecin",
    how_doctors_lead:
      "Un cabinet complet : agenda, dossier, ordonnances, téléconsultation, même hors ligne.",
    how_doctors_1_t: "Faites vérifier votre compte",
    how_doctors_1_d:
      "Identité et carte professionnelle sont vérifiées par l'équipe ; la double authentification est obligatoire.",
    how_doctors_2_t: "Ouvrez votre agenda",
    how_doctors_2_d:
      "Horaires, absences et motifs de consultation ; une secrétaire peut gérer l'agenda sans accès au dossier médical.",
    how_doctors_3_t: "Consultez et prescrivez",
    how_doctors_3_d:
      "Dossier du patient, modèles par spécialité, ordonnance signée, carnet de vaccination.",
    how_doctors_4_t: "Partagez avec un confrère",
    how_doctors_4_d:
      "Le dossier se partage en lecture seule, avec une date de fin, et le partage se retire à tout moment.",
    how_doctors_cta: "Créer un compte professionnel",
    how_pharmacies_lead: "Recevoir des ordonnances fiables et les délivrer en quelques secondes.",
    how_pharmacies_1_t: "Inscrivez votre officine",
    how_pharmacies_1_d: "Le compte du pharmacien est vérifié par l'équipe avant toute utilisation.",
    how_pharmacies_2_t: "Scannez l'ordonnance",
    how_pharmacies_2_d:
      "Le code présenté par le patient ouvre l'ordonnance signée, et rien d'autre du dossier.",
    how_pharmacies_3_t: "Confirmez la délivrance",
    how_pharmacies_3_d: "Chaque délivrance est enregistrée dans votre historique et tracée.",
    how_pharmacies_4_t: "Écrivez au médecin",
    how_pharmacies_4_d:
      "Une question sur une prescription ? Contactez directement le médecin traitant.",
    how_pharmacies_cta: "Inscrire ma pharmacie",
    how_labs_lead: "Des prélèvements aux résultats signés, transmis au médecin et au patient.",
    how_labs_1_t: "Enregistrez les prélèvements",
    how_labs_1_d: "Étiquettes à code QR imprimées depuis vos modèles.",
    how_labs_2_t: "Saisissez ou importez les résultats",
    how_labs_2_d: "À la main, ou depuis vos automates (HL7, ASTM).",
    how_labs_3_t: "Signez et publiez",
    how_labs_3_d: "Le biologiste signe ; le médecin traitant voit les résultats de son patient.",
    how_labs_4_t: "Le patient reçoit ses résultats",
    how_labs_4_d: "Par un lien et un code personnel envoyés par SMS, si le patient l'a accepté.",
    how_labs_cta: "Nous contacter",
    how_clinics_lead: "Organiser l'équipe, l'accueil et la gestion de la clinique au même endroit.",
    how_clinics_1_t: "Invitez votre équipe",
    how_clinics_1_d:
      "Médecins, infirmières et personnel reçoivent une invitation par e-mail, chacun avec son rôle.",
    how_clinics_2_t: "Gérez l'accueil",
    how_clinics_2_d: "File d'attente et écran d'appel pour la salle d'attente.",
    how_clinics_3_t: "Suivez la clinique",
    how_clinics_3_d: "Stock et pharmacie, comptabilité, statistiques d'activité.",
    how_clinics_4_t: "Gardez la main sur les données",
    how_clinics_4_d:
      "L'IA s'active clinique par clinique, et les données s'exportent à tout moment.",
    how_clinics_cta: "Demander une démonstration",
    faqx_title: "Questions fréquentes",
    faqx_more: "Autres questions",
    faqx_cat_patients: "Patients",
    faqx_cat_doctors: "Médecins",
    faqx_cat_pharmacies: "Pharmacies",
    faqx_cat_labs: "Laboratoires",
    faqx_cat_security: "Sécurité et confidentialité",
    faqx_patients_1_q: "Comment prendre rendez-vous ?",
    faqx_patients_1_a:
      "Ouvrez « Trouver un médecin », choisissez un praticien puis un créneau libre. Si aucun créneau ne convient, inscrivez-vous sur la liste d'attente : vous serez prévenu si une place se libère.",
    faqx_patients_2_q: "Comment se passe une téléconsultation ?",
    faqx_patients_2_a:
      "À l'heure prévue, ouvrez le lien de la consultation depuis votre téléphone ou votre ordinateur. Le médecin vous fait entrer depuis la salle d'attente. Aucune application n'est à installer.",
    faqx_patients_3_q: "Où retrouver mes ordonnances et mes résultats ?",
    faqx_patients_3_a:
      "Dans votre espace patient. L'ordonnance porte un code à présenter en pharmacie ; les résultats d'analyse vous parviennent aussi par un lien et un code personnel.",
    faqx_patients_4_q: "Puis-je refuser les SMS ou exporter mes données ?",
    faqx_patients_4_a:
      "Oui. La page « Mes données » permet de gérer vos consentements et de télécharger vos données, comme le prévoit la loi 18-07.",
    faqx_doctors_1_q: "Comment mon compte est-il vérifié ?",
    faqx_doctors_1_a:
      "L'équipe vérifie votre identité et votre carte professionnelle. Tant que la vérification n'est pas faite, vous n'avez pas accès aux dossiers.",
    faqx_doctors_2_q: "Ma secrétaire voit-elle mes dossiers ?",
    faqx_doctors_2_a:
      "Non. Elle gère votre agenda, vos horaires et la file d'attente, et peut imprimer une ordonnance, mais n'accède jamais au dossier médical.",
    faqx_doctors_3_q: "Puis-je travailler sans connexion ?",
    faqx_doctors_3_a:
      "Oui. Les derniers dossiers ouverts restent lisibles hors ligne, chiffrés sur votre appareil et effacés à la déconnexion. L'application de bureau permet aussi la saisie hors ligne, synchronisée au retour du réseau.",
    faqx_pharmacies_1_q: "Que voit le pharmacien ?",
    faqx_pharmacies_1_a:
      "Uniquement l'ordonnance ouverte avec le code du patient, jamais le reste du dossier.",
    faqx_pharmacies_2_q: "Comment l'officine est-elle vérifiée ?",
    faqx_pharmacies_2_a:
      "Après l'inscription, l'équipe vérifie le compte du pharmacien, comme pour les médecins.",
    faqx_labs_1_q: "Le laboratoire voit-il le dossier du patient ?",
    faqx_labs_1_a:
      "Non. Le laboratoire voit ses propres analyses et l'identité du patient, rien d'autre.",
    faqx_labs_2_q: "Peut-on relier nos automates ?",
    faqx_labs_2_a: "Oui, les résultats peuvent être reçus aux formats HL7 et ASTM.",
    faqx_security_1_q: "Qui peut lire mon dossier médical ?",
    faqx_security_1_a:
      "Votre médecin traitant, et les médecins avec qui il le partage. Les administrateurs de la plateforme et des cliniques n'y ont pas accès.",
    faqx_security_2_q: "Comment les accès sont-ils protégés ?",
    faqx_security_2_a:
      "La double authentification est obligatoire pour les professionnels, et les accès aux dossiers sont inscrits dans un journal.",
    faqx_security_3_q: "Mes données hors ligne sont-elles protégées ?",
    faqx_security_3_a:
      "Oui. Elles sont chiffrées sur l'appareil, liées à votre compte et effacées à la déconnexion.",
  },
  ar: {
    how_title: "كيف يعمل",
    how_intro: "منصة واحدة للجميع، لكل دور صلاحيات محددة. اختر صفتك.",
    how_tab_patients: "المرضى",
    how_tab_doctors: "الأطباء",
    how_tab_pharmacies: "الصيدليات",
    how_tab_labs: "المختبرات",
    how_tab_clinics: "العيادات",
    how_step: "الخطوة {n}",
    how_patients_lead: "ابحث عن طبيب، استشر وتابع صحتك دون تنقلات كثيرة.",
    how_patients_1_t: "ابحث عن طبيب",
    how_patients_1_d: "ابحث حسب الولاية أو البلدية أو التخصص أو اللغة، واطّلع على أقرب موعد متاح.",
    how_patients_2_t: "احجز موعدًا",
    how_patients_2_d: "اختر الوقت وسبب الزيارة. إن كانت المواعيد ممتلئة، سجّل في قائمة الانتظار.",
    how_patients_3_t: "استشر في العيادة أو بالفيديو",
    how_patients_3_d: "تتم الاستشارة عن بُعد من الهاتف دون تثبيت أي تطبيق.",
    how_patients_4_t: "اعثر على وصفاتك ونتائجك",
    how_patients_4_d: "تحمل الوصفة رمزًا تقدّمه في الصيدلية، وتصلك نتائج التحاليل عبر رابط آمن.",
    how_patients_cta: "ابحث عن طبيب",
    how_doctors_lead: "عيادة كاملة: المواعيد، الملف، الوصفات، الاستشارة عن بُعد، حتى دون اتصال.",
    how_doctors_1_t: "وثّق حسابك",
    how_doctors_1_d: "يتحقق الفريق من هويتك وبطاقتك المهنية، والمصادقة الثنائية إلزامية.",
    how_doctors_2_t: "افتح جدول مواعيدك",
    how_doctors_2_d:
      "أوقات العمل والغيابات وأسباب الزيارة؛ يمكن للسكرتيرة إدارة المواعيد دون الاطلاع على الملف الطبي.",
    how_doctors_3_t: "افحص وصِف العلاج",
    how_doctors_3_d: "ملف المريض، نماذج حسب التخصص، وصفة موقّعة، دفتر التلقيح.",
    how_doctors_4_t: "شارك الملف مع زميل",
    how_doctors_4_d: "يُشارك الملف للقراءة فقط مع تاريخ انتهاء، ويمكن سحب المشاركة في أي وقت.",
    how_doctors_cta: "إنشاء حساب مهني",
    how_pharmacies_lead: "استقبل وصفات موثوقة واصرفها في ثوانٍ.",
    how_pharmacies_1_t: "سجّل صيدليتك",
    how_pharmacies_1_d: "يتحقق الفريق من حساب الصيدلي قبل أي استعمال.",
    how_pharmacies_2_t: "امسح الوصفة",
    how_pharmacies_2_d: "الرمز الذي يقدّمه المريض يفتح الوصفة الموقّعة فقط، لا شيء آخر من الملف.",
    how_pharmacies_3_t: "أكّد الصرف",
    how_pharmacies_3_d: "يُسجَّل كل صرف في سجلّك ويُتتبَّع.",
    how_pharmacies_4_t: "راسل الطبيب",
    how_pharmacies_4_d: "سؤال حول وصفة؟ تواصل مباشرة مع الطبيب المعالج.",
    how_pharmacies_cta: "سجّل صيدليتي",
    how_labs_lead: "من أخذ العينات إلى النتائج الموقّعة، تُرسل إلى الطبيب والمريض.",
    how_labs_1_t: "سجّل العينات",
    how_labs_1_d: "ملصقات برمز QR تُطبع من نماذجك.",
    how_labs_2_t: "أدخل النتائج أو استوردها",
    how_labs_2_d: "يدويًا أو من أجهزتك الآلية (HL7، ASTM).",
    how_labs_3_t: "وقّع وانشر",
    how_labs_3_d: "يوقّع البيولوجي، ويرى الطبيب المعالج نتائج مريضه.",
    how_labs_4_t: "يستلم المريض نتائجه",
    how_labs_4_d: "عبر رابط ورمز شخصي يُرسلان بالرسائل القصيرة إن وافق المريض.",
    how_labs_cta: "اتصل بنا",
    how_clinics_lead: "نظّم الفريق والاستقبال وتسيير العيادة في مكان واحد.",
    how_clinics_1_t: "ادعُ فريقك",
    how_clinics_1_d: "يتلقى الأطباء والممرضات والموظفون دعوة بالبريد الإلكتروني، لكلٍّ دوره.",
    how_clinics_2_t: "نظّم الاستقبال",
    how_clinics_2_d: "طابور الانتظار وشاشة النداء لقاعة الانتظار.",
    how_clinics_3_t: "تابع العيادة",
    how_clinics_3_d: "المخزون والصيدلية والمحاسبة وإحصائيات النشاط.",
    how_clinics_4_t: "تحكّم في بياناتك",
    how_clinics_4_d: "يُفعَّل الذكاء الاصطناعي لكل عيادة على حدة، ويمكن تصدير البيانات في أي وقت.",
    how_clinics_cta: "اطلب عرضًا توضيحيًا",
    faqx_title: "الأسئلة الشائعة",
    faqx_more: "أسئلة أخرى",
    faqx_cat_patients: "المرضى",
    faqx_cat_doctors: "الأطباء",
    faqx_cat_pharmacies: "الصيدليات",
    faqx_cat_labs: "المختبرات",
    faqx_cat_security: "الأمان والسرية",
    faqx_patients_1_q: "كيف أحجز موعدًا؟",
    faqx_patients_1_a:
      "افتح « ابحث عن طبيب »، اختر طبيبًا ثم موعدًا متاحًا. إن لم يناسبك أي موعد، سجّل في قائمة الانتظار وسيتم إعلامك إن شغر مكان.",
    faqx_patients_2_q: "كيف تجري الاستشارة عن بُعد؟",
    faqx_patients_2_a:
      "في الوقت المحدد، افتح رابط الاستشارة من هاتفك أو حاسوبك، ويُدخلك الطبيب من قاعة الانتظار. لا حاجة لتثبيت أي تطبيق.",
    faqx_patients_3_q: "أين أجد وصفاتي ونتائجي؟",
    faqx_patients_3_a:
      "في فضائك الخاص. تحمل الوصفة رمزًا تقدّمه في الصيدلية، وتصلك نتائج التحاليل أيضًا عبر رابط ورمز شخصي.",
    faqx_patients_4_q: "هل يمكنني رفض الرسائل القصيرة أو تصدير بياناتي؟",
    faqx_patients_4_a:
      "نعم. تتيح صفحة « بياناتي » إدارة موافقاتك وتنزيل بياناتك، وفق القانون 18-07.",
    faqx_doctors_1_q: "كيف يتم التحقق من حسابي؟",
    faqx_doctors_1_a:
      "يتحقق الفريق من هويتك وبطاقتك المهنية، ولا يمكنك الوصول إلى الملفات قبل ذلك.",
    faqx_doctors_2_q: "هل ترى السكرتيرة ملفاتي؟",
    faqx_doctors_2_a:
      "لا. تدير مواعيدك وأوقاتك وطابور الانتظار ويمكنها طباعة وصفة، لكنها لا تصل أبدًا إلى الملف الطبي.",
    faqx_doctors_3_q: "هل يمكنني العمل دون اتصال؟",
    faqx_doctors_3_a:
      "نعم. تبقى آخر الملفات المفتوحة مقروءة دون اتصال، مشفّرة على جهازك وتُمحى عند الخروج. ويتيح تطبيق الحاسوب الإدخال دون اتصال مع مزامنة عند عودة الشبكة.",
    faqx_pharmacies_1_q: "ماذا يرى الصيدلي؟",
    faqx_pharmacies_1_a: "الوصفة التي فُتحت برمز المريض فقط، دون بقية الملف.",
    faqx_pharmacies_2_q: "كيف يتم التحقق من الصيدلية؟",
    faqx_pharmacies_2_a: "بعد التسجيل، يتحقق الفريق من حساب الصيدلي كما هو الحال مع الأطباء.",
    faqx_labs_1_q: "هل يرى المختبر ملف المريض؟",
    faqx_labs_1_a: "لا. يرى المختبر تحاليله وهوية المريض فقط.",
    faqx_labs_2_q: "هل يمكن ربط أجهزتنا الآلية؟",
    faqx_labs_2_a: "نعم، يمكن استقبال النتائج بصيغتي HL7 وASTM.",
    faqx_security_1_q: "من يمكنه قراءة ملفي الطبي؟",
    faqx_security_1_a:
      "طبيبك المعالج والأطباء الذين يشاركه معهم. لا يصل مديرو المنصة والعيادات إليه.",
    faqx_security_2_q: "كيف تُحمى الصلاحيات؟",
    faqx_security_2_a:
      "المصادقة الثنائية إلزامية للمهنيين، وتُسجَّل عمليات الوصول إلى الملفات في سجل.",
    faqx_security_3_q: "هل بياناتي دون اتصال محمية؟",
    faqx_security_3_a: "نعم. هي مشفّرة على الجهاز ومرتبطة بحسابك وتُمحى عند الخروج.",
  },
  en: {
    how_title: "How it works",
    how_intro: "One platform for everyone, each role with precise access. Choose your profile.",
    how_tab_patients: "Patients",
    how_tab_doctors: "Doctors",
    how_tab_pharmacies: "Pharmacies",
    how_tab_labs: "Laboratories",
    how_tab_clinics: "Clinics",
    how_step: "Step {n}",
    how_patients_lead: "Find a doctor, consult and follow your health without extra trips.",
    how_patients_1_t: "Find a doctor",
    how_patients_1_d:
      "Search by wilaya, commune, specialty or spoken language, and see the next opening.",
    how_patients_2_t: "Book a slot",
    how_patients_2_d:
      "Pick the time and the reason. If everything is taken, join the waiting list.",
    how_patients_3_t: "Consult in person or by video",
    how_patients_3_d: "Teleconsultation works from your phone, with nothing to install.",
    how_patients_4_t: "Find prescriptions and results",
    how_patients_4_d:
      "The prescription carries a code to show at the pharmacy; lab results arrive through a secure link.",
    how_patients_cta: "Find a doctor",
    how_doctors_lead:
      "A complete practice: schedule, records, prescriptions, teleconsultation, even offline.",
    how_doctors_1_t: "Get your account verified",
    how_doctors_1_d:
      "Your identity and professional card are checked by the team; two-factor authentication is required.",
    how_doctors_2_t: "Open your schedule",
    how_doctors_2_d:
      "Hours, absences and visit reasons; a secretary can manage the schedule without access to medical records.",
    how_doctors_3_t: "Consult and prescribe",
    how_doctors_3_d:
      "Patient record, templates by specialty, signed prescription, vaccination record.",
    how_doctors_4_t: "Share with a colleague",
    how_doctors_4_d:
      "Records are shared read-only, with an end date, and the share can be withdrawn at any time.",
    how_doctors_cta: "Create a professional account",
    how_pharmacies_lead: "Receive reliable prescriptions and dispense them in seconds.",
    how_pharmacies_1_t: "Register your pharmacy",
    how_pharmacies_1_d: "The pharmacist's account is verified by the team before any use.",
    how_pharmacies_2_t: "Scan the prescription",
    how_pharmacies_2_d:
      "The code shown by the patient opens the signed prescription, and nothing else from the record.",
    how_pharmacies_3_t: "Confirm dispensing",
    how_pharmacies_3_d: "Every dispensing is recorded in your history and logged.",
    how_pharmacies_4_t: "Write to the doctor",
    how_pharmacies_4_d: "A question about a prescription? Contact the treating doctor directly.",
    how_pharmacies_cta: "Register my pharmacy",
    how_labs_lead: "From samples to signed results, sent to the doctor and the patient.",
    how_labs_1_t: "Record the samples",
    how_labs_1_d: "QR-code labels printed from your templates.",
    how_labs_2_t: "Enter or import results",
    how_labs_2_d: "By hand, or from your analysers (HL7, ASTM).",
    how_labs_3_t: "Sign and release",
    how_labs_3_d: "The biologist signs; the treating doctor sees their patient's results.",
    how_labs_4_t: "The patient gets the results",
    how_labs_4_d: "Through a link and a personal code sent by SMS, if the patient agreed.",
    how_labs_cta: "Contact us",
    how_clinics_lead: "Organise the team, the front desk and the clinic in one place.",
    how_clinics_1_t: "Invite your team",
    how_clinics_1_d:
      "Doctors, nurses and staff receive an e-mail invitation, each with their role.",
    how_clinics_2_t: "Run the front desk",
    how_clinics_2_d: "Queue and calling screen for the waiting room.",
    how_clinics_3_t: "Follow the clinic",
    how_clinics_3_d: "Stock and pharmacy, accounting, activity statistics.",
    how_clinics_4_t: "Stay in control of the data",
    how_clinics_4_d: "AI is switched on clinic by clinic, and data can be exported at any time.",
    how_clinics_cta: "Request a demo",
    faqx_title: "Frequently asked questions",
    faqx_more: "Other questions",
    faqx_cat_patients: "Patients",
    faqx_cat_doctors: "Doctors",
    faqx_cat_pharmacies: "Pharmacies",
    faqx_cat_labs: "Laboratories",
    faqx_cat_security: "Security and privacy",
    faqx_patients_1_q: "How do I book an appointment?",
    faqx_patients_1_a:
      "Open “Find a doctor”, choose a practitioner and a free slot. If none suits you, join the waiting list: you will be told when a place opens up.",
    faqx_patients_2_q: "How does a teleconsultation work?",
    faqx_patients_2_a:
      "At the set time, open the consultation link from your phone or computer. The doctor lets you in from the waiting room. Nothing to install.",
    faqx_patients_3_q: "Where are my prescriptions and results?",
    faqx_patients_3_a:
      "In your patient space. The prescription carries a code to show at the pharmacy; lab results also reach you through a link and a personal code.",
    faqx_patients_4_q: "Can I refuse SMS or export my data?",
    faqx_patients_4_a:
      "Yes. The “My data” page lets you manage your consents and download your data, as law 18-07 provides.",
    faqx_doctors_1_q: "How is my account verified?",
    faqx_doctors_1_a:
      "The team checks your identity and professional card. Until then, you have no access to records.",
    faqx_doctors_2_q: "Does my secretary see my records?",
    faqx_doctors_2_a:
      "No. They manage your schedule, hours and queue, and can print a prescription, but never access the medical record.",
    faqx_doctors_3_q: "Can I work offline?",
    faqx_doctors_3_a:
      "Yes. The records you opened last stay readable offline, encrypted on your device and erased when you sign out. The desktop app also allows offline entry, synced when the network is back.",
    faqx_pharmacies_1_q: "What does the pharmacist see?",
    faqx_pharmacies_1_a:
      "Only the prescription opened with the patient's code, never the rest of the record.",
    faqx_pharmacies_2_q: "How is the pharmacy verified?",
    faqx_pharmacies_2_a:
      "After sign-up, the team verifies the pharmacist's account, as for doctors.",
    faqx_labs_1_q: "Does the laboratory see the patient's record?",
    faqx_labs_1_a:
      "No. The laboratory sees its own tests and the patient's identity, nothing else.",
    faqx_labs_2_q: "Can we connect our analysers?",
    faqx_labs_2_a: "Yes, results can be received in HL7 and ASTM formats.",
    faqx_security_1_q: "Who can read my medical record?",
    faqx_security_1_a:
      "Your treating doctor, and the doctors they share it with. Platform and clinic administrators have no access.",
    faqx_security_2_q: "How is access protected?",
    faqx_security_2_a:
      "Two-factor authentication is required for professionals, and access to records is logged.",
    faqx_security_3_q: "Is my offline data protected?",
    faqx_security_3_a:
      "Yes. It is encrypted on the device, tied to your account and erased when you sign out.",
  },
};
