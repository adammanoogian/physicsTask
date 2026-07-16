# Phase 10 (Projectile / Falling) — Manual UAT Checklist

**Status:** DEFERRED-TO-HUMAN (checkpoint deferred from 10-02-PLAN.md's implicit
human-verify step, per the project's standing no-browser-automation-by-default
policy — mirrors 09-UAT-CHECKLIST.md's precedent).

Every automatable task in 10-01-PLAN.md (physics substrate: `projectile-physics.js`
sibling stepper + `projectile.js` paired-rollout generator) and 10-02-PLAN.md
(live wiring: registry `stepFrame` dispatch generalization + `experiment.js`
timeline branch + XDV-01) is complete, committed, and verified via the
automated test suite (354/354 green, `tests/scenario-regression.test.mjs` and
`tests/scenario-wiring.test.mjs` both green, `jspsych/src/engine/*.js` and
`jspsych/src/utils/scenario-arena.js` both zero diff). What remains is a
**manual, visual/interactive** confirmation that a Projectile trial actually
plays correctly in a real browser — something the automated suite cannot see
(canvas rendering, click hit-testing feel, occlusion timing, animation
smoothness, ball-caught-at-ground-plane feel).

Choose ONE:
- **(a) Manual check by you** — follow the steps below in your own browser.
- **(b) Automated browser check** — tell me explicitly to go ahead and I will
  drive it via the browser automation tool (not run by default).

---

## (a) Manual verification steps

### 1. Serve the experiment locally

From the repo root:

```bash
cd jspsych
npm run dev
```

(or whatever your local static-serving command is — any static server pointed
at `jspsych/` that serves `index.html` will work, e.g. `npx serve .` from
`jspsych/`.) Open the printed local URL in your browser.

### 2. Enable the Projectile scenario with visible manipulations

Edit `jspsych/src/config.js` before starting the server (or before your
server picks up the change) and set:

```js
SCENARIO: 'projectile',
```

(Currently defaults to `'michotte'`.) To actually SEE the manipulations
during manual verification (rather than the shipped inert neutral defaults),
also widen `CONFIG.SCENARIOS.projectile`'s level arrays, e.g.:

```js
CONFIG.SCENARIOS.projectile.gravity_mult_levels = [0.5, 1, 2];   // wrong-strength gravity
CONFIG.SCENARIOS.projectile.drag_mult_levels    = [1, 2, 4];      // exaggerated drag
CONFIG.SCENARIOS.projectile.drift_accel_levels  = [-0.004, 0, 0.004]; // phantom horizontal force during occlusion
```

Optionally also set:

```js
CONFIG.XDV.enabled = true,
```

at the bottom of `config.js` (where `CONFIG.XDV = { enabled: false, ... }` is
defined) to exercise the plausibility-rating step too.

Note: `CONFIG.ARENA_MODE` currently defaults to `'disc'` in this branch's
working tree — for a rect/Projectile run, also set `ARENA_MODE: 'rect'` (the
Projectile block itself is reached via the `CONFIG.SCENARIO === 'projectile'`
branch regardless of `ARENA_MODE`'s disc/rect split, but `ARENA_MODE` gates
the disc-arena code path first in `buildTimeline`, so it must NOT be
`'disc'` for the Projectile branch to run).

### 3. What to look for (with `CONFIG.XDV.enabled = false`, the default)

1. The trial screen loads with a single red ball on a black background,
   positioned near the top of the arena (horizontal launch setup — no
   catch-zone rectangle, no second ball).
2. Click the ball to launch it (matches rect Michotte's click-to-launch
   convention). The ball launches horizontally and falls under gravity —
   with `drag_mult`/`gravity_mult` widened per step 2, some trials should
   visibly fall faster/slower or curve more/less than others.
3. After a short time (`occlusion_onset_frames`, default 15) the ball is
   occluded (hidden) but keeps falling invisibly.
4. If `drift_accel_levels` includes non-zero values, on those trials the
   ball's HORIZONTAL trajectory silently drifts starting exactly at the
   moment it's occluded — this happens off-screen (you cannot see it live;
   it only shows up in where the ball is later CAUGHT relative to a
   neutral/no-drift trial).
5. The ball is CAUGHT at the ground plane (arena bottom) — physics keeps
   stepping invisibly through `end_frame`, then the screen is blank and
   awaiting a click — click **anywhere** in the arena (not just a bottom
   strip) to register your free-2D landing-x prediction.
6. Feedback appears: a ghost-ball outline at the bias-interpolated landing
   endpoint, a dashed error line from your click to the ghost, points
   earned, and a distance readout.
7. Press any key to continue — the timeline advances to the next
   Projectile trial (24 trials total by default,
   `CONFIG.SCENARIOS.projectile.num_trials`).

### 4. What to look for (with `CONFIG.XDV.enabled = true`)

8. After the feedback screen (step 6 above), a slider screen appears
   asking: *"Did the object's fall look physically plausible and
   natural?"* — NOT the causality-wording question ("Do you believe
   that the ... ball caused the movement of the ... ball?") and NOT the
   Bouncing plausibility wording ("Did the ball's bounce look physically
   plausible and natural?").
9. Confirm this rating slider does NOT appear when `CONFIG.XDV.enabled`
   is left at its default `false`.

### 5. Regression check — existing scenarios still work

10. Revert `CONFIG.SCENARIO` back to `'michotte'` (and `ARENA_MODE` back
    to whatever it was) and confirm a rect Michotte trial still behaves
    exactly as before (two balls, catch-zone strip, causality-wording
    confidence slider, no plausibility rating).
11. Set `CONFIG.SCENARIO: 'bounce'` and confirm a Bouncing trial still
    behaves exactly as documented in `09-UAT-CHECKLIST.md` (side/vertical
    wall bounces, free-2D click, no ground-plane catch) — proves the
    registry `stepFrame` generalization (10-02 Task 1) did not regress
    Bouncing's live behavior.
12. If you use disc mode day-to-day, confirm `ARENA_MODE: 'disc'` still
    behaves exactly as before too (Projectile is a config-gated sibling
    branch, not a replacement).

---

## Reporting back

Type **"approved"** if all steps above look correct, or describe any
issues you observe (wrong click zone, missing feedback, rating shown when
disabled, rect/disc/bounce regression, occlusion/timing feel, ball not
caught at ground plane, etc.) and they will be triaged as follow-up work.

---

## Reference: what's already automatically verified

- `node --test` (bare, repo root): **354/354 green** (336 baseline from
  10-01 + 18 new from 10-02).
- `node --test tests/scenario-regression.test.mjs`: **12/12 green** — proves
  the existing rect Michotte and disc-launch timelines are byte-identical to
  their pre-Phase-10 behavior.
- `node --test tests/scenario-wiring.test.mjs`: **9/9 green**.
- `node --test tests/bounce-physics.test.mjs tests/bounce-scenario.test.mjs
  tests/bounce-feedback.test.mjs tests/bounce-timeline.test.mjs`: all green —
  proves the registry `stepFrame` generalization (10-02 Task 1) left
  Bouncing's live behavior byte-identical.
- `node --test tests/projectile-timeline.test.mjs`: **18/18 green** — locks
  the registry `stepFrame` catalogue, the live-loop 1-indexing/generator
  frame-numbering alignment (PROJ-05), the XDV-01 gating decision, and the
  Projectile block's config-read contract.
- `grep -rn "'projectile'" jspsych/src/experiment.js`: returns nothing (only
  `SCENARIO_IDS.PROJECTILE` used).
- `git diff --stat jspsych/src/utils/scenario-arena.js`: **empty** — the
  arena delegate (`buildBounceEntities`/`renderBounceFrame`/`isClickInArena`)
  is reused UNCHANGED for Projectile.
- `jspsych/src/engine/*.js`: confirmed zero diff across the entire Phase 10
  execution (10-01 and 10-02).

What automated tests CANNOT verify (the reason this checkpoint exists):
canvas rendering correctness, click hit-testing "feel", animation
smoothness, subjective occlusion/timing pacing, and the ground-plane-catch
"feel" — hence the manual verification steps above.
