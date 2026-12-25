import { expect, test } from "./fixtures";

const MARKDOWN = { Accept: "text/markdown" };

test("serves the homepage as Markdown to agents that ask for it", async ({
  request,
}) => {
  const response = await request.get("/", { headers: MARKDOWN });

  await expect(response).toBeOK();
  const headers = response.headers();
  expect.soft(headers["content-type"]).toBe("text/markdown; charset=utf-8");
  expect.soft(headers["vary"]).toMatch(/\baccept\b/i);
  expect.soft(Number(headers["x-markdown-tokens"])).toBeGreaterThan(0);

  const markdown = await response.text();
  expect.soft(markdown).toContain("\n# Unlike\n");
  for (const section of ["Experience", "Open source", "Skills"]) {
    expect.soft(markdown).toContain(`\n## ${section}\n`);
  }
  expect.soft(markdown).toContain("[CV](https://unlike.dev/cv/)");
  // Cloudflare's email obfuscation only covers HTML.
  expect.soft(markdown).not.toContain("@unlike.dev");
});

test("keeps serving HTML to browsers", async ({ request }) => {
  const response = await request.get("/", {
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });

  await expect(response).toBeOK();
  expect.soft(response.headers()["content-type"]).toMatch(/^text\/html\b/);
  expect.soft(response.headers()["vary"]).toMatch(/\baccept\b/i);
});

test("links agents from the homepage to llms.txt and the Markdown", async ({
  request,
}) => {
  const response = await request.get("/");

  await expect(response).toBeOK();
  const link = response.headers()["link"] ?? "";
  expect.soft(link).toContain('</llms.txt>; rel="describedby"');
  expect
    .soft(link)
    .toContain('</index.md>; rel="alternate"; type="text/markdown"');
});

test("points the Markdown file at the homepage as canonical", async ({
  request,
}) => {
  const response = await request.get("/index.md");

  await expect(response).toBeOK();
  // wrangler dev rewrites the host to its own, so match any origin.
  expect(response.headers()["link"]).toMatch(
    /^<https:\/\/[^/]+\/>; rel="canonical"$/,
  );
});
