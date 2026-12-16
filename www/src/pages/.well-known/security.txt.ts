import type { APIRoute } from "astro";
import { EMAIL } from "../../config";

// security.txt (RFC 9116). Expires must be under a year away; it is set from
// the build time, and every deploy rebuilds, so it rolls forward on its own.
// This is the one plain-text file that carries EMAIL: reporters need it.
// The Content-Type below only applies on the dev server; on Workers the
// charset RFC 9116 requires comes from www/public/_headers.
const DAY = 24 * 60 * 60 * 1000;

export const GET: APIRoute = () => {
  const expires = new Date(Date.now() + 180 * DAY);
  expires.setUTCHours(0, 0, 0, 0);

  const securityTxt = `Contact: mailto:${EMAIL}
Expires: ${expires.toISOString()}
Preferred-Languages: en
Canonical: ${new URL("/.well-known/security.txt", import.meta.env.SITE).href}
`;

  return new Response(securityTxt, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
