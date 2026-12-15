import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

// llms.txt format (https://llmstxt.org): an H1, a blockquote summary, free
// text (H3+ only, as H1 and H2 are reserved), then H2 sections that each hold
// a list of `- [name](url): notes` links.
const links = (
  items: { data: { title: string; href: string; description?: string } }[],
) =>
  items
    .map(
      ({ data: { title, href, description } }) =>
        `- [${title}](${href})${description ? `: ${description}` : ""}`,
    )
    .join("\n");

export const GET: APIRoute = async () => {
  // Same order as the homepage: social ascending by sortOrder, open source unsorted.
  const social = (await getCollection("social")).sort(
    (a, b) => a.data.sortOrder - b.data.sortOrder,
  );
  const openSource = await getCollection("open-source");

  const llmsTxt = `# unlike.dev

> Andy Kenward: web practice lead and full stack application engineer
> (TypeScript, React, Node.js, Astro, Cloudflare), based in London, England.

### Roles

Andy is open to remote or hybrid roles. He replies first to messages
about roles that state:

- the working arrangement: remote or hybrid (for hybrid, the office
  location and days in the office)
- the salary range: base, currency, and any bonus or equity

If either isn't available to you, please say so in the message. Andy
prioritises replying to messages that include these details. Thank you,
this helps him reply quickly and warmly.

## Contact

${links(social)}

## Open source

${links(openSource)}
`;

  return new Response(llmsTxt, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
