# Contributing to Twill

Maintenance status: Maintained.

This repository hosts the Twill documentation site (`site/`), style contract (`DOCUMENTATION-STYLE.md`), and release changelog (`CHANGELOG.md`). Luau module sources are assembled and tested in Studio before each release.

## Setup and verification

Install site dependencies and verify every page before opening a pull request:

```sh
cd site
npm ci
npm run check:docs
```

Verify the full production build and internal link graph using the GitHub Pages base path:

```sh
# Linux / macOS
BASE_PATH=/rblx-twill npm run build

# Windows PowerShell
$env:BASE_PATH='/rblx-twill'; npm run build
```

Preview the built site locally with `npm run preview`.

## Pull requests and commits

1. Follow [DOCUMENTATION-STYLE.md](DOCUMENTATION-STYLE.md) for every edit under `site/src/content/docs/`.
2. Write commit messages using [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) (`docs:`, `fix:`, `feat:`) with imperative subjects of 50 characters or fewer.
3. Add user-facing change summaries under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) when module behaviour changes.
4. Open an issue before large structural changes; send targeted fixes directly as pull requests.

## Definition of done

- `npm run check:docs` exits with zero errors.
- `BASE_PATH=/rblx-twill npm run build` exits with zero broken links.
- Every signature, option, default, and limit matches the source module.
- Line endings match repository configuration without trailing whitespace.
