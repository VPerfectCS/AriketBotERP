// Writes compose.yml and a new .env into the folder mounted at /out, the same way on Linux, macOS and Windows.
// usage: docker run --rm -u 0 -v "${PWD}:/out" ghcr.io/vperfectcs/ariketboterp node setup.js you@example.com
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  chownSync,
  copyFileSync,
  existsSync,
  statSync,
  writeFileSync,
} from "node:fs";

/** @param {string} message */
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const email = process.argv[2] ?? "";
const [envFile, composeFile] = ["/out/.env", "/out/compose.yml"];
if (!/^[^\s@"'$\\]+@[^\s@"'$\\]+\.[^\s@"'$\\]+$/.test(email))
  stop("Give the administrator's email address, like you@example.com.");
if (!existsSync("/out"))
  stop('Mount the folder to install into: -v "${PWD}:/out"');
// A new .env would make a running install's saved keys and database unreadable.
for (const file of [envFile, composeFile])
  if (existsSync(file))
    stop(`${file.slice(5)} is already in this folder. Nothing was changed.`);

/** @param {number} bytes */
const secret = (bytes) => randomBytes(bytes).toString("hex");
const env = [
  `POSTGRES_PASSWORD=${secret(24)}`,
  `BETTER_AUTH_SECRET=${secret(32)}`,
  `ARIKET_SECRET_KEY=${secret(32)}`,
  "BETTER_AUTH_URL=http://localhost:3000",
  `ARIKET_ADMIN_EMAIL=${email}`,
];
writeFileSync(envFile, `${env.join("\n")}\n`, { mode: 0o600 });
copyFileSync("compose.yml", composeFile);
chmodSync(composeFile, 0o644);
// The container writes as root; the files belong to whoever owns the folder.
const { uid, gid } = statSync("/out");
for (const file of [envFile, composeFile]) chownSync(file, uid, gid);
process.stdout.write(
  `compose.yml and .env are ready. Keep a copy of .env in a safe place.\nNext: docker compose up -d, then open http://localhost:3000 and sign up as ${email}.\n`,
);
