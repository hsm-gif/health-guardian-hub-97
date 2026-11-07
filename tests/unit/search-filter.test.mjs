// Search text placed in a PostgREST filter (P5 / A3, filter injection of P1).
import { loadTs, check, done } from "./load-ts.mjs";

const { filterText } = await loadTs("src/lib/search-filter.ts");

check(
  "names kept, accents and Arabic too",
  filterText("Benali Aïcha بن علي") === "Benali Aïcha بن علي",
);
check("phone numbers kept", filterText("+213 550-00-00-01") === "+213 550-00-00-01");
check(
  "filter syntax removed (comma, parentheses, star, percent, dot)",
  filterText("a,full_name.eq.x)(*%") === "a full name eq x",
);
check("spaces collapsed and trimmed", filterText("  a   b  ") === "a b");
check("80 characters at most", filterText("x".repeat(200)).length === 80);
done();
