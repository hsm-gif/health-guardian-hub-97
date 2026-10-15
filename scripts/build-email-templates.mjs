#!/usr/bin/env node
// Supabase Auth e-mail templates in the "Andalousie moderne" identity (É8),
// in Arabic, French and English (the recipient's language is unknown when
// Supabase sends them). Writes supabase/templates/*.html, referenced by
// supabase/config.toml for the local stack. On the hosted project, paste
// each file in Authentication > Email Templates (docs/MISE-EN-PRODUCTION.md).
//
//   node scripts/build-email-templates.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "templates");

// Same values as the light tokens of src/styles.css (hex: e-mail clients
// do not support oklch).
const C = {
  ivory: "#fcf9f5",
  card: "#fffefc",
  ink: "#161f30",
  muted: "#5c6472",
  lapis: "#2d54a0",
  gold: "#8a5f18",
  border: "#e7e2d9",
};

export const TEMPLATES = {
  invite: {
    subject: "MediLink — Invitation · دعوة · Invitation",
    fr: [
      "Vous êtes invité sur MediLink",
      "Un compte a été préparé pour vous. Choisissez votre mot de passe pour l'activer.",
      "Activer mon compte",
    ],
    ar: ["أنت مدعو إلى ميديلينك", "تم إعداد حساب لك. اختر كلمة المرور لتفعيله.", "تفعيل حسابي"],
    en: [
      "You are invited to MediLink",
      "An account has been prepared for you. Choose your password to activate it.",
      "Activate my account",
    ],
  },
  confirmation: {
    subject: "MediLink — Confirmez votre adresse · تأكيد البريد · Confirm your e-mail",
    fr: [
      "Confirmez votre adresse e-mail",
      "Un dernier clic pour terminer votre inscription.",
      "Confirmer mon adresse",
    ],
    ar: ["أكّد بريدك الإلكتروني", "نقرة أخيرة لإتمام التسجيل.", "تأكيد بريدي"],
    en: [
      "Confirm your e-mail address",
      "One last click to finish signing up.",
      "Confirm my address",
    ],
  },
  recovery: {
    subject: "MediLink — Nouveau mot de passe · كلمة مرور جديدة · New password",
    fr: [
      "Réinitialiser votre mot de passe",
      "Ce lien est valable une heure. Si vous n'avez rien demandé, ignorez cet e-mail.",
      "Choisir un nouveau mot de passe",
    ],
    ar: [
      "إعادة تعيين كلمة المرور",
      "هذا الرابط صالح لمدة ساعة. إن لم تطلب ذلك، تجاهل هذه الرسالة.",
      "اختيار كلمة مرور جديدة",
    ],
    en: [
      "Reset your password",
      "This link is valid for one hour. If you did not ask for it, ignore this e-mail.",
      "Choose a new password",
    ],
  },
  magic_link: {
    subject: "MediLink — Lien de connexion · رابط الدخول · Sign-in link",
    fr: [
      "Votre lien de connexion",
      "Ce lien vous connecte directement. Il ne fonctionne qu'une fois.",
      "Me connecter",
    ],
    ar: ["رابط الدخول الخاص بك", "يُدخلك هذا الرابط مباشرة، ويعمل مرة واحدة فقط.", "تسجيل الدخول"],
    en: ["Your sign-in link", "This link signs you in directly. It works only once.", "Sign in"],
  },
};

const block = (lang, [title, text, cta]) => {
  const rtl = lang === "ar";
  const font = rtl ? "Tahoma, Arial, sans-serif" : "Georgia, 'Times New Roman', serif";
  return `
          <tr><td dir="${rtl ? "rtl" : "ltr"}" lang="${lang}" style="padding:24px 32px;border-top:1px solid ${C.border};text-align:${rtl ? "right" : "left"}">
            <h1 style="margin:0 0 8px;font:600 20px/1.35 ${font};color:${C.ink}">${title}</h1>
            <p style="margin:0 0 18px;font:15px/1.6 Arial, sans-serif;color:${C.muted}">${text}</p>
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:${C.lapis};color:#fdfcf9;text-decoration:none;font:600 15px Arial, sans-serif;padding:12px 22px;border-radius:10px">${cta}</a>
          </td></tr>`;
};

export function render(t) {
  return `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>MediLink</title></head>
  <body style="margin:0;padding:0;background:${C.ivory}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory}">
      <tr><td align="center" style="padding:32px 16px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border:1px solid ${C.border};border-radius:16px;overflow:hidden">
          <tr><td style="background:${C.lapis};height:6px;font-size:0;line-height:0">&nbsp;</td></tr>
          <tr><td style="padding:22px 32px 6px;font:600 22px Georgia, 'Times New Roman', serif;color:${C.ink}">
            <span style="color:${C.gold}">&#10022;</span> Medi<span style="color:${C.lapis}">Link</span>
          </td></tr>${block("ar", t.ar)}${block("fr", t.fr)}${block("en", t.en)}
          <tr><td style="padding:18px 32px;border-top:1px solid ${C.border};font:12px/1.6 Arial, sans-serif;color:${C.muted}">
            {{ .SiteURL }} · MediLink
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  for (const [name, t] of Object.entries(TEMPLATES)) {
    writeFileSync(join(OUT, `${name}.html`), render(t));
    console.log(`supabase/templates/${name}.html`);
  }
}
