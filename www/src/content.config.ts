import { defineCollection, type SchemaContext } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const linkWithLogo = ({ image }: SchemaContext) =>
  z.object({
    sortOrder: z.number(),
    asset: image(),
    href: z.url(),
    title: z.string(),
  });

const clients = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/clients" }),
  schema: linkWithLogo,
});

const social = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/social" }),
  schema: (context: SchemaContext) =>
    linkWithLogo(context).extend({
      // Notes after the link in llms.txt.
      description: z.string().optional(),
    }),
});

const tags = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/tags" }),
  schema: z.object({
    sortOrder: z.number(),
    title: z.string(),
    href: z.url(),
  }),
});

const openSource = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/open-source" }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      asset: image(),
      href: z.url(),
      // Notes after the link in llms.txt.
      description: z.string().optional(),
    }),
});

// A single entry: the body is the CV itself, rendered by pages/cv.astro.
const cv = defineCollection({
  loader: glob({ pattern: "cv.md", base: "./src/content/cv" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
  }),
});

export const collections = {
  clients,
  cv,
  social,
  tags,
  "open-source": openSource,
};
