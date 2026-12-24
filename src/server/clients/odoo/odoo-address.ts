import "server-only";
import { OdooAddressError } from "~/server/clients/odoo/errors";

const metadataHosts = new Set(["metadata.google.internal", "metadata"]);
const isLinkLocal = (host: string) =>
  host.startsWith("169.254.") || /^\[?fe[89ab][0-9a-f]:/i.test(host);

/**
 * The origin to call. Keys travel with every request, so plain http is refused unless the administrator allows it
 * (a server on the same private network), and cloud metadata addresses are refused always.
 */
export const odooOrigin = (
  address: string,
  { allowHttp }: { allowHttp: boolean },
): string => {
  const url = URL.canParse(address.trim()) ? new URL(address.trim()) : null;
  if (url === null || url.username !== "" || url.password !== "")
    throw new OdooAddressError();
  const secure =
    url.protocol === "https:" || (allowHttp && url.protocol === "http:");
  const host = url.hostname.toLowerCase();
  if (!secure || metadataHosts.has(host) || isLinkLocal(host))
    throw new OdooAddressError();
  return url.origin;
};
