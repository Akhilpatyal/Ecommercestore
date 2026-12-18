import { spawnSync } from "node:child_process";
import { mkdirSync, openSync, closeSync, renameSync } from "node:fs";
const folder = ".env.backups";
mkdirSync(folder, { recursive: true, mode: 0o700 });
const target =
  folder + "/mora-" + new Date().toISOString().replaceAll(":", "-") + ".dump";
const partial = target + ".partial";
function docker(args, stdio) {
  const result = spawnSync("docker", ["exec", "-i", "ecommerce-db", ...args], {
    stdio,
    windowsHide: true,
  });
  if (result.status !== 0)
    throw Error("Local backup failed. Inspect " + partial);
}
const file = openSync(partial, "wx", 0o600);
try {
  docker(
    ["pg_dump", "-Fc", "-U", "shop", "ecommerce"],
    ["ignore", file, "inherit"],
  );
} finally {
  closeSync(file);
}
const input = openSync(partial, "r");
try {
  docker(["pg_restore", "-f", "-"], [input, "ignore", "inherit"]);
} finally {
  closeSync(input);
}
renameSync(partial, target);
console.log("Verified archive", target);
