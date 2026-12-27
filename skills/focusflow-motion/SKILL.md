---
name: focusflow-motion
description: >-
  Motion direction, pacing baselines, choreography self-checks, and anti-AI-slop
  design standards for UI animations and FocusFlow spatial scenes. Use when reviewing
  animation quality, choosing easing and timing, designing Bento showcase stages,
  or directing cursor-led demos. For MCP tool invocation, DSL schemas, and CLI export
  commands, pair with focusflow-builder.
---

# FocusFlow Motion Direction Skill

Direct motion so a viewer understands what changed after watching once without sound. Keep resting interfaces calm, crisp, and legible. Give transitions physical weight without rubbery overshoot or decorative noise.

## 1. One-Sentence Choreography Contract

Before picking a curve or duration, write one sentence:

> When the person ___, the ___ moves from ___ to ___ because ___, leaving ___ visible.

If you cannot name the cause, the moving subject, and what remains visible to prove the action worked, remove the animation.

- **One primary move per beat.** Add secondary motion only to clarify direction, contact, hierarchy, or completion.
- **Keep an anchor still.** When a detail panel or camera shifts, preserve at least one stable reference (header, rail, or surrounding card edge).
- **Prefer real structure over effects.** Never pan a static screenshot to pretend an interface is operating. Render vector UI text, borders, and cards at the destination resolution instead of upscaling low-resolution bitmaps.

## 2. Three Design Self-Checks

Run these before shipping a motion piece or approving a storyboard:

1. **Swap Test**: Replace the product nouns and icons with another industry. If the layout and choreography still fit unchanged, the motion is generic. Redesign the hierarchy around the real action.
2. **Freeze Test (`0% / 35% / 70% / 100%`)**: Pause at rest, early departure, late arrival, and settled completion. Every frame needs one clear subject, readable labels, and zero accidental clipping or overlapping text.
3. **Set Test**: When showcasing multiple cards or scenes together, vary the dominant shape, reading direction, and verb. Do not repeat the same bounce or fade-up on every tile in a grid.

## 3. Pacing Baselines & Easing Rules

| Motion Type | Starting Duration | Guidance |
| :--- | :---: | :--- |
| Press response | `90-150 ms` | Small local compression anchored at the contact point |
| Icon or color feedback | `160-240 ms` | Smooth state interpolation, no strobe flash |
| Label replacement | `240-280 ms` | Clip to text bounds; keep surrounding control width fixed |
| Hover highlight | `200-320 ms` | Retarget continuously from current position |
| Tab or panel transition | `350-550 ms` | Shared spatial anchor, restrained travel distance |
| Object unfolding / reassembly | `480-780 ms` | Preserve edge connections and optical alignment |
| Cursor travel (external layer) | `350-800 ms` | Scale with travel distance; shallow arc, gentle settle |
| Reading hold | `0.8-2.5 s` | Extend for dense metrics or decisions |

- **Default curves**: Use `cubic-bezier(.22, .8, .2, 1)` for confident settles and `cubic-bezier(.4, 0, .2, 1)` for local state swaps.
- **Weight before bounce**: Keep overshoot rare. If an element feels rubbery, remove overshoot first.
- **Trim dead time first**: If a clip feels sluggish, shorten idle holds and empty gaps before speeding up playback globally.

## 4. Anti-AI-Slop Visual Standards

- Default to calm, high-contrast surfaces. For light UI showcases, pair a neutral light stage (such as `backdrop: 'light-studio'` with `motionProfile: 'smooth'`) with crisp white bordered cards and restrained slate shadows.
- Avoid unrequested purple glows, dark neon gradients, pulsing decorative dots, and template hero copy.
- Keep static reading states sharp. Never blur an entire resting scene to fake depth. When using FocusFlow's `cinematic3D` (`enableDoF`), treat blur strictly as a transient pull-focus cue during fast camera flights that returns to exact `0` on landing.
- Keep copy direct and calm. Avoid em-dashes and hype adjectives.

## 5. Cursor Rules (External / Recorded Cursor Layers Only)

FocusFlow Player does not ship a built-in DSL `cursor` actor layer. When authoring a screen recording, Studio capture overlay, or custom SVG cursor layer on top of a stage, enforce these two hard rules:

1. **Translate outside press scale**: Apply `(x, y)` translation on an outer wrapper and press scale/rotation on an inner hotspot wrapper anchored at the pointer tip. Scaling the translation causes a visible jump on click.
2. **Clear readable copy and hide on long holds**: After clicking, move the cursor off primary text or numbers. Fade or hide scripted cursors during long reading holds so attention stays on the result.

## 6. FocusFlow Physics & Deterministic Verification

Reuse FocusFlow's existing camera engine instead of inventing duplicate math:

- **Spring Auto-Zoom**: `CameraKinematics.stepSpringCamera` (critically damped `zeta = 1.0`) for live look-at tracking and interruptible mid-flight clicks.
- **Trajectory Extraction**: In Studio Auto-Zoom, condense recorded interactions using `mode: 'clicks-only'` to avoid hover noise.
- **Spatial Camera Flights**: Use `meta.motionProfile: 'smooth'` (parabolic W-Curve `transitionCurve: 'parabolic'`) or `'cinematic'` (`cinematic3D`), and `scene.multiFocus` when primary and secondary context must stay visible together.
- **Deterministic Exports**: Drive offline frames from a single timeline clock without duplicate end frames (`0 .. N-1`). Verify out-of-order `seekTo(t)` parity (`A -> B -> A`, such as frames `301 -> 1080 -> 301`) produces identical pixels, and verify mid-flight re-clicks cancel stale timers/RAFs cleanly.

## 7. Light Bento Reference & Execution Handoff

- **Minimal Light Example**: See [`./examples/bento-minimal/config.json`](./examples/bento-minimal/config.json) (paired with `backdrop: 'light-studio'` and `motionProfile: 'smooth'`, `1920x1080` vector SVG stage).
- **MCP / DSL / CLI Execution**: Do not duplicate tool definitions or theme token catalogs here. Use [`focusflow-builder`](../focusflow-builder/SKILL.md) for the complete coordinate math, theme tokens, MCP tool workflow, and headless HTML/MP4 export commands.
