// Types for the .png imports; next-env.d.ts has them too, but is not in git.
/// <reference types="next/image-types/global" />
import icon192 from "./icons/icon-192.png";
import icon512 from "./icons/icon-512.png";
import maskable512 from "./icons/maskable-512.png";

const png = (src: string, size: number, purpose: "any" | "maskable") => ({
  src,
  sizes: `${size}x${size}`,
  type: "image/png",
  purpose,
});

/**
 * Lets a phone, tablet or computer install the bot as an app. A route and not Next's `manifest.ts`,
 * because the layout has to ask for it with the visitor's cookies (see the link there).
 */
export function GET() {
  return Response.json(
    {
      id: "/",
      name: "AriketBotERP",
      short_name: "AriketBotERP",
      description: "Ask your Odoo in plain words.",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#ffffff",
      icons: [
        png(icon192.src, 192, "any"),
        png(icon512.src, 512, "any"),
        png(maskable512.src, 512, "maskable"),
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
