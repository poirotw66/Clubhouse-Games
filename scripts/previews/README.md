# Gallery media

The site ships a local WebP still and a silent VP9 WebM clip per game in
`assets/previews/`. File names match the case-sensitive `gameFolder` in
`data/games.json`. The gallery only requests clips on interaction. Detail
pages can load metadata and fall back to the still if playback fails.

## Refresh a recording

Install the workspace dependencies, Playwright Chromium and FFmpeg with
libvpx-vp9. Run `npm run build:pages` and start `npm run dev` in another
terminal. Each command below replaces the named game's still and clip.
Omitting the game folders refreshes the entire group.

```sh
node scripts/previews/flagship.mjs Cinder-Keep
node scripts/previews/wave2-racing.mjs
node scripts/previews/wave2-night.mjs
node scripts/previews/wave2-cup.mjs
node scripts/previews/wave2-smash.mjs
node scripts/previews/wave3-sports.mjs
node scripts/previews/wave3-table.mjs
node scripts/previews/wave3-puzzle.mjs
node scripts/previews/wave4-duel.mjs
node scripts/previews/wave4-career.mjs
node scripts/previews/wave4-action.mjs
node scripts/previews/lab.mjs Checkers
node scripts/previews/astra.mjs Astra-train
```

Set `PREVIEW_BASE` to the local site URL with a trailing slash when using
another port. The default is `http://127.0.0.1:3000/Clubhouse-Games/`.
Review the resulting motion and crop in `game.html?id=<gameFolder>`.
Recordings run in isolated browser contexts. Some flagship games use their
simulation clocks for a steady frame rate on software renderers.

## Edit the 30-second trailer

Run `node scripts/previews/trailer.mjs` after updating the featured captures.
The edit uses the local gameplay clips, embedded local fonts and an original
stereo score rendered by `score.mjs`. It requires FFmpeg with libvpx-vp9 and
libopus, ffprobe, and Playwright Chromium. Each of the twelve shots occupies
one bar of music. The last 1.2 seconds hold the title card. The script checks
the decoded frame count before replacing `assets/flagship/trailer.webm`.

The film and the gallery share the cue order in `lineup.mjs`. Regenerate
the site after a change. Check that seeking to another game updates its
launch link and that a failed load still offers a playable destination.
The player uses the hall sound preference on opening and allows a temporary
music override. The trailer is fetched only on request.

## Update the catalogue

Maintain gameplay copy and controls in `data/showcase.json`. Only add a
resume hint when `assets/resume.js` can recognize an active save. The game
itself owns restoration. Covers use `scripts/cover-art/<gameFolder>.webp`,
then matching panoramic art in `assets/spotlight/`, then the original JPEG
in `assets/covers/`. Run `npm run generate` and `npm run build:css` after edits.
Keep the source images and recordings in version control. The optimized
covers, font subsets and combined catalogue are generated during the build.

Run `npm run check:showcase` for content, media and save fixtures.
Rebuild with `npm run build:pages` before running
`npm run test:browser -- showcase lobby-mist-neon hub-fonts`.

## Verify the featured collection

The six `clip` entries in `data/showcase.json` supply the homepage reel.
The order follows the gallery. The player loads only the selected movie,
and continuous playback starts only when requested.

Use `PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ AUDIT_OUTPUT=/tmp/club-audit node scripts/audit-flagships.mjs`
to exercise the featured modes on a 375 × 812 emulated touch viewport.
Optional exact game folder arguments select a subset. The script writes
screenshots and timing samples to the output directory. It checks the
entry control, touch response and overflow. The frame intervals include
main thread and host contention and do not measure physical GPU throughput.

Use the same environment with `node scripts/audit-play.mjs` to measure the
race, sailing and badminton controls after starting a round. This check runs
inside the court iframe, verifies button centers and dimensions, holds down
a pointer and cancels the gesture. Set `AUDIT_WIDTH=320` for a narrow phone.
For comparisons, run each build separately on an idle machine and keep the
viewport, device scale and browser version constant.
