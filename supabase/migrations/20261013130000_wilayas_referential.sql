-- Phase 2 — Algerian wilayas referential (69 wilayas, 2026 reorganisation).
-- Source of truth shared with src/lib/wilayas.ts. 59–69 follow the numbering of
-- the presidential decree published in Journal officiel n°40 (2026).

CREATE TABLE IF NOT EXISTS public.wilayas (
  code text PRIMARY KEY CHECK (code ~ '^[0-9]{2}$'),
  name text NOT NULL,
  name_ar text NOT NULL,
  parent_code text REFERENCES public.wilayas(code)
);

ALTER TABLE public.wilayas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read wilayas" ON public.wilayas;
CREATE POLICY "Public read wilayas" ON public.wilayas FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admin manages wilayas" ON public.wilayas;
CREATE POLICY "Admin manages wilayas" ON public.wilayas FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'platform_admin')) WITH CHECK (public.has_role(auth.uid(), 'platform_admin'));

-- Parents must exist before children: insert without parent, then set it.
INSERT INTO public.wilayas (code, name, name_ar) VALUES
  ('01', 'Adrar', 'أدرار'),
  ('02', 'Chlef', 'الشلف'),
  ('03', 'Laghouat', 'الأغواط'),
  ('04', 'Oum El Bouaghi', 'أم البواقي'),
  ('05', 'Batna', 'باتنة'),
  ('06', 'Béjaïa', 'بجاية'),
  ('07', 'Biskra', 'بسكرة'),
  ('08', 'Béchar', 'بشار'),
  ('09', 'Blida', 'البليدة'),
  ('10', 'Bouira', 'البويرة'),
  ('11', 'Tamanrasset', 'تمنراست'),
  ('12', 'Tébessa', 'تبسة'),
  ('13', 'Tlemcen', 'تلمسان'),
  ('14', 'Tiaret', 'تيارت'),
  ('15', 'Tizi Ouzou', 'تيزي وزو'),
  ('16', 'Alger', 'الجزائر'),
  ('17', 'Djelfa', 'الجلفة'),
  ('18', 'Jijel', 'جيجل'),
  ('19', 'Sétif', 'سطيف'),
  ('20', 'Saïda', 'سعيدة'),
  ('21', 'Skikda', 'سكيكدة'),
  ('22', 'Sidi Bel Abbès', 'سيدي بلعباس'),
  ('23', 'Annaba', 'عنابة'),
  ('24', 'Guelma', 'قالمة'),
  ('25', 'Constantine', 'قسنطينة'),
  ('26', 'Médéa', 'المدية'),
  ('27', 'Mostaganem', 'مستغانم'),
  ('28', 'M''Sila', 'المسيلة'),
  ('29', 'Mascara', 'معسكر'),
  ('30', 'Ouargla', 'ورقلة'),
  ('31', 'Oran', 'وهران'),
  ('32', 'El Bayadh', 'البيض'),
  ('33', 'Illizi', 'إليزي'),
  ('34', 'Bordj Bou Arréridj', 'برج بوعريريج'),
  ('35', 'Boumerdès', 'بومرداس'),
  ('36', 'El Tarf', 'الطارف'),
  ('37', 'Tindouf', 'تندوف'),
  ('38', 'Tissemsilt', 'تيسمسيلت'),
  ('39', 'El Oued', 'الوادي'),
  ('40', 'Khenchela', 'خنشلة'),
  ('41', 'Souk Ahras', 'سوق أهراس'),
  ('42', 'Tipaza', 'تيبازة'),
  ('43', 'Mila', 'ميلة'),
  ('44', 'Aïn Defla', 'عين الدفلى'),
  ('45', 'Naâma', 'النعامة'),
  ('46', 'Aïn Témouchent', 'عين تموشنت'),
  ('47', 'Ghardaïa', 'غرداية'),
  ('48', 'Relizane', 'غليزان'),
  ('49', 'Timimoun', 'تيميمون'),
  ('50', 'Bordj Badji Mokhtar', 'برج باجي مختار'),
  ('51', 'Ouled Djellal', 'أولاد جلال'),
  ('52', 'Béni Abbès', 'بني عباس'),
  ('53', 'In Salah', 'عين صالح'),
  ('54', 'In Guezzam', 'عين قزام'),
  ('55', 'Touggourt', 'تقرت'),
  ('56', 'Djanet', 'جانت'),
  ('57', 'El M''Ghair', 'المغير'),
  ('58', 'El Meniaa', 'المنيعة'),
  ('59', 'Aflou', 'أفلو'),
  ('60', 'Barika', 'بريكة'),
  ('61', 'El Kantara', 'القنطرة'),
  ('62', 'Bir El Ater', 'بئر العاتر'),
  ('63', 'El Aricha', 'العريشة'),
  ('64', 'Ksar Chellala', 'قصر الشلالة'),
  ('65', 'Aïn Oussara', 'عين وسارة'),
  ('66', 'Messaad', 'مسعد'),
  ('67', 'Ksar El Boukhari', 'قصر البخاري'),
  ('68', 'Bou Saâda', 'بوسعادة'),
  ('69', 'El Abiodh Sidi Cheikh', 'الأبيض سيدي الشيخ')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, name_ar = EXCLUDED.name_ar;

UPDATE public.wilayas w SET parent_code = v.parent
FROM (VALUES
  ('49', '01'),
  ('50', '01'),
  ('51', '07'),
  ('52', '08'),
  ('53', '11'),
  ('54', '11'),
  ('55', '30'),
  ('56', '33'),
  ('57', '39'),
  ('58', '47'),
  ('59', '03'),
  ('60', '05'),
  ('61', '07'),
  ('62', '12'),
  ('63', '13'),
  ('64', '14'),
  ('65', '17'),
  ('66', '17'),
  ('67', '26'),
  ('68', '28'),
  ('69', '32')
) AS v(code, parent)
WHERE w.code = v.code;

-- Structured wilaya on the entities used for search, statistics and epidemiology.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wilaya_code text REFERENCES public.wilayas(code);
ALTER TABLE public.clinics ADD COLUMN IF NOT EXISTS wilaya_code text REFERENCES public.wilayas(code);
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS wilaya_code text REFERENCES public.wilayas(code);
CREATE INDEX IF NOT EXISTS idx_profiles_wilaya ON public.profiles(wilaya_code);
CREATE INDEX IF NOT EXISTS idx_clinics_wilaya ON public.clinics(wilaya_code);
CREATE INDEX IF NOT EXISTS idx_patients_wilaya ON public.patients(wilaya_code);

-- Best-effort backfill from the legacy free-text city when it is exactly a wilaya name.
UPDATE public.profiles p SET wilaya_code = w.code
FROM public.wilayas w
WHERE p.wilaya_code IS NULL AND p.country IN ('DZ', 'Algeria', 'Algérie')
  AND (lower(p.city) = lower(w.name) OR p.city = w.name_ar);
UPDATE public.clinics c SET wilaya_code = w.code
FROM public.wilayas w
WHERE c.wilaya_code IS NULL
  AND (lower(c.city) = lower(w.name) OR c.city = w.name_ar);
