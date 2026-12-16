import assert from "node:assert/strict";
import { test } from "node:test";
import { prefersMarkdown } from "./negotiate.ts";

test("serves HTML to browsers", () => {
  for (const accept of [
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "*/*",
    "",
    null,
  ]) {
    assert.equal(prefersMarkdown(accept), false, String(accept));
  }
});

test("serves Markdown when it is asked for", () => {
  for (const accept of [
    "text/markdown",
    "text/markdown, text/html;q=0.9",
    "text/html, text/markdown",
    "TEXT/Markdown; charset=utf-8",
    "text/markdown;q=0.5, */*;q=0.1",
  ]) {
    assert.equal(prefersMarkdown(accept), true, accept);
  }
});

test("serves HTML when it is preferred or Markdown is refused", () => {
  for (const accept of [
    "text/html, text/markdown;q=0.9",
    "text/markdown;q=0",
    "text/markdown;q=oops",
  ]) {
    assert.equal(prefersMarkdown(accept), false, accept);
  }
});
