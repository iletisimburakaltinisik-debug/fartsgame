---
name: rts-audio
description: Audio designer role for the Three.js RTS (Bannerfall) — the WebAudio engine in src/audio: mixer buses, positional sound effects synthesised procedurally for every AUDIO_EVENTS id, day/night/undead ambience, generative fantasy music, and the audio.html test page. Use when creating or changing sound.
---

# Audio — src/audio/

Load `rts-team-workflow` too. The API and the event list are in
`src/contracts.js` (Phase 8: Audio API, `AUDIO_EVENTS`). The engineer calls
`audio.play(id, { position })` from gameplay and replaces the old tiny
`src/game/audio.js` cues with your engine.

## Rules

* **No external files.** Every sound is synthesised in WebAudio: oscillators,
  filtered noise, FM, Karplus-Strong plucks, convolution reverb from a
  generated impulse, waveshaper distortion, envelopes. Pre-render short
  one-shots into cached AudioBuffers (OfflineAudioContext) at unlock time, then
  play buffers — cheap at runtime.
* **Original.** No melodies, motifs or sound-alikes of existing games.
* **Node-safe:** importing `src/audio/index.js` and calling `createAudio()`,
  `play()`, `update()` must not throw in Node (no AudioContext → silent no-op).
  Nothing touches `window` at import time.
* **Variation:** every play randomises pitch (±3–8 %), filter and timing a
  little; several takes per id for hits/deaths so repeated sounds never sound
  machine-gunned. Per-id voice limits (e.g. hits 6, deaths 4) and cooldowns.
* **Mixing:** buses master → music / sfx / ambient / ui with a gentle master
  compressor/limiter. Positional sfx: panner + distance falloff relative to the
  camera target (RTS listener), off-screen sounds quieter, far ones culled.
* **Ambience:** layered loops that crossfade by `timeOfDay` (birds and soft
  wind by day, crickets/owls/frogs at night), `zone` (forest rustle, undead
  whispers and low drones), `battle` (distant clamour).
* **Music:** generative, modal (dorian/aeolian), harp/plucked strings, soft
  pads, flutes; 'battle' adds frame drums and low brass; 'night' sparse and
  calm; stingers for victory/defeat. Crossfade 2–4 s. Keep it unobtrusive.
* **Performance:** < 40 simultaneous voices, no per-frame allocations, stop
  and disconnect finished nodes.

## Testing

* `audio.html`: buttons for every `AUDIO_EVENTS` id, ambience sliders
  (timeOfDay, zone, battle), music selector, bus volumes, and a positional demo
  (sound circling the listener).
* You cannot hear in this container: verify by rendering with
  OfflineAudioContext in Playwright/Chromium and checking peak/RMS levels,
  duration, no clipping (peak < 0.99 after the limiter), no NaN, no silence
  where sound is expected. Report the numbers. Screenshot audio.html.
