import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { z } from "zod";
import { GET } from "./route";

const manifest = z.object({
  name: z.string(),
  start_url: z.string(),
  display: z.string(),
  icons: z.array(z.object({ sizes: z.string(), purpose: z.string() })),
});

test("the bot can be installed as an app", async () => {
  const response = GET();
  expect(response.headers.get("content-type")).toBe(
    "application/manifest+json",
  );
  const body = manifest.parse(await response.json());
  expect(body).toMatchObject({
    name: "AriketBotERP",
    start_url: "/",
    display: "standalone",
  });
  // Browsers ask for both of these sizes before they offer to install.
  expect(body.icons.map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual(
    ["192x192 any", "512x512 any", "512x512 maskable"],
  );
});

test.each([
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["maskable-512.png", 512],
])("%s really has its size", (file, size) => {
  const png = readFileSync(new URL(`./icons/${file}`, import.meta.url));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
});
