-- Help centre and guided tours (docs/PLAN-FINALISATION.md, step É2 / lot D2).
--   help_articles       guides shown on /aide, in the contextual "?" panel and
--                       linked from MediLink Desktop. Bodies are sanitized HTML
--                       (same allow-list as the blog, src/lib/sanitize-html.ts).
--   help_tour_progress  guided tours a user has completed or dismissed. Tour
--                       steps live in code (src/lib/help-tours.ts) because they
--                       point at interface elements.

CREATE TABLE IF NOT EXISTS public.help_articles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  audience    text NOT NULL DEFAULT 'all'
              CHECK (audience IN ('all', 'patient', 'doctor', 'clinic', 'lab', 'supplier', 'admin')),
  category    text NOT NULL DEFAULT 'guide' CHECK (category IN ('guide', 'desktop', 'whats_new')),
  -- App route this article documents ("/appointments"): the "?" button opens it there.
  route       text CHECK (route IS NULL OR route ~ '^/[a-z0-9/_-]*$'),
  title_fr    text NOT NULL,
  title_ar    text,
  title_en    text,
  summary_fr  text,
  summary_ar  text,
  summary_en  text,
  body_fr     text NOT NULL DEFAULT '',
  body_ar     text,
  body_en     text,
  position    int NOT NULL DEFAULT 0,
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  updated_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_help_articles_listing ON public.help_articles(status, audience, position);
CREATE INDEX IF NOT EXISTS idx_help_articles_route ON public.help_articles(route) WHERE route IS NOT NULL;

DROP TRIGGER IF EXISTS trg_help_articles_updated_at ON public.help_articles;
CREATE TRIGGER trg_help_articles_updated_at
BEFORE UPDATE ON public.help_articles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;

-- anon must never evaluate has_role() (not executable by anon): one policy per role.
DROP POLICY IF EXISTS "help_articles_public_read" ON public.help_articles;
CREATE POLICY "help_articles_public_read" ON public.help_articles
  FOR SELECT TO anon
  USING (status = 'published');

DROP POLICY IF EXISTS "help_articles_authenticated_read" ON public.help_articles;
CREATE POLICY "help_articles_authenticated_read" ON public.help_articles
  FOR SELECT TO authenticated
  USING (status = 'published' OR public.has_role(auth.uid(), 'platform_admin'));

DROP POLICY IF EXISTS "help_articles_admin_write" ON public.help_articles;
CREATE POLICY "help_articles_admin_write" ON public.help_articles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

CREATE TABLE IF NOT EXISTS public.help_tour_progress (
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tour_id      text NOT NULL CHECK (tour_id ~ '^[a-z0-9-]+$'),
  -- Version of the tour that was seen: raising it in code shows the tour again.
  version      int NOT NULL DEFAULT 1,
  completed    boolean NOT NULL DEFAULT false,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tour_id)
);

ALTER TABLE public.help_tour_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "help_tour_progress_own" ON public.help_tour_progress;
CREATE POLICY "help_tour_progress_own" ON public.help_tour_progress
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ---------------------------------------------------------------- seed content
-- ON CONFLICT DO NOTHING: re-running the migration never overwrites admin edits.

INSERT INTO public.help_articles
  (slug, audience, category, route, position, status, title_fr, title_ar, summary_fr, summary_ar, body_fr, body_ar)
VALUES
(
  'prendre-rendez-vous', 'patient', 'guide', '/patient', 10, 'published',
  'Prendre rendez-vous avec un médecin',
  'حجز موعد مع طبيب',
  'Trouver un médecin selon votre besoin, choisir un créneau et suivre votre demande.',
  'اعثر على طبيب حسب حاجتك، اختر موعداً وتابع طلبك.',
  $h$<p>Depuis votre espace patient, la prise de rendez-vous se fait en trois étapes.</p>
<ol>
<li>Cliquez sur <strong>Prendre rendez-vous</strong>.</li>
<li>Choisissez la maladie ou le motif dans la liste, puis le médecin. La distance jusqu'au cabinet est indiquée quand votre position est connue.</li>
<li>Sur la fiche du médecin, choisissez la date, vérifiez l'adresse et la durée estimée, puis envoyez la demande.</li>
</ol>
<p>Le médecin valide ou refuse la demande, et vous êtes notifié. Vous suivez l'état de la demande dans <strong>Mes demandes</strong>.</p>
<h3>Bon à savoir</h3>
<ul>
<li>Un médecin peut aussi vous envoyer son <strong>lien de réservation</strong> : il ouvre directement sa fiche.</li>
<li>Pour annuler, ouvrez le rendez-vous dans votre espace et choisissez <strong>Annuler le rendez-vous</strong>.</li>
</ul>$h$,
  $h$<p>من فضائك كمريض، يتم حجز الموعد في ثلاث خطوات.</p>
<ol>
<li>انقر على <strong>حجز موعد مع طبيب</strong>.</li>
<li>اختر المرض أو سبب الزيارة من القائمة، ثم الطبيب. تظهر المسافة إلى العيادة عندما يكون موقعك معروفاً.</li>
<li>في صفحة الطبيب، اختر التاريخ، وتحقق من العنوان والمدة التقديرية، ثم أرسل الطلب.</li>
</ol>
<p>يقبل الطبيب الطلب أو يرفضه، ويصلك إشعار بذلك. تتابع حالة طلبك في <strong>طلباتي</strong>.</p>
<h3>معلومات مفيدة</h3>
<ul>
<li>يمكن للطبيب أن يرسل لك <strong>رابط الحجز</strong> الخاص به: يفتح صفحته مباشرة.</li>
<li>للإلغاء، افتح الموعد في فضائك واختر <strong>إلغاء الموعد</strong>.</li>
</ul>$h$
),
(
  'teleconsultation-patient', 'patient', 'guide', '/teleconsultations', 20, 'published',
  'Préparer une téléconsultation et la payer en ligne',
  'التحضير لاستشارة عن بعد ودفعها عبر الإنترنت',
  'Tester caméra et micro, payer par Edahabia ou CIB, rejoindre la salle d''attente.',
  'اختبار الكاميرا والميكروفون، الدفع بالذهبية أو CIB، والدخول إلى قاعة الانتظار.',
  $h$<ol>
<li>Ouvrez <strong>Téléconsultations</strong> : vos séances à venir y apparaissent.</li>
<li>Quelques minutes avant l'heure, cliquez sur la séance. L'écran de préparation vous permet de vérifier la caméra et le micro.</li>
<li>Si un paiement est demandé, payez en ligne avec votre carte <strong>Edahabia</strong> (Algérie Poste) ou <strong>CIB</strong>. Vous êtes redirigé vers la page de paiement sécurisée, puis revenez automatiquement.</li>
<li>Entrez dans la salle : le médecin vous fait entrer quand il est prêt.</li>
</ol>
<h3>En cas de problème</h3>
<ul>
<li>Autorisez l'accès à la caméra et au micro dans votre navigateur.</li>
<li>Préférez une connexion Wi-Fi ou 4G stable. Fermez les autres applications vidéo.</li>
<li>Après un paiement, si le statut reste « en attente » plus de quelques minutes, contactez le support depuis la page <strong>Support</strong> du menu Compte.</li>
</ul>$h$,
  $h$<ol>
<li>افتح <strong>الاستشارات عن بعد</strong>: تظهر فيها جلساتك القادمة.</li>
<li>قبل الموعد ببضع دقائق، انقر على الجلسة. تتيح لك شاشة التحضير التحقق من الكاميرا والميكروفون.</li>
<li>إذا طُلب الدفع، ادفع عبر الإنترنت ببطاقتك <strong>الذهبية</strong> (بريد الجزائر) أو <strong>CIB</strong>. يتم تحويلك إلى صفحة الدفع الآمنة، ثم تعود تلقائياً.</li>
<li>ادخل إلى القاعة: يُدخلك الطبيب عندما يكون جاهزاً.</li>
</ol>
<h3>في حال وجود مشكلة</h3>
<ul>
<li>اسمح للمتصفح بالوصول إلى الكاميرا والميكروفون.</li>
<li>يُفضَّل اتصال Wi-Fi أو 4G مستقر. أغلق تطبيقات الفيديو الأخرى.</li>
<li>بعد الدفع، إذا بقيت الحالة «قيد الانتظار» لأكثر من بضع دقائق، اتصل بالدعم من صفحة <strong>الدعم</strong> في قائمة الحساب.</li>
</ul>$h$
),
(
  'premiers-pas-medecin', 'doctor', 'guide', '/dashboard', 10, 'published',
  'Premiers pas : vérification, sécurité et lien de réservation',
  'الخطوات الأولى: التحقق، الأمان ورابط الحجز',
  'Les trois réglages à faire avant de recevoir vos premiers patients.',
  'الإعدادات الثلاثة الواجب القيام بها قبل استقبال أول مرضاك.',
  $h$<ol>
<li><strong>Vérification du compte</strong> : dans <strong>Vérification</strong>, envoyez le recto de votre document professionnel et un selfie. Le statut passe de « En attente » à « Vérifié » après contrôle. Tant que le compte n'est pas vérifié, certaines fonctions restent limitées.</li>
<li><strong>Double authentification</strong> : elle est obligatoire pour les professionnels. Dans <strong>Sécurité</strong>, scannez le QR code avec une application d'authentification (Google Authenticator, Microsoft Authenticator…), puis saisissez le code à 6 chiffres.</li>
<li><strong>Lien de réservation</strong> : dans <strong>Rendez-vous</strong>, cliquez sur <strong>Copier le lien de réservation</strong> et partagez-le (SMS, réseaux sociaux, carte de visite). Vos patients réservent directement sur votre fiche.</li>
</ol>
<p>Complétez aussi votre profil (spécialité, wilaya, adresse du cabinet, tarifs) : ces informations apparaissent sur votre fiche publique.</p>$h$,
  $h$<ol>
<li><strong>التحقق من الحساب</strong>: في <strong>التحقق</strong>، أرسل الوجه الأمامي لوثيقتك المهنية وصورة شخصية. تنتقل الحالة من «قيد الانتظار» إلى «تم التحقق» بعد المراجعة. ما دام الحساب غير مُتحقَّق منه، تبقى بعض الوظائف محدودة.</li>
<li><strong>المصادقة الثنائية</strong>: إلزامية للمهنيين. في <strong>الأمان</strong>، امسح رمز QR بتطبيق مصادقة (Google Authenticator، Microsoft Authenticator…)، ثم أدخل الرمز المكوّن من 6 أرقام.</li>
<li><strong>رابط الحجز</strong>: في <strong>المواعيد</strong>، انقر على <strong>نسخ رابط الحجز</strong> وشاركه (رسائل قصيرة، شبكات التواصل، بطاقة الزيارة). يحجز مرضاك مباشرة من صفحتك.</li>
</ol>
<p>أكمل أيضاً ملفك (التخصص، الولاية، عنوان العيادة، الأسعار): تظهر هذه المعلومات في صفحتك العامة.</p>$h$
),
(
  'gerer-agenda', 'doctor', 'guide', '/appointments', 20, 'published',
  'Gérer l''agenda et les demandes de rendez-vous',
  'إدارة الأجندة وطلبات المواعيد',
  'Valider les demandes, naviguer dans le calendrier et lancer une téléconsultation.',
  'قبول الطلبات، التنقل في التقويم وبدء استشارة عن بعد.',
  $h$<ul>
<li>Le <strong>calendrier</strong> signale d'un point les jours qui ont des rendez-vous. Cliquez sur un jour pour filtrer la liste.</li>
<li>Les onglets <strong>À venir</strong>, <strong>Passés</strong> et <strong>Tous</strong> trient les rendez-vous.</li>
<li>Pour une nouvelle demande, <strong>validez-la</strong> ou refusez-la directement dans la liste. Le patient est notifié.</li>
<li>Un rendez-vous peut être rattaché au <strong>dossier du patient</strong> pour retrouver l'historique pendant la consultation.</li>
<li>Pour un rendez-vous à distance, lancez la <strong>téléconsultation</strong> depuis la ligne du rendez-vous.</li>
</ul>
<p>Astuce : la visite guidée de cette page se relance à tout moment avec le bouton <strong>?</strong> en haut de l'écran.</p>$h$,
  $h$<ul>
<li>يشير <strong>التقويم</strong> بنقطة إلى الأيام التي فيها مواعيد. انقر على يوم لتصفية القائمة.</li>
<li>تفرز التبويبات <strong>القادمة</strong> و<strong>السابقة</strong> و<strong>الكل</strong> المواعيد.</li>
<li>عند وصول طلب جديد، <strong>اقبله</strong> أو ارفضه مباشرة من القائمة. يتم إشعار المريض.</li>
<li>يمكن ربط الموعد <strong>بملف المريض</strong> للاطلاع على السوابق أثناء الاستشارة.</li>
<li>للموعد عن بعد، ابدأ <strong>الاستشارة عن بعد</strong> من سطر الموعد.</li>
</ul>
<p>نصيحة: يمكن إعادة تشغيل الجولة الإرشادية لهذه الصفحة في أي وقت بزر <strong>؟</strong> أعلى الشاشة.</p>$h$
),
(
  'dossier-patient', 'doctor', 'guide', '/patients', 30, 'published',
  'Tenir le dossier patient : visites, ordonnances, antécédents',
  'مسك ملف المريض: الزيارات، الوصفات، السوابق',
  'Créer une visite, rédiger une ordonnance et retrouver tout l''historique au même endroit.',
  'إنشاء زيارة، كتابة وصفة والعثور على كامل السوابق في مكان واحد.',
  $h$<ol>
<li>Dans <strong>Patients</strong>, ouvrez une fiche ou créez un nouveau patient.</li>
<li>L'en-tête rappelle l'essentiel : âge, téléphone, groupe sanguin et <strong>allergies</strong> (en couleur d'alerte).</li>
<li><strong>Nouvelle visite</strong> enregistre la consultation : motif, examen, diagnostic.</li>
<li><strong>Nouvelle ordonnance / diagnostic</strong> rédige l'ordonnance. Elle peut être imprimée avec un QR code de vérification que le pharmacien contrôle.</li>
<li>Les onglets regroupent les visites, les ordonnances, le codage des actes, l'imagerie, le scribe IA, les antécédents et les documents.</li>
</ol>
<h3>Confidentialité</h3>
<p>Avant l'envoi à l'aide à la décision et au contrôle d'ordonnance, le nom, le téléphone, l'e-mail et les identifiants du patient sont masqués. Le dossier peut être exporté au format FHIR pour un confrère.</p>$h$,
  $h$<ol>
<li>في <strong>المرضى</strong>، افتح ملفاً أو أنشئ مريضاً جديداً.</li>
<li>يذكّر رأس الملف بالأساسيات: السن، الهاتف، فصيلة الدم و<strong>الحساسية</strong> (بلون التنبيه).</li>
<li><strong>زيارة جديدة</strong> تسجّل الاستشارة: السبب، الفحص، التشخيص.</li>
<li><strong>وصفة / تشخيص جديد</strong> لكتابة الوصفة. يمكن طباعتها مع رمز QR للتحقق يراقبه الصيدلي.</li>
<li>تجمع التبويبات الزيارات والوصفات وترميز الأعمال والتصوير الطبي والكاتب الذكي والسوابق والوثائق.</li>
</ol>
<h3>السرية</h3>
<p>قبل الإرسال إلى المساعدة على القرار ومراقبة الوصفة، تُخفى بيانات المريض: الاسم والهاتف والبريد والمعرّفات. يمكن تصدير الملف بصيغة FHIR لزميل.</p>$h$
),
(
  'file-attente-clinique', 'clinic', 'guide', '/clinic/queue', 10, 'published',
  'Organiser la file d''attente et l''écran de la salle d''attente',
  'تنظيم طابور الانتظار وشاشة قاعة الانتظار',
  'Créer les tickets du jour, appeler les patients et afficher l''écran TV.',
  'إنشاء تذاكر اليوم، مناداة المرضى وعرض شاشة التلفاز.',
  $h$<ol>
<li>Ouvrez <strong>File d'attente</strong> : les <strong>tickets du jour</strong> s'y affichent dans l'ordre d'arrivée.</li>
<li>À l'accueil, créez un ticket avec le nom et le téléphone du patient.</li>
<li>Appelez le patient suivant : son numéro s'affiche sur l'écran de la salle d'attente.</li>
<li>Pour l'écran, ouvrez le lien d'affichage de la clinique sur la télévision ou un mini-PC, en plein écran. Il se met à jour tout seul.</li>
</ol>
<p>L'écran peut diffuser des messages d'information entre deux appels : un aperçu est disponible sur la même page.</p>$h$,
  $h$<ol>
<li>افتح <strong>طابور الانتظار</strong>: تظهر فيه <strong>تذاكر اليوم</strong> حسب ترتيب الوصول.</li>
<li>عند الاستقبال، أنشئ تذكرة باسم المريض ورقم هاتفه.</li>
<li>نادِ المريض التالي: يظهر رقمه على شاشة قاعة الانتظار.</li>
<li>للشاشة، افتح رابط العرض الخاص بالعيادة على التلفاز أو حاسوب صغير، بملء الشاشة. يتم تحديثه تلقائياً.</li>
</ol>
<p>يمكن للشاشة بث رسائل إعلامية بين المناداتين: تتوفر معاينة في الصفحة نفسها.</p>$h$
),
(
  'laboratoire-prelevements', 'lab', 'guide', '/lab/samples', 10, 'published',
  'Enregistrer un prélèvement et transmettre les résultats signés',
  'تسجيل عينة وإرسال النتائج الموقّعة',
  'Du prélèvement étiqueté au résultat signé, consultable par le patient avec un code.',
  'من العينة الموسومة إلى النتيجة الموقّعة التي يطّلع عليها المريض برمز.',
  $h$<ol>
<li>Dans <strong>Prélèvements &amp; QR codes</strong>, cliquez sur <strong>Nouveau prélèvement</strong> : patient (existant ou nouveau), type d'analyse, couleur du tube, urgence.</li>
<li>Imprimez l'<strong>étiquette</strong> avec son QR code et collez-la sur le tube.</li>
<li>Les automates connectés (ASTM ou HL7) envoient les valeurs directement. Sinon, saisissez-les dans <strong>Résultats &amp; signature</strong>.</li>
<li>Le biologiste valide et <strong>signe</strong> les résultats.</li>
<li>Le patient reçoit un SMS avec un lien et un code PIN, valable 30 jours, pour consulter et télécharger son compte rendu.</li>
</ol>$h$,
  $h$<ol>
<li>في <strong>العينات ورموز QR</strong>، انقر على <strong>عينة جديدة</strong>: المريض (موجود أو جديد)، نوع التحليل، لون الأنبوب، الاستعجال.</li>
<li>اطبع <strong>الملصق</strong> مع رمز QR وألصقه على الأنبوب.</li>
<li>ترسل الأجهزة الآلية المتصلة (ASTM أو HL7) القيم مباشرة. وإلا، أدخلها في <strong>النتائج والتوقيع</strong>.</li>
<li>يصادق البيولوجي على النتائج <strong>ويوقّعها</strong>.</li>
<li>يتلقى المريض رسالة قصيرة برابط ورمز PIN صالحين 30 يوماً للاطلاع على تقريره وتنزيله.</li>
</ol>$h$
),
(
  'boutique-fournisseur', 'supplier', 'guide', '/storefronts', 10, 'published',
  'Ouvrir sa boutique et répondre aux appels d''offres',
  'فتح متجرك والرد على طلبات العروض',
  'Créer une vitrine, recevoir des commandes et envoyer des devis aux cliniques.',
  'إنشاء واجهة، استقبال الطلبات وإرسال عروض الأسعار للعيادات.',
  $h$<h3>La boutique</h3>
<ol>
<li>Dans <strong>Boutiques</strong>, créez une vitrine : nom, description, produits, moyens de paiement (Edahabia/CIB, BaridiMob, paiement à la livraison).</li>
<li>Partagez l'adresse de la boutique. Les commandes arrivent dans <strong>Commandes</strong>.</li>
</ol>
<h3>Les appels d'offres</h3>
<ol>
<li>Une clinique vous envoie un lien d'appel d'offres.</li>
<li>Saisissez un <strong>prix unitaire</strong> et un délai par article, le délai global et la date de validité.</li>
<li>Cliquez sur <strong>Envoyer le devis</strong>. La clinique compare les offres reçues.</li>
</ol>$h$,
  $h$<h3>المتجر</h3>
<ol>
<li>في <strong>المتاجر</strong>، أنشئ واجهة: الاسم، الوصف، المنتجات، وسائل الدفع (الذهبية/CIB، بريدي موب، الدفع عند الاستلام).</li>
<li>شارك عنوان المتجر. تصل الطلبات إلى <strong>الطلبات</strong>.</li>
</ol>
<h3>طلبات العروض</h3>
<ol>
<li>ترسل لك عيادة رابط طلب عروض.</li>
<li>أدخل <strong>سعر الوحدة</strong> والمهلة لكل منتج، والمهلة الإجمالية وتاريخ الصلاحية.</li>
<li>انقر على <strong>إرسال العرض</strong>. تقارن العيادة العروض المستلمة.</li>
</ol>$h$
),
(
  'securite-compte', 'all', 'guide', '/security', 40, 'published',
  'Sécuriser son compte : double authentification et ordinateurs',
  'تأمين حسابك: المصادقة الثنائية والحواسيب',
  'Activer la double authentification, suivre les connexions et révoquer un ordinateur perdu.',
  'تفعيل المصادقة الثنائية، متابعة عمليات الدخول وإلغاء حاسوب مفقود.',
  $h$<h3>Double authentification</h3>
<ol>
<li>Ouvrez <strong>Sécurité</strong>.</li>
<li><strong>Étape 1</strong> : scannez le QR code avec une application d'authentification.</li>
<li><strong>Étape 2</strong> : saisissez le code à 6 chiffres affiché par l'application.</li>
</ol>
<p>Elle est obligatoire pour les professionnels de santé, et recommandée pour tous.</p>
<h3>Ordinateurs</h3>
<p>La liste des ordinateurs où MediLink Desktop est activé apparaît dans la même page. En cas de perte ou de vol, cliquez sur <strong>Révoquer</strong> : les données locales de cet ordinateur sont effacées dès sa prochaine connexion.</p>
<h3>Journal d'activité</h3>
<p>Le journal d'audit liste les accès et les actions sensibles sur votre compte.</p>$h$,
  $h$<h3>المصادقة الثنائية</h3>
<ol>
<li>افتح <strong>الأمان</strong>.</li>
<li><strong>الخطوة 1</strong>: امسح رمز QR بتطبيق مصادقة.</li>
<li><strong>الخطوة 2</strong>: أدخل الرمز المكوّن من 6 أرقام الذي يعرضه التطبيق.</li>
</ol>
<p>وهي إلزامية لمهنيي الصحة، ومستحسنة للجميع.</p>
<h3>الحواسيب</h3>
<p>تظهر في الصفحة نفسها قائمة الحواسيب التي فُعّل عليها MediLink Desktop. في حال الضياع أو السرقة، انقر على <strong>إلغاء</strong>: تُحذف البيانات المحلية لهذا الحاسوب عند اتصاله التالي.</p>
<h3>سجل النشاط</h3>
<p>يعرض سجل التدقيق عمليات الدخول والإجراءات الحساسة على حسابك.</p>$h$
),
(
  'medilink-desktop', 'all', 'desktop', NULL, 10, 'published',
  'Installer et activer MediLink Desktop',
  'تثبيت وتفعيل MediLink Desktop',
  'Travailler hors ligne avec une base locale chiffrée, puis synchroniser au retour du réseau.',
  'العمل دون اتصال بقاعدة محلية مشفّرة، ثم المزامنة عند عودة الشبكة.',
  $h$<h3>Installation</h3>
<ol>
<li>Lancez l'installeur <strong>MediLink-Setup</strong> et choisissez le dossier d'installation.</li>
<li>Au premier lancement, une connexion Internet est nécessaire : connectez-vous avec votre compte MediLink. Les professionnels saisissent aussi leur code de double authentification.</li>
<li>L'ordinateur est enregistré sur votre compte et une base locale <strong>chiffrée</strong> est créée.</li>
</ol>
<h3>Au quotidien</h3>
<ul>
<li>Votre mot de passe déverrouille l'application, <strong>même sans Internet</strong>.</li>
<li>Les patients et rendez-vous créés hors ligne sont envoyés automatiquement au retour du réseau. Le bouton <strong>Synchroniser</strong> force l'envoi.</li>
<li>L'application se verrouille après 15 minutes d'inactivité.</li>
<li>Après 30 jours sans connexion, une vérification en ligne est demandée.</li>
</ul>
<h3>Mises à jour</h3>
<p>L'application vérifie les mises à jour à chaque démarrage. Quand une version est prête, un bandeau propose de redémarrer. Vos données locales ne sont jamais touchées.</p>$h$,
  $h$<h3>التثبيت</h3>
<ol>
<li>شغّل برنامج التثبيت <strong>MediLink-Setup</strong> واختر مجلد التثبيت.</li>
<li>عند التشغيل الأول، يلزم الاتصال بالإنترنت: سجّل الدخول بحسابك في ميديلينك. يُدخل المهنيون أيضاً رمز المصادقة الثنائية.</li>
<li>يُسجَّل الحاسوب في حسابك وتُنشأ قاعدة محلية <strong>مشفّرة</strong>.</li>
</ol>
<h3>في الاستعمال اليومي</h3>
<ul>
<li>كلمة المرور تفتح التطبيق، <strong>حتى دون إنترنت</strong>.</li>
<li>يُرسَل المرضى والمواعيد المنشأة دون اتصال تلقائياً عند عودة الشبكة. زر <strong>مزامنة</strong> يفرض الإرسال.</li>
<li>يُقفل التطبيق بعد 15 دقيقة من عدم النشاط.</li>
<li>بعد 30 يوماً دون اتصال، يُطلب تحقق عبر الإنترنت.</li>
</ul>
<h3>التحديثات</h3>
<p>يتحقق التطبيق من التحديثات عند كل تشغيل. عندما يكون إصدار جاهزاً، يقترح شريط إعادة التشغيل. لا تُمسّ بياناتك المحلية أبداً.</p>$h$
),
(
  'abonnement-paiement', 'all', 'guide', '/billing', 50, 'published',
  'Abonnement et paiement',
  'الاشتراك والدفع',
  'Changer de plan, payer par virement (BaridiMob, CCP) ou sur place, et suivre l''historique des paiements.',
  'تغيير الخطة، الدفع بالتحويل (بريدي موب، CCP) أو في المكان، ومتابعة سجل المدفوعات.',
  $h$<ol>
<li>Ouvrez <strong>Mon abonnement &amp; quotas</strong> : votre plan actuel et sa date de fin sont en haut de la page.</li>
<li>Sur le plan souhaité, cliquez sur <strong>Choisir</strong>.</li>
<li>Choisissez la méthode de paiement :
<ul>
<li><strong>Virement bancaire</strong> (BaridiMob, CCP ou banque) : effectuez le virement, puis joignez la preuve (photo ou PDF) ;</li>
<li><strong>Sur place</strong> : réglez auprès de l'équipe MediLink.</li>
</ul>
</li>
<li>La demande est envoyée et attend la validation de l'équipe MediLink. Votre plan est activé dès la validation.</li>
<li>L'<strong>historique des paiements</strong> affiche l'état de chaque demande.</li>
</ol>$h$,
  $h$<ol>
<li>افتح <strong>اشتراكي والحصص</strong>: تظهر خطتك الحالية وتاريخ انتهائها أعلى الصفحة.</li>
<li>في الخطة المطلوبة، انقر على <strong>اختر</strong>.</li>
<li>اختر طريقة الدفع:
<ul>
<li><strong>تحويل بنكي</strong> (بريدي موب، CCP أو البنك): قم بالتحويل، ثم أرفق الإثبات (صورة أو PDF)؛</li>
<li><strong>في المكان</strong>: ادفع لدى فريق ميديلينك.</li>
</ul>
</li>
<li>يُرسَل الطلب وينتظر موافقة فريق ميديلينك. تُفعَّل خطتك فور الموافقة.</li>
<li>يعرض <strong>سجل المدفوعات</strong> حالة كل طلب.</li>
</ol>$h$
)
ON CONFLICT (slug) DO NOTHING;
