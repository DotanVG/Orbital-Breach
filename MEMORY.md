# Memory: Orbital Breach

What the owner decided about this project, so nobody asks twice or undoes it. When to read and write here: "Project memory" in `AGENTS.md`.

## Play and screen

- **The winner dances in every winning pose, not only standing.** (said 2026-12-21, PR 312)
- **Help is a small round `?`.** The wide instructions button covered the timer on phones. (said 2026-12-21, PR 312)
- **No hint, marker or card may cover a touch control.** (inferred 2026-12-22, PR 315)
- **Teach with short visual cues, not a wall of text.** Details open on demand. (inferred 2026-10-28, PR 201)
- **No motion sensors on phones.** Only the welcome art used them, and iOS showed a permission popup for it. (inferred 2026-11-02, PR 216)
- **The way out of the breach room is the open door.** Walls never let a player through. (inferred 2026-12-16, PR 302)

## Running it

- **The owner play-tests on staging before anything goes to main.** (said 2026-10-28, PR 201)
- **Only `main` and `staging` deploy on Vercel.** Previews per branch filled the storage quota. (said 2026-10-28, PRs 202 and 203)
- **The portfolio site and itch.io may embed the game.** Keep them in `frame-ancestors`, with no `X-Frame-Options`. (said 2026-12-08, PR 290)
- **Analytics load only after consent.** (said 2026-12-03, PR 284)
