# Orbital Breach: CI/CD

![CI/CD flow for Orbital Breach](ci-cd.svg)

> Snapshot: 2026-12-19. Inspected `staging` at `cfedff2da1c5`. This page describes the observed process; it does not define new checks or deploy rules.

## What runs and where

### Trigger

- Pull request, or push to staging / main.

### CI · app + server

- Ubuntu + Node 22: install, advisory audits, types, Vitest.
- Verify production installs and build client and server.
- Headless Chromium checks desktop and emulated iPhone landscape, normal + embed.

### CD · Vercel client

- Vite builds client/dist for staging and main only.

### Server & other channels

- Render hosts Colyseus; its deploy trigger is not verified.
- itch.io wrapper upload is manual; Kamario is an embed host.

## Operational notes

See `.github/workflows/ci.yml`, `client/`, `server/` and `itch/README.md`. The smoke uses Chromium/SwiftShader, serving the local Vite build. It checks menus and browser errors, not physical-device or live matchmaking. `main` requires a PR but its effective rules did not require status checks. The published itch wrapper loads the live Vercel game with `?embed=1`.

Local CI smoke verifies the client, not the live multiplayer backend.

## Source of truth

- [`.github/workflows/ci.yml`](https://github.com/DotanVG/Orbital-Breach/blob/staging/.github/workflows/ci.yml)
- [`package.json`](https://github.com/DotanVG/Orbital-Breach/blob/staging/package.json)
- [`vercel.json`](https://github.com/DotanVG/Orbital-Breach/blob/staging/vercel.json)
- [GitHub Actions history](https://github.com/DotanVG/Orbital-Breach/actions)

## Release promotion

Every release, including hotfixes, must first pass the normal checks and a smoke test on staging. Record the staged commit or artifact and tested scope. If staging includes unrelated work, prepare a release branch from current `main` with only the approved staged commits or patches and their dependencies. Test that exact release candidate on staging before promoting it; never merge all of staging just to release a subset. Obtain explicit approval for production, use the normal merge and deploy gates, then verify the active production version. Back-sync shipped changes missing from staging without removing deliberate staging-only work.

For multiplayer changes, verify both the Vercel client and the matching Render service. Check room health and the release impact on active matches before changing the production server.
