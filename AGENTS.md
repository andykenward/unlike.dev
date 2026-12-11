# AGENTS.md

This file provides guidance to coding agents (Claude Code, Copilot, etc.) when working with code in this repository.

Unlike Ltd's single-page portfolio site ([unlike.dev](https://unlike.dev)): Astro 7 + Tailwind CSS 4, deployed to Cloudflare Pages. A pnpm workspace with the site in `www/`; the root holds tooling (ESLint, Prettier, Playwright, local HTTPS server).

## Commands

Run from the repo root unless noted.

```bash
pnpm --filter www build   # astro check + astro build → www/dist
cd www && pnpm run dev    # HTTPS dev server on https://localhost:4321; detaches and exits 0, stop with `pnpm exec astro dev stop`
pnpm run serve:pages      # Cloudflare Pages emulator for www/dist on :4321 (applies _headers); used by Playwright and Lighthouse
pnpm run lint             # ESLint (whole repo, cached)
pnpm run prettier         # format everything
pnpm test                 # runs www unit tests and builds www (pretest), serves it, runs Playwright
pnpm --filter www test    # Node's built-in test runner on www/src/**/*.test.ts (no vitest)
pnpm run test:site        # Playwright against production
pnpm run lighthouse       # builds www, serves it, runs Lighthouse CI (3 runs)
pnpm run lighthouse:site  # Lighthouse CI against production
pnpm run lighthouse:serve # serve lighthouse-report/ on http://localhost:8080 (wrangler drops .html: open /<name>.report)

# Single test (build www first; the webServer only serves www/dist via serve:pages)
# Use `pnpm exec playwright test`, not `pnpm test -- <args>`: the latter ignored the file filter and --repeat-each and ran the whole suite
pnpm exec playwright test -g "has title" --project=chromium
```

On the dev server the analytics beacon logs a CORS error for `cloudflareinsights.com/cdn-cgi/rum` (the token is bound to `unlike.dev`); that is expected off-production, not a site bug.

Local Node and pnpm are installed by mise (shipped in the devcontainer image), but `mise.toml` holds no versions: its `idiomatic_version_file_enable_tools` makes mise read Node from `devEngines.runtime` and pnpm from `packageManager` in `package.json`. Bump versions there (and `engines` alongside), then run `mise lock`: `mise.lock` pins the exact Node and pnpm with checksums, and Dependabot doesn't update it. Keep `devEngines.runtime.onFail` at `error`: `download` makes pnpm fetch its own Node and record it in the lockfile. Without that setting mise falls back to the image's global Node, which is outside `engines.node`. `postCreateCommand` entries run in parallel, so anything needing pnpm runs after `devcontainer-post-create` (which runs `mise install`) in the same entry. The devcontainer image is pinned (tag + digest) in `.devcontainer/Dockerfile`, not `image` in `devcontainer.json`: Dependabot's `docker` ecosystem bumps it there, while its `devcontainers` ecosystem only updates features. Bumping by hand, pin the multi-arch OCI image index digest (`docker-content-digest` of the tag's manifest fetched with `Accept: application/vnd.oci.image.index.v1+json`), not a per-platform one; the image's tags have been re-pushed (1.3.0 moved after it was pinned), so trust the digest, not the tag.

Local HTTPS needs mkcert certs `localhost+6.pem` / `localhost+6-key.pem` in the repo root; the Astro dev server and `playwright.config.ts` read them, and the devcontainer's `postCreateCommand` generates them (mkcert flags must precede the hostnames; it stops parsing flags at the first positional argument).

## Architecture

- **Content** lives in Astro content collections (`www/src/content.config.ts`): `clients`, `social`, `tags` (grouped into category folders), `open-source`. Each is a folder of frontmatter-only `.md` files; the schema is the source of truth for required fields (e.g. `tags` needs `sortOrder`, `title`, `href`). `asset` fields are paths into `www/src/assets/` validated with Astro's `image()`. Keep `sortOrder` unique within a collection: the glob loader reads files concurrently and `getCollection()` returns insertion order, so tied values render in an undefined order (fixed in Oct 2026 after an audit found two ties in `clients`).
- **Components** in `www/src/components/` each render one collection via `getCollection()`. Sorting isn't uniform: `Clients` sorts by `sortOrder` descending, `Header` (social) and `Technology` (tags) ascending, `OpenSource` not at all. `Technology` hides everything under `tags/legacy/` and fails the build for a tag folder missing from `GROUPS` in `www/src/tags.ts` (unit-tested in `tags.test.ts`). `www/src/pages/index.astro` composes them, and `www/src/pages/llms.txt.ts` lists `social` and `open-source` in the same order (change the sort in both); site constants are in `www/src/config.ts`.
- **SVGs** go in `www/src/assets/icons/` or `www/src/assets/svgs/`; optimise with `pnpm --filter www run svgo:icons` / `svgo:svgs`. Logo tiles (`Clients`, `OpenSource`) share one style that CSS-inverts the image in dark mode and on hover, so logo SVGs must be black-only (no brand colours, which invert to the wrong hue), 200×200 `viewBox`, with `role="img"` and a `<title>`.
- **Styling** is Tailwind CSS 4 via `@tailwindcss/vite`, with no `tailwind.config`: theme tokens are `@theme` in `www/src/styles/global.css`.
- **Security headers** (CSP etc.) are in `www/public/_headers` (Cloudflare Pages format). Adding external resources means updating the CSP there.
- **Email address**: Cloudflare's email obfuscation hides `EMAIL` only in HTML, so keep it out of plain-text files such as `llms.txt` (`www/src/pages/llms.txt.ts`), where scrapers read it as-is.

## CI and screenshot baselines

`.github/workflows/deploy.yml` runs the pre-commit hooks (`prek run --all-files`), builds, deploys to Cloudflare Pages (preview on PRs, production on `main`), then runs Playwright against the deployed URL in the `mcr.microsoft.com/playwright` container matching the installed `@playwright/test` version. `delete.yml` removes preview deployments when a PR closes. Light jobs (`delete`, `links`, `commit-snapshots`) run on `ubuntu-slim` (1 vCPU, no container jobs); `deploy` (build) and `playwright` (container job) need `ubuntu-latest`. The workflow only triggers for PRs whose base is `main`, so a stacked PR must also target `main` (its diff then includes the parent branch's commits) or it gets no preview and no Playwright run. PRs are squash-merged, so once the parent merges the stacked PR conflicts with `main`; merge `main` back in (or rebase onto it, dropping the parent's commits) before continuing.

Lighthouse (`lighthouserc.cjs`) is local-only, using Playwright's Chromium (no separate Chrome install); it fails below the category scores asserted there and writes HTML reports to `lighthouse-report/`. It was deliberately left out of CI (Oct 2026): every `*.pages.dev` deployment sits behind Cloudflare Access, and Lighthouse both copies the Access headers into its reports and sends them to third-party origins. Gotchas when reading results:

- On `unlike.dev` itself Cloudflare injects scripts that are not in this repo (`/cdn-cgi/challenge-platform/...` bot detection, `email-decode.min.js`). They lower Lighthouse best practices to about 82, so `pnpm run lighthouse:site` fails the 90 threshold; changing that is a Cloudflare dashboard setting, not a code fix.
- Local runs use the Pages emulator (`serve:pages`), which gzips and applies `_headers` but serves HTTP/1.1, where production is HTTP/2 or 3. Treat protocol-related findings in local reports as an artefact.
- `tests/fixtures.ts` aborts the Cloudflare Web Analytics script in every Playwright run, so tests never count as page views (they did, until Oct 2026). The browser logs that abort as a console error; that is the test setup, not a site bug.

Screenshot comparisons only run on CI (`ignoreSnapshots: !process.env.CI`), because font rendering differs locally. Never regenerate baselines locally. To update them, push the branch and run:

```bash
gh workflow run deploy.yml --ref <branch> -f update-snapshots=true
```

The `commit-snapshots` job commits the new `tests/screenshots/*.png` to the branch as a signed commit, so pull afterwards.

## Conventions

- Conventional Commits: `feat:`, `fix:`, `chore(deps):`, `test:`, `ci:`.
- [prek](https://prek.j178.dev) Git hooks are defined in `prek.toml`. Pre-commit: guards (no commits on `main`, merge markers, large files, private keys), svgo on staged SVGs, Prettier (sorts imports), ESLint, actionlint and zizmor (`.github/zizmor.yml`). Commit-msg: commitlint. Pre-push: `astro check`. If a hook rewrites a file the commit aborts, so re-stage and commit again.
- `prek` is a dev dependency (`@j178/prek`); `pnpm i` installs the Git shims via `prepare` (skipped on CI). Remote hooks are pinned to commit SHAs with a `# frozen: vX.Y.Z` comment: `prek update` freezes and applies a 7-day tag cooldown by default (`[update]` in `prek.toml`); Dependabot doesn't update them. Don't add `prek update --check` to `deploy.yml`: it exits 1 whenever any hook has a newer release, so it would break deploys. `PREK_DOWNLOAD_CHECKSUM_POLICY=required` (devcontainer and CI) makes prek refuse hook toolchain downloads without a published checksum.
- Dependencies: `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440`, so packages published in the last 24h won't install. Only `esbuild` and `workerd` may run build scripts (`allowBuilds`, pnpm 11+). `pmOnFail: ignore` keeps `pnpm-lock.yaml` a single YAML document: pnpm 12 otherwise prepends a `packageManagerDependencies` document, which GitHub's dependency graph parses as the whole lockfile, emptying the graph and auto-closing every security alert ([dependabot-core#15904](https://github.com/dependabot/dependabot-core/issues/15904), hit here Oct 2026). Drop the setting once that issue is fixed. It also stops pnpm switching to the `packageManager` pin, which the devcontainer, `pnpm/action-setup` and `engines.pnpm` already enforce. The `overrides` there pin patched transitive dependencies; keep them when regenerating the file or upgrading pnpm, and confirm with `pnpm audit`. As of Oct 2026 it still reports `extract-zip` and `sprintf-js` under `@lhci/cli`: the advisories name patched versions that npm does not have, so an override fails the install; leave them until `@lhci/cli` updates.
- TypeScript is held at 6.x (tried 7.0.2 in Oct 2026): `astro check` refuses TS 7 and `@typescript-eslint/parser` requires `<6.1.0`, so the build and lint both fail. Recheck [typescript-eslint#10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) and `@astrojs/check`'s peer range before bumping.
- ESLint a11y rules (`astro/jsx-a11y/*`) need `eslint-plugin-jsx-a11y-x`, the ESLint 10-compatible fork of `eslint-plugin-jsx-a11y`. `eslint-plugin-astro` loads it implicitly, so it is never imported in `eslint.config.js`; don't remove it as unused.
- `tests/**/*.spec.ts` are parsed with `@typescript-eslint/parser` (set in `eslint.config.js`), but there is no root `tsconfig.json` and nothing type-checks them on CI: type errors in specs only show in the editor. `playwright/no-skipped-test` allows conditional skips (`test.skip(condition, reason)`).
- GitHub Actions are pinned to commit SHAs with a `#vX.Y.Z` comment; keep that format when bumping.
- `.mcp.json` registers the `astro-docs` MCP server. Its only tool, `search_astro_docs`, returns ranked doc chunks with source URLs; use it for Astro API questions (collections, loaders, `astro:assets`, upgrade guides) instead of recalling from memory, and fetch the `source_url` when a chunk lacks context. It does not know the installed Astro version.
- `.claude/settings.json` enables Claude Code's Bash sandbox (bubblewrap; the devcontainer's `securityOpt`/`runArgs` exist for it). `git commit *` and `git push *` are excluded because signing and pushing need the forwarded SSH agent, which the Linux sandbox can't reach. A command only matches when it starts with `git commit`/`git push`: `cd … && git commit` stays sandboxed and fails (prek can't write `~/.cache/prek`, then signing fails). Hooks run unsandboxed under those exclusions, so `filesystem.denyWrite` keeps sandboxed commands off what they load: `prek.toml`, both `package.json` files, the ESLint/Prettier/commitlint/Astro/svgo configs, `mise.toml`/`mise.lock`, `.devcontainer/` (`initializeCommand` runs on the host), `.claude/scripts` and `.claude/marketplace`, plus `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc` and `.pnpmfile.cjs` (CI installs from them unsandboxed, with deploy secrets). This narrows the gap, not closes it: `node_modules` (the prek binary and every hook tool) stays writable. Add any new hook config to the list, and change listed files with the Edit tool. `pnpm install`/`add` can't run in the sandbox anyway (it can't write the pnpm store's operation lock), so run them outside it.

## Rules

Path-scoped conventions live in `.claude/rules/*.md`.

| Rule                                      | Paths                                          | Covers                                                                                                        |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [headers](.claude/rules/headers.md)       | `www/public/_headers`, `tests/headers.spec.ts` | CSP nonce and Cloudflare-injected scripts, zone-level header overrides, testing with the local Pages emulator |
| [playwright](.claude/rules/playwright.md) | `tests/**/*.spec.ts`, `playwright.config.ts`   | Screenshot baselines and names, lazy images, dark mode, locator and listener gotchas                          |
