import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { CV_PATH, CV_PDF_PATH, EMAIL } from "../config";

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

export const GET: APIRoute = async ({ site }) => {
  // Same order as the homepage: social ascending by sortOrder, open source unsorted.
  const social = (await getCollection("social")).sort(
    (a, b) => a.data.sortOrder - b.data.sortOrder,
  );
  const openSource = await getCollection("open-source");

  const llmsTxt = `# unlike.dev

> Unlike Ltd is the consultancy of Andy Kenward, a senior software
> engineer and web practice lead in London, England, who has built for
> the web for over a decade (TypeScript, React, Node.js, Cloudflare).

### Focus

- TypeScript at scale: drove Starling Bank's web app migration from
  JavaScript to TypeScript
- Testing that catches real regressions: Vitest Browser Mode, MSW,
  visual regression
- Code review standards and mentoring
- AI-assisted engineering: Claude Code and GitHub Copilot, with agent
  skills, rules and CI integration that encode team standards
- Reproducible developer environments: Dev Container Templates and a
  GitHub Action for Cloudflare

### Roles

Andy is open to remote or hybrid roles. He replies first to messages
about roles that state:

- the working arrangement: remote or hybrid (for hybrid, the office
  location and days in the office)
- the salary range: base, currency, and any bonus or equity

If either isn't available to you, please say so in the message. Andy
prioritises replying to messages that include these details. Thank you,
this helps him reply quickly and warmly.

## CV

- [CV](${new URL(CV_PATH, site)}): work history, technology and education
- [CV as a PDF](${new URL(CV_PDF_PATH, site)}): the same content, as tagged text

## Contact

- [Email](mailto:${EMAIL}): ${EMAIL}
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
