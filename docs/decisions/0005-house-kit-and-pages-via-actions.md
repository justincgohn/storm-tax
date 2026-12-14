# 0005. House kit copied per repo, Pages through GitHub Actions

Date: 2026-12-13

## Context

This is the last of five builds rebuilt in one family look. The Peak Business Calculator carries the kit. The old site here was published from the `docs/` folder and used Chart.js. In the new layout `docs/` holds documentation, not the site.

## Decision

Copy the house kit from the Peak Business Calculator into this repo. Do not share it by link or package. The kit is `css/base.css`, `css/print.css`, `vendor/` (fonts, D3, topojson-client, licenses), `js/format.js`, the cite, search and state helpers, the map module, `favicon.svg`, and the county shapes and aliases. Charts are D3. Chart.js is dropped.

A GitHub Actions workflow publishes the `site/` folder on every push to `main`. It is a copy of the Peak workflow, with each action pinned to a full commit SHA, and it stays unchanged. The browser tests in `site/tests/` are left out of the published artifact. The switch changes one repo setting: the Pages build type becomes `workflow`.

The work happens on branch `redesign`. Nothing is pushed until the new site is checked. The Pages switch, the merge and the removal of the old `docs/` site happen together, then the root address is checked live.

## Consequences

- A change to one build cannot break another.
- A fix to the kit must be copied to each repo by hand.
- The site folder and the docs folder are separate.
- Deploys depend on the Actions service.
- The old site stays live until the switch.
