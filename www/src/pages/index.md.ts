import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import {
  CV_PATH,
  CV_PDF_PATH,
  META_SITE_DESCRIPTION,
  META_SITE_TITLE,
  SITE_DESCRIPTION,
  SITE_TITLE,
} from "../config";
import { orderTags } from "../tags";

// The homepage as Markdown, for agents that send `Accept: text/markdown`
// (served at `/` by www/worker/index.ts). Sections and order match
// index.astro. No email address: Cloudflare only obfuscates it in HTML.
const link = ({ data }: { data: { title: string; href: string } }) =>
  `[${data.title}](${data.href})`;

const list = (items: { data: { title: string; href: string } }[]) =>
  items.map((item) => `- ${link(item)}`).join("\n");

export const GET: APIRoute = async ({ site }) => {
  const social = (await getCollection("social")).sort(
    (a, b) => a.data.sortOrder - b.data.sortOrder,
  );
  const clients = (await getCollection("clients")).sort(
    (a, b) => b.data.sortOrder - a.data.sortOrder,
  );
  const openSource = await getCollection("open-source");
  const skills = orderTags(await getCollection("tags")).flat();

  const markdown = `---
title: ${JSON.stringify(META_SITE_TITLE)}
description: ${JSON.stringify(META_SITE_DESCRIPTION)}
---

# ${SITE_TITLE}

${SITE_DESCRIPTION}

By [Andy Kenward](https://www.linkedin.com/in/andykenward/), London, England.

[CV](${new URL(CV_PATH, site)}) ([PDF](${new URL(CV_PDF_PATH, site)}))

${social.map(link).join(" · ")}

## Experience

${list(clients)}

## Open source

${list(openSource)}

## Skills

${skills.map(link).join(" · ")}

---

Unlike Ltd is a company registered in England and Wales (No. 14026435).
`;

  return new Response(markdown, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
