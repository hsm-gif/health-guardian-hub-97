// Laboratory (docs/LABORATOIRE-PLAN.md): analyzer source addresses.
import { loadTs, check, done } from "./load-ts.mjs";

const net = await loadTs("src/lib/lab/net.ts");

// ---------- L1: allowed_ip of an analyzer ----------
check("net: no rule allows every address", net.ipAllowed("203.0.113.9", null));
check("net: exact IPv4", net.ipAllowed("192.168.1.20", "192.168.1.20"));
check("net: other IPv4 refused", !net.ipAllowed("192.168.1.21", "192.168.1.20/32"));
check("net: IPv4 inside a /24", net.ipAllowed("192.168.1.250", "192.168.1.0/24"));
check("net: IPv4 outside a /24", !net.ipAllowed("192.168.2.1", "192.168.1.0/24"));
check("net: IPv4-mapped IPv6 counts as IPv4", net.ipAllowed("::ffff:10.0.0.5", "10.0.0.0/8"));
check("net: empty address refused when a rule exists", !net.ipAllowed("", "10.0.0.0/8"));
check("net: malformed address refused", !net.ipAllowed("10.0.0", "10.0.0.0/8"));
check("net: exact IPv6", net.ipAllowed("2001:db8::1", "2001:db8::1/128"));
check("net: IPv6 prefix other than /128 refused", !net.ipAllowed("2001:db8::1", "2001:db8::/64"));
check(
  "net: client address is the first X-Forwarded-For entry",
  net.clientIp("198.51.100.7, 10.0.0.1") === "198.51.100.7",
);

done();
