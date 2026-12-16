import { expect, test } from "./fixtures";

const DAY = 24 * 60 * 60 * 1000;

test("serves security.txt with a contact that has not expired", async ({
  request,
}) => {
  const response = await request.get("/.well-known/security.txt");

  await expect(response).toBeOK();
  expect(response.headers()["content-type"]).toBe("text/plain; charset=utf-8");

  const fields = Object.fromEntries(
    (await response.text())
      .trim()
      .split("\n")
      .map((line) => line.split(/: (.*)/, 2)),
  );
  expect(fields).toMatchObject({
    Contact: "mailto:hi@unlike.dev",
    "Preferred-Languages": "en",
    Canonical: "https://unlike.dev/.well-known/security.txt",
  });

  // RFC 9116: Expires is required and should be less than a year away.
  const expires = Date.parse(fields.Expires);
  expect(expires - Date.now()).toBeGreaterThan(30 * DAY);
  expect(expires - Date.now()).toBeLessThan(365 * DAY);
});
