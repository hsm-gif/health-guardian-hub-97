// Launches Electron for development. Terminals inside VS Code (itself an
// Electron app) export ELECTRON_RUN_AS_NODE=1, which would start Electron as
// plain Node and break `require("electron")` — drop it for the child process.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..");
const electron = createRequire(join(desktop, "package.json"))("electron");
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, [desktop, ...process.argv.slice(2)], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 0));
