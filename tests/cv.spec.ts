import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test } from "./fixtures";

const PDF = "/andy-kenward-cv.pdf";

/* Extracted text breaks lines wherever the layout does. */
const squash = (text: string) => text.replace(/\s+/g, "");

test.beforeEach(async ({ page }) => {
  await page.goto("/cv/");
});

test("has its own title and description", async ({ page }) => {
  await expect(page).toHaveTitle(/^Andy Kenward - CV \|/);
  for (const selector of [
    'meta[name="description"]',
    'meta[property="og:description"]',
  ]) {
    await expect(page.locator(selector)).toHaveAttribute(
      "content",
      /^CV of Andy Kenward/,
    );
  }
});

test("shows the contact links and sections", async ({ page }) => {
  const main = page.getByRole("main");

  await expect(
    main.getByRole("heading", { name: "Andy Kenward", level: 1 }),
  ).toBeVisible();
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    "Summary",
    "Experience",
    "Open Source",
    "Awards",
    "Education",
  ]);
  await expect(
    main.getByRole("link", { name: "hi@unlike.dev" }),
  ).toHaveAttribute("href", "mailto:hi@unlike.dev");
  await expect(main.getByRole("link", { name: "LinkedIn" })).toBeVisible();
});

test("links to the PDF", async ({ page, request }) => {
  await expect(
    page.getByRole("link", { name: "Download PDF" }),
  ).toHaveAttribute("href", PDF);
  await expect(
    page.locator('link[rel="alternate"][type="application/pdf"]'),
  ).toHaveAttribute("href", PDF);

  const response = await request.get(PDF);
  await expect(response).toBeOK();
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["content-security-policy"]).toBeUndefined();
});

test("serves a PDF that machines can read", async ({ page, request }) => {
  const response = await request.get(PDF);
  const pdf = await getDocument({ data: new Uint8Array(await response.body()) })
    .promise;

  // Tagged, with a language and title, so structure survives extraction.
  const structure = JSON.stringify(
    await (await pdf.getPage(1)).getStructTree(),
  );
  for (const role of ["H1", "H2", "H3", "L", "Link"]) {
    expect.soft(structure).toContain(`"role":"${role}"`);
  }
  const { info } = await pdf.getMetadata();
  expect
    .soft(info)
    .toMatchObject({ Title: "Andy Kenward - CV", Language: "en-GB" });

  let text = "";
  for (let number = 1; number <= pdf.numPages; number++) {
    const content = await (await pdf.getPage(number)).getTextContent();
    text += content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join("");
  }
  text = squash(text);
  expect(text).toContain("hi@unlike.dev");

  // Every heading, paragraph and bullet on the page, in the same order.
  const blocks = await page
    .locator(".cv-body :is(h2, h3, p, li:not(:has(ul)))")
    .allTextContents();
  expect(blocks.length).toBeGreaterThan(20);
  let position = 0;
  for (const block of blocks) {
    const found = text.indexOf(squash(block), position);
    expect(found, block).toBeGreaterThanOrEqual(position);
    position = found + squash(block).length;
  }
});

test("applies its stylesheets under the content security policy", async ({
  page,
}) => {
  await expect(page.locator("style")).toHaveCount(0);
  await expect(page.locator(".cv-body ul").first()).toHaveCSS(
    "list-style-type",
    "disc",
  );
});

test.describe("on a small screen", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("fits the viewport without horizontal scrolling", async ({ page }) => {
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      )
      .toBe(0);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`CV snapshot in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });

    await expect(page).toHaveScreenshot(`cv-${colorScheme}.png`, {
      fullPage: true,
    });
  });
}
