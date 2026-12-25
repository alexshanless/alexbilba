# Player stills (not built)

Three versions of the new player, mocked over the real club scenes
(Intro, and Projects with EMBR Solar loaded), desktop 1440×900 and
phone 390×844. The old stereo bar is hidden in every still.

- A: smoked rail. Full-width smoked glass, 64 px, brushed-metal play and Deck.
- B: floating console. A centered glass capsule in a brushed-metal rim; the loaded disc is the play button; volume is a knob.
- C: mixer lip. A brushed-aluminium lip over a recessed glass display that holds the waveform; volume is a small fader.

`out/{a,b,c}-{intro,projects}-{desk,phone}.webp`, plus `out/{a,b,c}-projects-deck-desk.webp` with the Deck panel open.

Recreate: run the dev server, then `node art/player-stills/capture.cjs` (needs Playwright).
