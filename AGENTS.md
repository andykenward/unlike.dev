# AGENTS.md

This file provides guidance to coding agents (Claude Code, Copilot, etc.) when working with code in this repository.

Unlike Ltd's portfolio site ([unlike.dev](https://unlike.dev)), a homepage plus a CV page (`/cv/`, also a PDF): Astro 7 + Tailwind CSS 4, deployed to Cloudflare Workers (static assets plus a small Worker that runs only for `/`; config in `www/wrangler.jsonc`). A pnpm workspace with the site in `www/`; the root holds tooling (ESLint, Prettier, Playwright, local HTTPS server).

## Commands

Run from the repo root unless noted.

```bash
pnpm --filter www build   # astro check + astro build → www/dist, then prints the CV PDF (needs Playwright's Chromium)
cd www && pnpm run dev    # HTTPS dev server on https://localhost:4321; detaches and exits 0, stop with `pnpm exec astro dev stop`
pnpm run serve:worker     # Cloudflare Workers emulator (wrangler dev) for www/dist on :4321 (applies _headers); used by Playwright and Lighthouse
pnpm run lint             # ESLint (whole repo, cached)
pnpm run typecheck        # tsc on tests/, scripts/ and the root configs (www uses astro check)
pnpm run prettier         # format everything
pnpm test                 # runs www unit tests and builds www (pretest), serves it, runs Playwright
pnpm --filter www test    # Node's built-in test runner on www/src/**/*.test.ts (no vitest)
pnpm run test:site        # Playwright against production
pnpm run test:ui:container # Playwright UI from the devcontainer (xvfb) on http://localhost:8080
pnpm run lighthouse       # builds www, serves it, runs Lighthouse CI (3 runs)
pnpm run lighthouse:site  # Lighthouse CI against production
pnpm run lighthouse:serve # serve lighthouse-report/ on http://localhost:8080 (wrangler drops .html: open /<name>.report)

# Single test (build www first; the webServer only serves www/dist via serve:worker)
# Use `pnpm exec playwright test`, not `pnpm test -- <args>`: the latter ignored the file filter and --repeat-each and ran the whole suite
pnpm exec playwright test -g "has title" --project=chromium
```

On the dev server the analytics beacon logs a CORS error for `cloudflareinsights.com/cdn-cgi/rum` (the token is bound to `unlike.dev`); that is expected off-production, not a site bug.

Local Node and pnpm are installed by mise (shipped in the devcontainer image), but `mise.toml` holds no versions: its `idiomatic_version_file_enable_tools` makes mise read Node from `devEngines.runtime` and pnpm from `packageManager` in `package.json`. Bump versions there (and `engines` alongside), then run `mise lock`: `mise.lock` pins the exact Node and pnpm with checksums, and Dependabot doesn't update it. Keep `devEngines.runtime.onFail` at `error`: `download` makes pnpm fetch its own Node and record it in the lockfile. Without that setting mise falls back to the image's global Node, which is outside `engines.node`. `postCreateCommand` entries run in parallel, so anything needing pnpm runs after `devcontainer-post-create` (which runs `mise install`) in the same entry. The devcontainer image is pinned (tag + digest) in `.devcontainer/Dockerfile`, not `image` in `devcontainer.json`: Dependabot's `docker` ecosystem bumps it there, while its `devcontainers` ecosystem only updates features.

Local HTTPS needs mkcert certs `localhost+6.pem` / `localhost+6-key.pem` in the repo root; the Astro dev server and `playwright.config.ts` read them, and the devcontainer's `postCreateCommand` generates them (mkcert flags must precede the hostnames; it stops parsing flags at the first positional argument).

## Architecture

- **Content** lives in Astro content collections (`www/src/content.config.ts`): `clients`, `social`, `tags` (grouped into category folders), `open-source`. Each is a folder of frontmatter-only `.md` files; the schema is the source of truth for required fields (e.g. `tags` needs `sortOrder`, `title`, `href`). `asset` fields are paths into `www/src/assets/` validated with Astro's `image()`. Keep `sortOrder` unique within a collection: the glob loader reads files concurrently and `getCollection()` returns insertion order, so tied values render in an undefined order (fixed in Oct 2026 after an audit found two ties in `clients`).
- **Components** in `www/src/components/` each render one collection via `getCollection()`. Sorting isn't uniform: `Clients` sorts by `sortOrder` descending, `Header` (social) and `Technology` (tags, via `orderTags` in `www/src/tags.ts`) ascending, `OpenSource` not at all. `Technology` hides everything under `tags/legacy/` and fails the build for a tag folder missing from `GROUPS` in `www/src/tags.ts` (unit-tested in `tags.test.ts`). `www/src/pages/index.astro` composes them, and `www/src/pages/llms.txt.ts` lists `social` and `open-source` in the same order (change the sort in both); site constants are in `www/src/config.ts`.
- **CV**: `www/src/content/cv/cv.md` is the only copy of the CV's text, and the only collection entry with a Markdown body; `www/src/pages/cv.astro` adds the header and the print styles. After `astro build`, `scripts/cv-pdf.ts` (TypeScript run natively by Node, so erasable syntax only) prints the built page to `www/dist/andy-kenward-cv.pdf` with Playwright's Chromium, so `astro dev` has no PDF. The PDF must stay readable by AI agents: `tests/cv.spec.ts` extracts its text and checks every block of the page is there in order, and that it is tagged. Keep contact links as text, not icons.
- **Inline styles**: the CSP blocks inline `<style>` elements, so `build.inlineStylesheets` is `never` in `www/astro.config.js`. Without it Astro inlines small page stylesheets, which work on the dev server and break when deployed.
- **SVGs** go in `www/src/assets/icons/` or `www/src/assets/svgs/`; optimise with `pnpm --filter www run svgo:icons` / `svgo:svgs`. Logo tiles (`Clients`, `OpenSource`) share one style that CSS-inverts the image in dark mode and on hover, so logo SVGs must be black-only (no brand colours, which invert to the wrong hue), 200×200 `viewBox`, with `role="img"` and a `<title>`.
- **Styling** is Tailwind CSS 4 via `@tailwindcss/vite`, with no `tailwind.config`: theme tokens are `@theme` in `www/src/styles/global.css`.
- **Security headers** (CSP etc.) are in `www/public/_headers` (Workers static assets format, same syntax as Pages). Adding external resources means updating the CSP there.
- **Markdown for agents**: requests to `/` with `Accept: text/markdown` get `www/dist/index.md` (built by `www/src/pages/index.md.ts` from the same collections as `index.astro`; keep the two in step) instead of the HTML, via `www/worker/index.ts` (`run_worker_first: ["/"]`, so every other path is served without running it). The choice is `prefersMarkdown` in `www/src/negotiate.ts` (unit-tested); only an explicit `text/markdown` counts, so browsers' `*/*` keeps getting HTML. Both variants send `Vary: Accept`. Workers Logs (`observability` in `www/wrangler.jsonc`, with source maps uploaded) record every Worker run, so only `/`; look there (Workers → unlike-dev → Logs) when it errors. Cloudflare's own "Markdown for Agents" zone setting needs Pro or above (the zone is Free).
- **Zone WAF rule** "Block scanner probes" (custom rule on the `unlike.dev` zone, added Dec 2026, managed in the dashboard) returns 403 for any `POST`/`PUT`/`PATCH`/`DELETE`, and for paths containing `.php`, `/wp-` or `/.` or ending in `.yml`, `.yaml`, `.sql`, `.gz`, `.zip`, `.bak`, `.log`, `.json` or `.config`. `/cdn-cgi/` (Cloudflare's challenge POSTs) and `/.well-known/` are exempt from all of it: agent-readiness scanners probe `/.well-known/*.json` and should get a 404, not a 403. Before shipping a file or endpoint that matches (e.g. `manifest.json`, a form), edit the rule. CI won't catch it: `*.workers.dev` is outside the zone, so only `unlike.dev` blocks.
- **Email address**: `EMAIL` is public in plain text everywhere: the pages, the CV PDF, `llms.txt`, `index.md` and `/.well-known/security.txt`. Cloudflare's email obfuscation is on for the zone but does nothing here (seen Dec 2026, after the move from Pages to Workers): it skips HTML that comes from a Worker ([docs](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/)). Leaving the address visible was a deliberate choice.
- **security.txt** (`www/src/pages/.well-known/security.txt.ts`, RFC 9116): its `Expires` is set 180 days from the build, so it rolls forward with every deploy, and `tests/security-txt.spec.ts` fails once it is under 30 days away (as `test:site` would after about five months without a deploy).

## CI and screenshot baselines

`.github/workflows/deploy.yml` runs the pre-commit hooks (`prek run --all-files`), builds, deploys to Cloudflare Workers with `andykenward/github-actions-cloudflare-pages/workers` (`wrangler preview` to a per-branch Preview on PRs, `wrangler deploy` to production on `main`), then runs Playwright against the deployed URL in the `mcr.microsoft.com/playwright` container matching the installed `@playwright/test` version. `delete.yml` removes the Preview and its GitHub deployments when a PR closes. A PR closed after its branch is gone (Dependabot deletes superseded branches) starts no `pull_request` run, so `delete.yml` also runs on the `delete` (branch deleted) event, where the action reads the branch from the payload; a concurrency group per branch keeps a merge's two runs from racing. Before that trigger, 92 stale preview deployments had piled up (Dec 2026). `sweep.yml` is the backstop: every Monday it deletes the GitHub `preview` deployments older than a day whose branch has no open PR. It only touches GitHub's records, not Cloudflare. Production deployments are never pruned (the deploy job's `keep-latest: 2` delete step was removed in Dec 2026): Cloudflare keeps every production Worker deployment and version for rollback, and GitHub now keeps every record to match. For the same reason `delete.yml`'s manual trigger skips `main`: run there, the action deletes every GitHub deployment on `main`, production included. Run it by hand from a branch that still exists; for a deleted branch, re-run its failed Delete run, which replays the same `delete` event. Do that before Monday's `sweep.yml`: the sweep only deletes GitHub records, and once the record is gone nothing in the repo points to the Cloudflare Preview any more. The site moved from Pages to Workers in Dec 2026 and the Pages project is deleted. Every `*.workers.dev` URL (production `unlike-dev.unlike.workers.dev` and the Previews) sits behind Cloudflare Access; CI passes it with the `CLOUDFLARE_ACCESS_CLIENT_ID`/`_SECRET` service token. Keep `unlike.dev` out of that Access application: at cutover it covered the custom domain and redirected every visitor to the Access login while CI stayed green, because CI only tests `workers.dev` with the token. After any Access or domain change, check `curl -sI https://unlike.dev/` returns 200. Light jobs (`delete`, `sweep`, `links`, `commit-snapshots`) run on `ubuntu-slim` (1 vCPU, no container jobs); `deploy` (build) and `playwright` (container job) need `ubuntu-latest`. The workflow only triggers for PRs whose base is `main`, so a stacked PR must also target `main` (its diff then includes the parent branch's commits) or it gets no preview and no Playwright run. The repo ruleset "required checks" (added Dec 2026, no bypass actors) blocks merging into `main` until the `deploy` and `playwright` jobs pass, and auto-merge (`gh pr merge --auto --squash`) relies on it. If you rename either job, update the ruleset in the same change, or every PR waits forever on a check that never reports. PRs are squash-merged, so once the parent merges the stacked PR conflicts with `main`; merge `main` back in (or rebase onto it, dropping the parent's commits) before continuing.

Lighthouse (`lighthouserc.cjs`) is local-only, using Playwright's Chromium (no separate Chrome install); it fails below the category scores asserted there and writes HTML reports to `lighthouse-report/`. It was deliberately left out of CI (Oct 2026): every `*.workers.dev` deployment sits behind Cloudflare Access, and Lighthouse both copies the Access headers into its reports and sends them to third-party origins. Gotchas when reading results:

- On `unlike.dev` itself Cloudflare injects scripts that are not in this repo (`/cdn-cgi/challenge-platform/...` bot detection). They lower Lighthouse best practices to about 82, so `pnpm run lighthouse:site` fails the 90 threshold; changing that is a Cloudflare dashboard setting, not a code fix.
- Page Shield (client-side security, on for the zone since Oct 2024) adds a strict report-only CSP to a sample of page loads to list the scripts the page runs. On those loads the beacon, `/cdn-cgi/rum` and the challenge-platform scripts are reported as CSP violations (`isReportOnly: true`, nothing blocked), and Lighthouse's `inspector-issues` audit takes best practices from about 81 to 77. It is intermittent (1 in 3 Lighthouse runs, Dec 2026) and is not a bug in `_headers`: the CSP there showed no violations in any browser. Kept on deliberately for its script monitoring.
- Local runs use the Workers emulator (`serve:worker`), which gzips and applies `_headers` but serves HTTP/1.1, where production is HTTP/2 or 3. Treat protocol-related findings in local reports as an artefact.
- `tests/fixtures.ts` aborts the Cloudflare Web Analytics script in every Playwright run, so tests never count as page views (they did, until Oct 2026). The browser logs that abort as a console error; that is the test setup, not a site bug.

Screenshot comparisons only run on CI (`ignoreSnapshots: !process.env.CI`), because font rendering differs locally. Never regenerate baselines locally. To update them, push the branch and run:

```bash
gh workflow run deploy.yml --ref <branch> -f update-snapshots=true
```

The `commit-snapshots` job commits the new `tests/screenshots/*.png` to the branch as a signed commit, so pull afterwards.

## Conventions

- Conventional Commits: `feat:`, `fix:`, `chore(deps):`, `test:`, `ci:`.
- [prek](https://prek.j178.dev) Git hooks are defined in `prek.toml`. Pre-commit: guards (no commits on `main`, merge markers, large files, private keys), svgo on staged SVGs, Prettier (sorts imports), ESLint, `tsc` on the root, actionlint and zizmor (`.github/zizmor.yml`). Commit-msg: commitlint. Pre-push: `astro check`. If a hook rewrites a file the commit aborts, so re-stage and commit again.
- `prek` is a dev dependency (`@j178/prek`); `pnpm i` installs the Git shims via `prepare` (skipped on CI). Remote hooks are pinned to commit SHAs with a `# frozen: vX.Y.Z` comment (`prek auto-update --freeze`).
- Dependencies (`pnpm-workspace.yaml`):
  - `minimumReleaseAge: 1440`, so packages published in the last 24h won't install. Only `esbuild` and `workerd` may run build scripts (`allowBuilds`, pnpm 11+).
  - `pmOnFail: ignore` keeps `pnpm-lock.yaml` a single YAML document: pnpm 12 otherwise prepends a `packageManagerDependencies` document, which GitHub's dependency graph parses as the whole lockfile, emptying the graph and auto-closing every security alert ([dependabot-core#15904](https://github.com/dependabot/dependabot-core/issues/15904), hit here Oct 2026). Drop the setting once that issue is fixed. It also stops pnpm switching to the `packageManager` pin, which the devcontainer, `pnpm/action-setup` and `engines.pnpm` already enforce.
  - `overrides` pin patched transitive dependencies; keep them when regenerating the file or upgrading pnpm, and confirm with `pnpm audit` (clean as of Dec 2026). Two overrides cross a major version, both under `svgo`'s `css-select@6`: `css-what` 7→8 and `domutils` 3→4 (works because svgo passes `css-select` its own adapter; drop both when svgo moves to `css-select` 7). After changing either, run the svgo scripts.
- TypeScript is held at 6.x (tried 7.0.2 in Oct 2026): `astro check` refuses TS 7 and `@typescript-eslint/parser` requires `<6.1.0`, so the build and lint both fail. Recheck [typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) and `@astrojs/check`'s peer range before bumping.
- ESLint a11y rules (`astro/jsx-a11y/*`) need `eslint-plugin-jsx-a11y-x`, the ESLint 10-compatible fork of `eslint-plugin-jsx-a11y`. `eslint-plugin-astro` loads it implicitly, so it is never imported in `eslint.config.js`; don't remove it as unused.
- `tests/**/*.spec.ts` are parsed with `@typescript-eslint/parser` (set in `eslint.config.js`), and type-checked with `scripts/` and the root configs by the root `tsconfig.json` (`pnpm run typecheck`, a pre-commit hook that CI also runs). `www/` has its own config, checked by `astro check`. The root config sets `erasableSyntaxOnly`, because Node runs `scripts/*.ts` by stripping types. `lighthouserc.cjs` is left out: `verbatimModuleSyntax` rejects CommonJS. `playwright/no-skipped-test` allows conditional skips (`test.skip(condition, reason)`).
- GitHub Actions are pinned to commit SHAs with a `#vX.Y.Z` comment; keep that format when bumping.
- `.mcp.json` registers the `astro-docs` MCP server. Its only tool, `search_astro_docs`, returns ranked doc chunks with source URLs; use it for Astro API questions (collections, loaders, `astro:assets`, upgrade guides) instead of recalling from memory, and fetch the `source_url` when a chunk lacks context. It does not know the installed Astro version.

## Rules

Path-scoped conventions live in `.claude/rules/*.md`.

| Rule                                      | Paths                                          | Covers                                                                                                         |
| ----------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [headers](.claude/rules/headers.md)       | `www/public/_headers`, `tests/headers.spec.ts` | CSP nonce and Cloudflare-injected scripts, zone-level header settings, testing with the local Workers emulator |
| [playwright](.claude/rules/playwright.md) | `tests/**/*.spec.ts`, `playwright.config.ts`   | Screenshot baselines and names, lazy images, dark mode, locator and listener gotchas                           |
