// Runs only for `/` (`run_worker_first` in wrangler.jsonc); every other path
// is served straight from the static assets. Agents that ask for Markdown
// (`Accept: text/markdown`) get the build's /index.md, everyone else the HTML.
import { prefersMarkdown } from "../src/negotiate";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const withHeaders = (response: Response, headers: Record<string, string>) => {
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(headers)) {
    copy.headers.set(name, value);
  }
  // Both variants share one URL, so caches must key them on Accept.
  copy.headers.append("Vary", "Accept");
  return copy;
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!prefersMarkdown(request.headers.get("Accept"))) {
      return withHeaders(await env.ASSETS.fetch(request), {});
    }

    const response = await env.ASSETS.fetch(
      new Request(new URL("/index.md", request.url), request),
    );
    if (!response.ok) return withHeaders(response, {});

    const markdown = await response.text();
    return withHeaders(new Response(markdown, response), {
      "Content-Type": "text/markdown; charset=utf-8",
      // Rough estimate (about 4 characters a token), as Cloudflare's own
      // Markdown for Agents reports.
      "X-Markdown-Tokens": String(Math.ceil(markdown.length / 4)),
    });
  },
};
