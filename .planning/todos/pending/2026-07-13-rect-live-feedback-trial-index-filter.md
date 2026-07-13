# Fix rect live-mode feedback lazy reads (clobbered trial_index filter)

**Discovered:** 2026-07-13, during Phase 6 disc feedback debugging.

`createFeedbackTrial` (rect builder, feedback-trial.js) lazily reads the
previous physics trial's `catch_x`/`catch_y` with:

```js
jsPsychInstance.data.get().filter({ trial_part: 'physics_trial', trial_index: trialIndex })
```

jsPsych overwrites any custom `trial_index` data key with its own global
trial counter when writing rows, so this filter matches nothing and the
reads silently fall back to `?? 0`. Disc mode hit the same bug (ghost stuck
at angle 0) and was fixed on 2026-07-13 by reading the LAST physics_trial
row and sanity-checking a new un-clobbered `disc_trial_index` key.

Rect is unaffected in the shipped default (precomputed mode passes eager
values), but any live-mode rect run with feedback enabled will score
against (0, 0). Apply the same last-row + dedicated-key fix to the rect
builder when rect code is next open for changes. Also consider renaming
the rect physics data key (`PhysicsBlock.thisN` already carries the block
index) rather than adding a new one.
