// Branded Supabase e-mails (É8): generated files and config.toml stay in sync.
import { readFileSync } from "node:fs";
import { check, done } from "./load-ts.mjs";
import { TEMPLATES, render } from "../../scripts/build-email-templates.mjs";

const toml = readFileSync(new URL("../../supabase/config.toml", import.meta.url), "utf8");
for (const [name, t] of Object.entries(TEMPLATES)) {
  const file = readFileSync(
    new URL(`../../supabase/templates/${name}.html`, import.meta.url),
    "utf8",
  );
  check(`${name}.html à jour (node scripts/build-email-templates.mjs)`, file === render(t));
  check(`${name} : lien de l'e-mail présent`, file.includes("{{ .ConfirmationURL }}"));
  check(
    `${name} : trois langues`,
    ['lang="ar"', 'lang="fr"', 'lang="en"'].every((l) => file.includes(l)),
  );
  check(
    `${name} : déclaré dans config.toml avec le même objet`,
    toml.includes(
      `[auth.email.template.${name}]\nsubject = "${t.subject}"\ncontent_path = "./supabase/templates/${name}.html"`,
    ),
  );
}
done();
