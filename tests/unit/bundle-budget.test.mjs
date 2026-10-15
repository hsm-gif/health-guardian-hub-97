// Bundle budget per route (É7): cost = files a page adds on top of the shared entry.
import { check, done } from "./load-ts.mjs";
import { routeCosts, budgetOf, ROUTE_BUDGET } from "../../scripts/bundle-budget.mjs";

const manifest = {
  clientEntry: "/e.js",
  routes: {
    __root__: { children: ["/_auth", "/about"], preloads: ["/e.js", "/shared.js"] },
    "/_auth": { children: ["/_auth/a", "/_auth/b"], preloads: ["/shell.js", "/shared.js"] },
    "/_auth/a": { preloads: ["/a.js", "/shell.js", "/pdf.js"] },
    "/_auth/b": { preloads: ["/b.js"] },
    "/about": { preloads: ["/about.js"] },
    "/api/x": { preloads: [] },
  },
};
const sizes = {
  "/e.js": 100,
  "/shared.js": 50,
  "/shell.js": 30,
  "/a.js": 5,
  "/b.js": 7,
  "/pdf.js": 120,
  "/about.js": 3,
};
const { entry, costs } = routeCosts(manifest, (f) => sizes[f]);
const by = Object.fromEntries(costs.map((c) => [c.route, c.bytes]));
check("entry = client entry + root preloads", entry === 150);
check("page cost includes its layout, counted once", by["/_auth/a"] === 155);
check("shared entry files are not counted again", by["/_auth/b"] === 37);
check("layouts and API routes are not pages", !("/_auth" in by) && !("/api/x" in by));
check("sorted heaviest first", costs[0].route === "/_auth/a");
check("default budget is 200 KB", budgetOf("/x") === ROUTE_BUDGET && ROUTE_BUDGET === 200 * 1024);
check(
  "LiveKit page has its own budget",
  budgetOf("/_authenticated/teleconsultation/$id") > ROUTE_BUDGET,
);

done();
