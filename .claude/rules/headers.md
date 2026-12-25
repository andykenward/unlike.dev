---
paths:
  - "www/public/_headers"
  - "tests/headers.spec.ts"
---

# Response headers (`www/public/_headers`)

- The Astro dev server ignores `_headers`. Playwright and Lighthouse both start `pnpm run serve:worker` (`wrangler dev` with `www/wrangler.jsonc`) locally, which applies it, so `pnpm test` runs `tests/headers.spec.ts` against the real rules and local Lighthouse audits the real headers. Update that spec when changing `_headers`.
- `serve:worker` must stay HTTPS (`--local-protocol https`): over plain HTTP, WebKit applies `upgrade-insecure-requests` to localhost and `page.goto` times out. It uses wrangler's self-signed certificate, not the mkcert ones; Playwright has `ignoreHTTPSErrors`.
- Outside CI, Playwright reuses whatever is already listening on `:4321`. If the Astro dev server is running there, the header tests fail because it sends no headers.
- The emulator logs `[ERROR] ... Broken pipe` when Playwright stops it. That is shutdown noise, not a test failure.
- The emulator only reproduces Workers static assets (it also hides `_headers` itself and serves `404.html` with the `/*` headers for unknown paths). Zone-level behaviour on `unlike.dev` still needs `pnpm run test:site` or `curl`.
- The `unlike.dev` zone's "Add security headers" managed transform (Rules → Settings → Managed Transforms) must stay off. Until Dec 2026 it was on and replaced the file's `X-Frame-Options` and `Referrer-Policy` with `SAMEORIGIN` and `same-origin`, and added `X-XSS-Protection` and `Expect-CT`, so the spec skipped those headers on production. With it off, production serves the file's values and the spec asserts them everywhere. HSTS comes from the zone's SSL/TLS settings, not from the transform or this file. Check with `curl -sI https://unlike.dev/` before assuming a file change took effect.
- The CSP nonce is static, so it adds no protection of its own, but keep it: Cloudflare's bot-detection (`/cdn-cgi/challenge-platform/...`) reuses the nonce from the header for the inline script it injects. It must match the `nonce` in `www/src/layouts/Layout.astro`.
- Do not add `'strict-dynamic'` to `script-src`: when email obfuscation applies, Cloudflare injects `/cdn-cgi/scripts/.../email-decode.min.js` without a nonce and it would be blocked. It has not applied since the move to Workers (see **Email address** in `AGENTS.md`), but the zone setting is still on; turn that off and test on `unlike.dev` before trying it.
- The analytics script loads from `static.cloudflareinsights.com` and reports to `cloudflareinsights.com`; `script-src` and `connect-src` list those separately.
- Rules from every matching block are combined, so a header set in two of them is sent twice (on `*.pages.dev`, `/_astro/*` carried `X-Robots-Tag: none, none`). The emulator only matches the path rule, so such duplicates show up on CI but not locally.
- Workers Previews (`<branch>-unlike-dev.<subdomain>.workers.dev`) replace `X-Robots-Tag` with Cloudflare's own `noindex` on every response, `/_astro/*` included, so neither `_headers` value reaches them (seen on PR #433). The production `unlike-dev.unlike.workers.dev` URL does get the `_headers` host rule (`X-Robots-Tag: none`, seen Dec 2026). `headers.spec.ts` accepts `none` or `noindex`.
- A `! Header` line detaches a header inherited from `/*`; a header with the same name can be set again in the same block (as `/_astro/*` does with `Cache-Control`).
- Headers that a static endpoint such as `www/src/pages/llms.txt.ts` sets on its `Response` only apply on the dev server: the build writes a plain file, and Workers picks `Content-Type` from the extension. Set any other response header here (as `/llms.txt` does for `Access-Control-Allow-Origin`). Production also drops the charset (`text/plain`, no `; charset=utf-8`), while the emulator adds one, so a local pass proves nothing about it: `/.well-known/security.txt` gets its RFC 9116 charset from a `! Content-Type` plus `Content-Type` rule here.
- Prettier has no parser for `_headers`, so it is in `.prettierignore`; without that, naming it explicitly in `prettier --check` errors.
- `_headers` rules apply to the responses the Worker (`www/worker/index.ts`) gets from `env.ASSETS.fetch()`, so `/` keeps its CSP in both variants (seen in the emulator, Dec 2026). Headers the Worker sets itself (`Vary`, `X-Markdown-Tokens`, the Markdown `Content-Type`) are not in `_headers`. The emulator rewrites absolute URLs in headers to its own origin (`Link` on `/index.md` arrived as `https://localhost:4321/`), so specs match any origin there.
