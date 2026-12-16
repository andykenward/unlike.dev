import { expect, test } from "./fixtures";

test("declares content signals in robots.txt", async ({ request }) => {
  const response = await request.get("/robots.txt");

  await expect(response).toBeOK();
  const lines = (await response.text()).split("\n");
  // A Content-Signal line applies to the User-agent group it sits in.
  expect(lines.slice(0, 2)).toEqual([
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=no",
  ]);
});
