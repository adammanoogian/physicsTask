# Phase 9 (Bouncing) — Manual UAT Checklist

**Status:** DEFERRED-TO-HUMAN (checkpoint from 09-05-PLAN.md's `checkpoint:human-verify` task).

Per the project's standing no-browser-automation-by-default policy, this
checkpoint was NOT driven via automated browser tooling. Every automatable
task in 09-05-PLAN.md (Task 1: Bouncing scenario block assembly, Task 2:
XDV-01 config-gated rating + tests) is complete, committed, and verified via
the automated test suite (301/301 green, `tests/scenario-regression.test.mjs`
and `tests/scenario-wiring.test.mjs` both green, `jspsych/src/engine/*.js`
zero diff). What remains is a **manual, visual/interactive** confirmation
that a Bouncing trial actually plays correctly in a real browser — something
the automated suite cannot see (canvas rendering, click hit-testing feel,
occlusion timing, animation smoothness).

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

### 2. Enable the Bouncing scenario

Edit `jspsych/src/config.js` before starting the server (or before your
server picks up the change) and set:

```js
SCENARIO: 'bounce',
```

(Currently defaults to `'michotte'`.) Optionally also set:

```js
CONFIG.XDV.enabled = true,
```

at the bottom of `config.js` (where `CONFIG.XDV = { enabled: false, ... }` is
defined) to exercise the plausibility-rating step too.

Note: `CONFIG.ARENA_MODE` currently defaults to `'disc'` in this branch's
working tree — for a rect/Bouncing run, also set `ARENA_MODE: 'rect'` (the
Bouncing block itself is reached via the `CONFIG.SCENARIO === 'bounce'`
branch regardless of `ARENA_MODE`'s disc/rect split, but `ARENA_MODE` gates
the disc-arena code path first in `buildTimeline`, so it must NOT be
`'disc'` for the Bouncing branch to run).

### 3. What to look for (with `CONFIG.XDV.enabled = false`, the default)

1. The trial screen loads with a single red ball on a black background
   (no catch-zone rectangle, no second ball).
2. Click the ball to launch it (matches rect Michotte's click-to-launch
   convention). The ball falls under gravity and bounces off the arena
   walls (side/vertical reflections).
3. After a short time (~20 frames) the ball is occluded (hidden) but
   keeps moving invisibly.
4. After the occlusion window ends, the screen is blank and awaiting a
   click — click **anywhere** in the arena (not just a bottom strip) to
   register your free-2D prediction.
5. Feedback appears: a ghost-ball outline at the bias-interpolated
   endpoint, a dashed error line from your click to the ghost, points
   earned, and a distance readout.
6. Press any key to continue — the timeline advances to the next
   Bouncing trial (24 trials total by default,
   `CONFIG.SCENARIOS.bounce.num_trials`).

### 4. What to look for (with `CONFIG.XDV.enabled = true`)

7. After the feedback screen (step 5 above), a slider screen appears
   asking: *"Did the ball's bounce look physically plausible and
   natural?"* — NOT the causality-wording question ("Do you believe
   that the ... ball caused the movement of the ... ball?").
8. Confirm this rating slider does NOT appear when `CONFIG.XDV.enabled`
   is left at its default `false`.

### 5. Regression check — existing scenarios still work

9. Revert `CONFIG.SCENARIO` back to `'michotte'` (and `ARENA_MODE` back
   to whatever it was) and confirm a rect Michotte trial still behaves
   exactly as before (two balls, catch-zone strip, causality-wording
   confidence slider, no plausibility rating).
10. If you use disc mode day-to-day, confirm `ARENA_MODE: 'disc'` still
    behaves exactly as before too (Bouncing is a config-gated sibling
    branch, not a replacement).

---

## Reporting back

Type **"approved"** if all steps above look correct, or describe any
issues you observe (wrong click zone, missing feedback, rating shown when
disabled, rect/disc regression, occlusion/timing feel, etc.) and they will
be triaged as follow-up work.

---

## Reference: what's already automatically verified

- `node --test` (bare, repo root): **301/301 green** (291 baseline + 10 new
  from this plan).
- `node --test tests/scenario-regression.test.mjs`: **12/12 green** — proves
  the existing rect Michotte and disc-launch timelines are byte-identical to
  their pre-Phase-9 behavior (this plan touched only a new, config-gated
  sibling branch).
- `node --test tests/scenario-wiring.test.mjs`: **9/9 green**.
- `node --test tests/bounce-timeline.test.mjs`: **10/10 green** — locks the
  XDV-01 gating decision and the Bouncing block's config-read contract.
- `grep -rn "'bounce'" jspsych/src/experiment.js`: returns nothing (only
  `SCENARIO_IDS.BOUNCE` used).
- `jspsych/src/engine/*.js`: confirmed zero diff across the entire Phase 9
  execution (09-01 through 09-05).

What automated tests CANNOT verify (the reason this checkpoint exists):
canvas rendering correctness, click hit-testing "feel", animation
smoothness, and subjective occlusion/timing pacing — hence the manual
verification steps above.
