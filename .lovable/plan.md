# خطة فصل المنصة بين الطبيب والمريض

## نظرة عامة على الأدوار

| الدور | كيف يحصل على حساب | الصلاحيات |
|---|---|---|
| `clinic_admin` (مسير العيادة) | يدوياً — أول مستخدم في النظام أو يُمنح يدوياً | إنشاء حسابات الأطباء، إعادة تعيين كلمات السر |
| `doctor` (الطبيب) | المسير ينشئ الحساب ويسلّم البريد + كلمة سر مؤقتة. **لا يوجد تسجيل ذاتي** | كل ما هو موجود حالياً (مرضى، مواعيد، وصفات) + تغيير كلمة سره |
| `patient` (المريض) | تسجيل ذاتي ببريد + كلمة سر + رقم هاتف | حجز موعد، عرض ملفه، تحاليله، وصفاته (**بدون طباعة**) |

## التغييرات في قاعدة البيانات

1. **enum `app_role`**: إضافة `patient` (الموجود: `admin`, `clinic_admin`, `moderator`, `doctor`, `user`)
2. **جدول `patients`**: إضافة عمود `user_id uuid` (nullable) — يُربط بحساب المريض عبر الهاتف
3. **جدول `profiles`**: إضافة `must_change_password boolean default false`، `phone` (موجود) سيستخدم للربط
4. **حذف `handle_new_user_roles`** (الترقير الحالي يعطي كل مستخدم جديد دور `clinic_admin`+`doctor`). سيُستبدل بمنطق على مستوى التطبيق:
   - أول مستخدم في النظام يصبح `clinic_admin` تلقائياً
   - تسجيل المريض يضع دور `patient` فقط
   - الطبيب يُنشأ من قبل المسير (دور `doctor` فقط)
5. **سياسات RLS الجديدة**:
   - `patients`: SELECT يُسمح إذا `auth.uid() = doctor_id` أو `auth.uid() = user_id`
   - `visits`, `prescriptions`, `medical_files`, `medical_history`: SELECT يُسمح إذا الطبيب صاحب السجل أو إذا المريض المرتبط (via patients.user_id)
   - `appointments`: SELECT للمريض إذا `patient_id` يربطه به
   - دالة security definer `is_patient_owner(record_patient_id)` لتجنب التكرار
6. **دالة `link_patient_to_user`**: عند تسجيل مريض جديد، تبحث عن سجلات `patients` بنفس الهاتف و تربطها بـ `user_id`

## التغييرات في الكود

### 1. التحكم بالأدوار (`src/lib/auth.tsx`)
- إضافة `roles: AppRole[]` و `primaryRole` و `mustChangePassword` إلى السياق
- جلبها من `user_roles` و `profiles` بعد تسجيل الدخول

### 2. صفحات التسجيل
- **`/signup`** يصبح للمريض فقط: حقول الاسم، البريد، الهاتف، كلمة السر. عند الإنشاء يستدعي server function `signupPatient` التي:
  - تنشئ المستخدم
  - تضيف دور `patient`
  - تربط ملفات `patients` الموجودة بنفس الهاتف
- **حذف زر Google** (لتبسيط الفصل بين الأدوار)
- **`/login`** يبقى كما هو لكن بعد الدخول يُوجَّه حسب الدور

### 3. حسابات الأطباء (server functions جديدة)
- `src/lib/admin-doctors.functions.ts`:
  - `createDoctor({ email, fullName, specialty, tempPassword })` — يستخدم `supabaseAdmin`، ينشئ المستخدم، يضع `must_change_password=true`، يضيف دور `doctor`
  - `resetDoctorPassword({ doctorId, newPassword })`
- محمية بـ `requireSupabaseAuth` + فحص دور `clinic_admin`

### 4. صفحات جديدة
- **`/admin/doctors`** (لـ `clinic_admin` فقط): قائمة الأطباء + نموذج إنشاء + زر إعادة تعيين كلمة السر، تعرض كلمة السر المؤقتة لمرة واحدة
- **`/change-password`**: يجبر الطبيب على تغيير كلمة سره عند `must_change_password=true`، middleware يعيد التوجيه تلقائياً
- **`/patient`** (بوابة المريض): تبويبات
  - معلوماتي
  - مواعيدي (حجز جديد، إلغاء الموعد المعلق)
  - زياراتي
  - وصفاتي (عرض فقط، **بدون زر طباعة**)
  - تحاليلي وملفاتي (عرض/تنزيل ملفات `medical_files`)

### 5. صفحة حجز المواعيد للمريض المسجل
- **`/patient/book`**: قائمة منسدلة بكل الأطباء (من `profiles` العامة)، اختيار وقت + تاريخ + سبب. يُسجّل بـ `patient_id = auth.uid` المرتبط بـ `patients.user_id`. الرابط القديم `/book/$doctorId` يبقى للحجز العام بدون حساب.

### 6. التوجيه حسب الدور
- `/dashboard` و `_authenticated` يقرران:
  - `patient` → إعادة توجيه إلى `/patient`
  - `doctor` مع `must_change_password` → `/change-password`
  - `doctor` → `/dashboard`
  - `clinic_admin` → يرى رابط `/admin/doctors` في الهيدر

### 7. `AppHeader` بثلاثة أوجه
- روابط الطبيب الحالية تظهر فقط لدور `doctor`
- المريض يرى: ملفي، مواعيدي، تحاليلي، وصفاتي
- المسير يرى زر "إدارة الأطباء" بالإضافة لدوره

### 8. إخفاء الطباعة للمريض
- في `PrescriptionsTab` و `PrescriptionPrintDialog`: زر الطباعة يظهر فقط إذا الدور `doctor`

### 9. الترجمات
- إضافة مفاتيح: `patient_portal`, `my_appointments`, `my_prescriptions`, `my_lab_results`, `manage_doctors`, `add_doctor`, `temp_password`, `reset_password`, `must_change_password`, `change_password_now`, `book_with_doctor`, إلخ. (عربي + فرنسي)

## الأمان
- جميع server functions الإدارية تتحقق من `has_role(auth.uid(), 'clinic_admin')` قبل الاستخدام
- `supabaseAdmin` لا يُستورد إلا في ملفات `*.functions.ts` للمسؤول
- RLS تضمن أن المريض لا يرى إلا سجلاته
- الطبيب لا يستطيع رفع نفسه إلى `clinic_admin` لأن `user_roles` insert محظور بـ RLS

## ملاحظات
- المستخدم الحالي (إن وُجد) سيحتفظ بدوريه `clinic_admin` + `doctor` حتى لا يفقد الوصول
- أزرار "تسجيل بـ Google" تُحذف من المنصة لأن المريض يحتاج ربط بالهاتف، والطبيب لا يُسجّل بنفسه
