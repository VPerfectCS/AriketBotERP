import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { env } from "~/env";
import { SecretUnreadableError } from "~/server/settings/errors";

const format = "v1";
const algorithm = "aes-256-gcm";

const keyOf = (secret: string) =>
  Buffer.from(hkdfSync("sha256", secret, "", "ariketboterp secret box", 32));

/** Encrypts API keys for the database. `context` names the row's owner, so a copied value opens nowhere else. */
export const createSecretBox = (secret: string) => {
  const key = keyOf(secret);
  return {
    seal: (plain: string, context: string) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv(algorithm, key, iv);
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([
        cipher.update(plain, "utf8"),
        cipher.final(),
      ]);
      return [format, iv, cipher.getAuthTag(), body]
        .map((part) =>
          typeof part === "string" ? part : part.toString("base64url"),
        )
        .join(".");
    },
    open: (sealed: string, context: string) => {
      const [version, iv, tag, body] = sealed.split(".");
      if (version !== format || !iv || !tag || body === undefined)
        throw new SecretUnreadableError();
      try {
        const decipher = createDecipheriv(
          algorithm,
          key,
          Buffer.from(iv, "base64url"),
        );
        decipher.setAAD(Buffer.from(context));
        decipher.setAuthTag(Buffer.from(tag, "base64url"));
        return Buffer.concat([
          decipher.update(Buffer.from(body, "base64url")),
          decipher.final(),
        ]).toString("utf8");
      } catch {
        throw new SecretUnreadableError();
      }
    },
  };
};

export const secretBox = () =>
  createSecretBox(env.ARIKET_SECRET_KEY ?? env.BETTER_AUTH_SECRET);
