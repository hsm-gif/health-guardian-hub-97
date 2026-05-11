
## الهدف

بناء **الوصفة الطبية الذكية (AI-Powered Prescription)** كميزة أولى متكاملة فوق ما هو موجود، مع تجهيز قاعدة بسيطة للأدوار (Admin عيادة + أطباء) لتمهيد الطريق للمراحل القادمة (مختبر، مخزون، شات، Social Feed).

التيليميديسن (الفيديو) **مؤجل**.

---

## ما سيتم تنفيذه في هذه الجولة

### 1. الوصفة الذكية بالـ AI (الميزة الرئيسية)

داخل صفحة المريض، عند إضافة وصفة جديدة، يصبح هناك زر **"تحليل بالذكاء الاصطناعي"** يقوم بـ:

- **تحليل تاريخ المريض**: يقرأ allergies, medical_history, الوصفات السابقة, والزيارات.
- **كشف تضارب الأدوية (Drug-Drug Interaction)**: يقارن الدواء الجديد مع الأدوية الفعالة الحالية للمريض.
- **التحقق من الحساسية**: يطابق مع حقل allergies.
- **اقتراح جرعة وتحذيرات**: بناءً على عمر المريض وحالته.
- **اقتراح تشخيصي**: عند إدخال الأعراض في الزيارة، يقترح تشخيصات محتملة (informational فقط مع disclaimer طبي).

النتيجة تُعرض في لوحة جانبية داخل dialog الوصفة:
- ✅ آمن / ⚠️ تحذير / 🛑 خطر
- شرح موجز + التوصية
- زر "تطبيق التعديلات المقترحة" أو "تجاهل والمتابعة"

### 2. تأسيس نظام الأدوار (تحضير للمستقبل)

إضافة جدول `user_roles` بـ enum: `clinic_admin`, `doctor`, `assistant` + دالة `has_role()` (security definer). 
في هذه الجولة الأدوار ستُنشأ تلقائياً (كل مستخدم جديد = `clinic_admin` + `doctor` لنفسه)، لكن البنية ستكون جاهزة لإضافة أطباء تحت admin لاحقاً.

### 3. سجل تحليلات AI

جدول `ai_prescription_checks` لحفظ كل تحليل (الدواء، النتيجة، التحذيرات، تاريخ التنفيذ) للمراجعة والتدقيق.

---

## التفاصيل التقنية

### قاعدة البيانات (migrations)

```sql
-- enum الأدوار
CREATE TYPE app_role AS ENUM ('clinic_admin', 'doctor', 'assistant');

-- جدول الأدوار
CREATE TABLE user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role app_role NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, role)
);

-- دالة has_role (SECURITY DEFINER)
CREATE FUNCTION has_role(_user_id uuid, _role app_role) RETURNS boolean ...

-- سجل التحليلات
CREATE TABLE ai_prescription_checks (
  id uuid PRIMARY KEY,
  doctor_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  medication text NOT NULL,
  severity text, -- safe | warning | danger
  warnings jsonb,
  recommendations text,
  raw_response jsonb,
  created_at timestamptz DEFAULT now()
);

-- RLS: الطبيب يرى ويدير سجلاته فقط
```

### Server Function (Lovable AI Gateway)

`src/lib/ai-prescription.functions.ts` — server function محمية بـ `requireSupabaseAuth`:

```text
Input: { patient_id, new_medication, dosage, symptoms? }

Steps:
1. تحميل بيانات المريض (allergies, age, gender)
2. تحميل الوصفات الفعالة الحالية
3. تحميل medical_history
4. استدعاء google/gemini-3-flash-preview عبر Lovable AI Gateway
   مع structured output (Output.object via zod):
   {
     severity: 'safe' | 'warning' | 'danger',
     interactions: [{ drug, risk, explanation }],
     allergy_alerts: [...],
     dosage_advice: string,
     recommendations: string,
     suggested_diagnoses?: [...]
   }
5. حفظ النتيجة في ai_prescription_checks
6. إرجاع للواجهة
```

نظام البرومبت يحتوي تحذيراً طبياً صريحاً + يفرض اللغة العربية.

### الواجهة

- **`PrescriptionsTab.tsx`**: تعديل dialog إضافة الوصفة ليصبح بعمودين:
  - يسار: الحقول الحالية (medication, dosage, frequency, duration)
  - يمين: لوحة AI Analysis (زر "تحليل" + النتائج بـ Badges ملونة + Accordion للتفاصيل)
- **مكون جديد** `AiAnalysisPanel.tsx` لعرض النتائج.
- زر "تحليل" يُعطّل أثناء التحميل ويُظهر spinner.

### الترجمات (i18n)

إضافة مفاتيح: `ai_analyze`, `ai_analyzing`, `severity_safe`, `severity_warning`, `severity_danger`, `drug_interactions`, `allergy_alerts`, `dosage_advice`, `recommendations`, `suggested_diagnoses`, `ai_disclaimer` بالعربية والفرنسية.

---

## ملاحظات مهمة

- **لا حاجة لمفتاح API**: نستخدم Lovable AI Gateway (`LOVABLE_API_KEY` متوفر) مع موديل `google/gemini-3-flash-preview`.
- **Disclaimer طبي**: تحذير دائم في الواجهة بأن AI أداة مساعدة فقط ولا تغني عن الحكم الطبي.
- **الأمان**: كل الاستدعاءات عبر server function (محمية بـ auth) — لا يُكشف أي مفتاح للعميل.
- باقي الميزات (مختبر، مخزون، شات، social feed، multi-tenant كامل، HR) ستتم في جولات لاحقة، كل واحدة في خطة مستقلة.

---

## الخطوات التالية المقترحة (بعد هذه الجولة)

1. نظام الأطباء المتعدد + موافقة admin العيادة
2. وحدة المختبر (طلبات تحاليل + نتائج PDF)
3. المخزون مع تنبيهات الصلاحية
4. الشات الفوري + Social Feed
5. حضور/انصراف ورواتب (HR)
