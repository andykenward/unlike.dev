// Prints the built CV page to a PDF. Runs at the end of www's build, so the
// PDF always matches the page it is deployed with.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const DIST = new URL("../www/dist/", import.meta.url);
const OUTPUT = fileURLToPath(new URL("andy-kenward-cv.pdf", DIST));
// The links in the PDF resolve against this origin. Nothing is fetched from it.
const ORIGIN = "https://unlike.dev";

const missing: string[] = [];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ colorScheme: "light" });

  // Serve www/dist straight from disk, and block everything else (analytics).
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();

    const path = url.pathname.replace(/\/$/, "/index.html").slice(1);
    const file = new URL(path, DIST);
    if (!existsSync(file)) {
      missing.push(url.pathname);
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ path: fileURLToPath(file) });
  });

  await page.goto(`${ORIGIN}/cv/`);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(async () => {
    // Becomes the PDF's title, without the site name.
    document.title = "Andy Kenward - CV";
    await document.fonts.ready;
  });

  if (missing.length > 0) {
    throw new Error(`CV PDF: not found in www/dist: ${missing.join(", ")}`);
  }

  // Tagged, so screen readers and AI agents get the headings, lists and links.
  await page.pdf({
    path: OUTPUT,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
  console.log(`CV PDF: ${OUTPUT}`);
} finally {
  await browser.close();
}
