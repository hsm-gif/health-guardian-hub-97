// Consultation templates (É5 / 3.8): matching the specialty, filling the form.
import { loadTs, check, done } from "./load-ts.mjs";

const { BUILTIN_TEMPLATES, builtinTemplatesFor, applyTemplate } = await loadTs(
  "src/lib/consultation-templates.ts",
);

check(
  "every template is complete in the three languages",
  BUILTIN_TEMPLATES.every((tpl) =>
    ["name", "symptoms", "notes"].every((f) => ["fr", "ar", "en"].every((l) => tpl[f][l]?.trim())),
  ),
);
check(
  "template ids are unique",
  new Set(BUILTIN_TEMPLATES.map((t) => t.id)).size === BUILTIN_TEMPLATES.length,
);
check(
  "no template prescribes a treatment",
  BUILTIN_TEMPLATES.every((t) => !/\bmg\b|comprim/i.test(t.notes.fr)),
);

check(
  "French specialty with accents first",
  builtinTemplatesFor(["Cardiologue"])[0].id === "cardiology",
);
check("Arabic specialty", builtinTemplatesFor(["طب الأطفال"])[0].id === "pediatrics");
check(
  "several specialties",
  builtinTemplatesFor([null, "Gynécologie-obstétrique"])[0].id === "prenatal",
);
check(
  "gastro-enterology does not match ENT",
  builtinTemplatesFor(["Gastro-entérologie"])[0].id === "general",
);
check(
  "all templates always offered",
  builtinTemplatesFor(["Cardiologie"]).length === BUILTIN_TEMPLATES.length,
);

const tpl = { symptoms: "Motif :", notes: "TA … mmHg" };
check(
  "empty form takes the template",
  applyTemplate({ symptoms: "", notes: " " }, tpl).notes === "TA … mmHg",
);
check(
  "doctor's text stays first",
  applyTemplate({ symptoms: "Fièvre  ", notes: "" }, tpl).symptoms === "Fièvre\nMotif :",
);

done();
