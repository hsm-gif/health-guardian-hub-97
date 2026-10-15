// design: the /design page of É8 (two graphic tracks, motifs, usage rules).
import type { DictModule } from "./types";

export const design: DictModule = {
  fr: {
    design_tl_title: "Frise du patient (exemple fictif)",
    design_tl_sample_dx: "Hypertension artérielle",
    design_tl_sample_symptoms: "Céphalées matinales",
    design_tl_sample_history: "Asthme depuis l'enfance",
    design_tl_sample_vaccine: "Grippe saisonnière",
    design_tl_sample_lab: "Glycémie à jeun",
    design_tl_sample_file: "Compte rendu d'échographie",
    design_title: "Identité visuelle",
    design_intro:
      "Deux pistes graphiques, présentées avec les mêmes éléments. La piste retenue est appliquée à toute la plateforme par les tokens de couleur et de typographie.",
    design_chosen: "Piste retenue",
    design_track_andalus: "Andalousie moderne",
    design_track_andalus_summary:
      "Stuc ivoire, encre et lapis de l'Alhambra ; émeraude pour la santé, or des muqarnas pour les distinctions, terre cuite pour les mises en avant. Titres en Fraunces et en coufique moderne (Reem Kufi). Motifs géométriques en couche très légère, réservés aux zones de marque.",
    design_track_cloud: "Blanc nuage",
    design_track_cloud_summary:
      "La piste précédente : blanc froid, bleu électrique, titres en Space Grotesk, sans ornement.",
    design_why:
      "Pourquoi l'Andalousie moderne : elle raconte l'héritage d'Al-Zahrawi et d'Ibn Zuhr sans gêner la lecture clinique, et ses contrastes sont plus élevés que ceux de la piste précédente (lapis 6,9:1 contre 5,2:1).",
    design_light: "Clair",
    design_dark: "Sombre",
    design_sample_title: "Votre santé, reliée",
    design_sample_text: "Médecins, laboratoires et pharmacies sur une seule plateforme.",
    design_sample_primary: "Prendre rendez-vous",
    design_sample_secondary: "En savoir plus",
    design_sample_verified: "Médecin vérifié",
    design_sample_record: "Dossier patient (sans ornement)",
    design_sample_bp: "Tension artérielle",
    design_sample_glucose: "Glycémie à jeun",
    design_sample_normal: "Normal",
    design_sample_watch: "À surveiller",
    design_palette: "Palette et contraste sur le fond",
    design_motifs: "Motifs",
    design_motif_star: "Étoile à huit branches (Rub el-Hizb) : les acteurs reliés",
    design_motif_zellige: "Zellige : fond des zones de marque, 3 à 6 % d'opacité",
    design_motif_arch: "Arc outrepassé : cartes d'action et cadres",
    design_motif_muqarnas: "Frise de muqarnas : séparateur de sections",
    design_motif_logo: "Logo : le M dans l'étoile, version monochrome pour l'ordonnance",
    design_rules: "Règles d'usage",
    design_rule_layer:
      "L'ornement est une couche, pas la structure : page d'accueil, en-têtes de section, connexion, écrans vides.",
    design_rule_never:
      "Jamais d'ornement derrière des données médicales, des tableaux ou des formulaires.",
    design_rule_contrast:
      "Chaque couple texte et fond atteint 4,5:1 en clair et en sombre ; un test le vérifie à chaque commit.",
    design_rule_motion:
      "Animations courtes (150 à 250 ms), désactivées si l'appareil demande de réduire les animations.",
    design_rule_weight: "Motifs en SVG de moins de 2 ko, sans image lourde.",
  },
  ar: {
    design_tl_title: "الخط الزمني للمريض (مثال وهمي)",
    design_tl_sample_dx: "ارتفاع ضغط الدم",
    design_tl_sample_symptoms: "صداع صباحي",
    design_tl_sample_history: "ربو منذ الطفولة",
    design_tl_sample_vaccine: "الإنفلونزا الموسمية",
    design_tl_sample_lab: "سكر الدم صائمًا",
    design_tl_sample_file: "تقرير الفحص بالموجات فوق الصوتية",
    design_title: "الهوية البصرية",
    design_intro:
      "مساران تصميميان معروضان بالعناصر نفسها. يُطبَّق المسار المعتمد على المنصة كلها عبر رموز الألوان والخطوط.",
    design_chosen: "المسار المعتمد",
    design_track_andalus: "الأندلس الحديثة",
    design_track_andalus_summary:
      "جصّ عاجي وحبر ولازورد قصر الحمراء؛ زمرّدي للصحة، وذهبي المقرنصات للتمييز، وطين قرطبة للإبراز. عناوين بخط فراونسس وخط كوفي حديث (ريم كوفي). زخارف هندسية خفيفة جدًا في مناطق الهوية فقط.",
    design_track_cloud: "الأبيض السحابي",
    design_track_cloud_summary:
      "المسار السابق: أبيض بارد وأزرق كهربائي وعناوين بخط سبيس غروتسك، دون زخرفة.",
    design_why:
      "لماذا الأندلس الحديثة: تروي إرث الزهراوي وابن زهر دون أن تعيق القراءة السريرية، وتباينها أعلى من المسار السابق (اللازوردي 6.9:1 مقابل 5.2:1).",
    design_light: "فاتح",
    design_dark: "داكن",
    design_sample_title: "صحتك، موصولة",
    design_sample_text: "الأطباء والمختبرات والصيدليات في منصة واحدة.",
    design_sample_primary: "حجز موعد",
    design_sample_secondary: "اعرف المزيد",
    design_sample_verified: "طبيب موثَّق",
    design_sample_record: "ملف المريض (دون زخرفة)",
    design_sample_bp: "ضغط الدم",
    design_sample_glucose: "سكر الدم صائمًا",
    design_sample_normal: "طبيعي",
    design_sample_watch: "للمتابعة",
    design_palette: "الألوان والتباين مع الخلفية",
    design_motifs: "الزخارف",
    design_motif_star: "النجمة الثمانية (ربع الحزب): الأطراف الموصولة",
    design_motif_zellige: "الزليج: خلفية مناطق الهوية، بشفافية من 3 إلى 6 %",
    design_motif_arch: "القوس المتجاوز: بطاقات الإجراءات والإطارات",
    design_motif_muqarnas: "إفريز المقرنصات: فاصل بين الأقسام",
    design_motif_logo: "الشعار: حرف M داخل النجمة، بنسخة أحادية اللون للوصفة",
    design_rules: "قواعد الاستعمال",
    design_rule_layer:
      "الزخرفة طبقة وليست بنية: الصفحة الرئيسية، رؤوس الأقسام، تسجيل الدخول، الشاشات الفارغة.",
    design_rule_never: "لا زخرفة أبدًا خلف البيانات الطبية أو الجداول أو الاستمارات.",
    design_rule_contrast:
      "كل زوج نص وخلفية يبلغ 4.5:1 في الوضعين الفاتح والداكن، ويتحقق اختبار من ذلك عند كل إيداع.",
    design_rule_motion:
      "حركات قصيرة (من 150 إلى 250 مللي ثانية)، تتوقف إذا طلب الجهاز تقليل الحركة.",
    design_rule_weight: "زخارف SVG أقل من 2 كيلوبايت، دون صور ثقيلة.",
  },
  en: {
    design_tl_title: "Patient timeline (fictitious example)",
    design_tl_sample_dx: "High blood pressure",
    design_tl_sample_symptoms: "Morning headaches",
    design_tl_sample_history: "Asthma since childhood",
    design_tl_sample_vaccine: "Seasonal flu",
    design_tl_sample_lab: "Fasting glucose",
    design_tl_sample_file: "Ultrasound report",
    design_title: "Visual identity",
    design_intro:
      "Two graphic tracks, shown with the same elements. The chosen track is applied across the platform through the colour and typography tokens.",
    design_chosen: "Chosen track",
    design_track_andalus: "Modern Andalusia",
    design_track_andalus_summary:
      "Ivory stucco, ink and Alhambra lapis; emerald for health, muqarnas gold for distinctions, Cordoba terracotta for highlights. Headings in Fraunces and modern Kufic (Reem Kufi). Geometric motifs as a very light layer, in brand areas only.",
    design_track_cloud: "Cloud white",
    design_track_cloud_summary:
      "The previous track: cool white, electric blue, Space Grotesk headings, no ornament.",
    design_why:
      "Why Modern Andalusia: it tells the heritage of Al-Zahrawi and Ibn Zuhr without getting in the way of clinical reading, and its contrast is higher than the previous track (lapis 6.9:1 against 5.2:1).",
    design_light: "Light",
    design_dark: "Dark",
    design_sample_title: "Your health, connected",
    design_sample_text: "Doctors, laboratories and pharmacies on one platform.",
    design_sample_primary: "Book an appointment",
    design_sample_secondary: "Learn more",
    design_sample_verified: "Verified doctor",
    design_sample_record: "Patient record (no ornament)",
    design_sample_bp: "Blood pressure",
    design_sample_glucose: "Fasting glucose",
    design_sample_normal: "Normal",
    design_sample_watch: "To monitor",
    design_palette: "Palette and contrast on the background",
    design_motifs: "Motifs",
    design_motif_star: "Eight-pointed star (Rub el-Hizb): the connected actors",
    design_motif_zellige: "Zellige: background of brand areas, 3 to 6 % opacity",
    design_motif_arch: "Horseshoe arch: action cards and frames",
    design_motif_muqarnas: "Muqarnas frieze: section separator",
    design_motif_logo: "Logo: the M in the star, monochrome version for prescriptions",
    design_rules: "Usage rules",
    design_rule_layer:
      "Ornament is a layer, not the structure: home page, section headers, sign-in, empty states.",
    design_rule_never: "Never any ornament behind medical data, tables or forms.",
    design_rule_contrast:
      "Every text and background pair reaches 4.5:1 in light and dark; a test checks it on every commit.",
    design_rule_motion:
      "Short animations (150 to 250 ms), turned off when the device asks to reduce motion.",
    design_rule_weight: "SVG motifs under 2 KB, no heavy images.",
  },
};
