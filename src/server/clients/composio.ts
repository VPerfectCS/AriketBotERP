import "server-only";
import { Composio } from "@composio/core";
import { VercelProvider } from "@composio/vercel";
import { env } from "~/env";
import { AppsNotSetUpError } from "~/server/composio/errors";

const cache: { client?: Composio<VercelProvider> } = {};

/** The app's one Composio client, with AI SDK tools; built on first use. */
export const composioClient = () => {
  if (env.COMPOSIO_API_KEY === undefined) throw new AppsNotSetUpError();
  cache.client ??= new Composio({
    apiKey: env.COMPOSIO_API_KEY,
    provider: new VercelProvider(),
  });
  return cache.client;
};
