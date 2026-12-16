import type { APIRoute } from "astro";

// Content-Signal (https://contentsignals.org): search and answering with the
// site's content (ai-input) are welcome, as llms.txt and the Markdown homepage
// intend; training is not, matching the zone's AI training setting.
const robotsTxt = `User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Disallow: /cdn-cgi/
Sitemap: ${new URL("sitemap-index.xml", import.meta.env.SITE).href}`.trim();

export const GET: APIRoute = () => {
  return new Response(robotsTxt, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
