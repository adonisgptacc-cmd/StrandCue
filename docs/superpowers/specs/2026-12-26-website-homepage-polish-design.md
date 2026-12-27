# Homepage polish

**Date:** 26 December 2026
**Status:** Approved by product owner ("Do all four")
**Base:** `stage1/basic-wash-review-pack`, which matches the live site

## Intent

The homepage's main job is to get adults onto the waitlist.

## Changes

1. Replace the hero's four-item list with an illustration of a routine screen, labelled as in development. No real product names and no hair advice.
2. Fold the principles section into "How it works". Make "Join the waitlist" the main hero action.
3. On phones, keep the navigation on one swipeable row.
4. Polish spacing, heading sizes and section separation, in the current colours.
5. Added 27 December: a solid dark homepage header and hero, with a coral headline phrase and main button. Step numbers change from coral to plum for readable contrast.

## Approaches

- **Static HTML and CSS (chosen).** Keeps `script-src 'none'`, no build step, small diff.
- **React with shadcn.** Ready-made components, but needs scripts, a build step and a looser security policy.

## Constraints

No scripts, no new dependencies, no decorative motion, claim sweep and website tests pass, legal page wording unchanged, not deployed.
