// Pharmacy (É5 / 3.5): reading the code scanned by the pharmacist.
import { loadTs, check, done } from "./load-ts.mjs";

const { prescriptionCodeFrom } = await loadTs("src/lib/prescription-code.ts");

check(
  "code: raw code typed or sent by a USB scanner",
  prescriptionCodeFrom("  RX-DEMO-1 ") === "RX-DEMO-1",
);
check(
  "code: verification link printed in the QR",
  prescriptionCodeFrom("https://medilink.dz/verify-prescription/AbC_123-xyz?utm=1") ===
    "AbC_123-xyz",
);
check(
  "code: base64url token of a signed line",
  prescriptionCodeFrom("q8Zr0_kQ1v-3nY7pM2xL9aBcDeFgHiJk") !== null,
);
check(
  "code: anything else rejected",
  prescriptionCodeFrom("") === null &&
    prescriptionCodeFrom("abc") === null &&
    prescriptionCodeFrom("<script>alert(1)</script>") === null &&
    prescriptionCodeFrom("https://evil.example/other/path") === null,
);

done();
