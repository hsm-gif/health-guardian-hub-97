// TOTP helper of the role walk-through (tests/e2e): RFC 6238 test vectors.
import { check, done } from "./load-ts.mjs";
import { totp, base32Decode } from "../e2e/totp.mjs";

// Secret "12345678901234567890" (ASCII) in base32.
const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
check("base32 decoding", base32Decode(secret).toString() === "12345678901234567890");
check("T = 59 s", totp(secret, 59_000, 8) === "94287082");
check("T = 1111111109 s", totp(secret, 1111111109_000, 8) === "07081804");
check("T = 2000000000 s", totp(secret, 2000000000_000, 8) === "69279037");
check("6 digits by default", totp(secret, 59_000) === "287082");

done();
