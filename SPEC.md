# alexbilba.com redesign: spec

Reference prototype: `reference/prototype.html`. It proves the hallway, sound unlock, muffled bass, the drop and section mixing. Reuse its behavior and audio ideas. The drive, club and toys below are new.

## 1. Concept

You arrive in a dark hallway with two doors. One keeps it simple. Behind the other there is a party you can hear through the wall.

The party is a night drive through a city that works as a giant equalizer. Scrolling drives the car. Each portfolio section is a stop on the road. The road ends inside a club, which is the contact section.

The 2000s car stereo influence is in the **animations** (spectrum bars, peak caps, pulses, waveforms), not in a literal dashboard. The colors are modern and flat, not retro neon.

Fallback: if the drive does not work out after Phase 3, drop it and place every section inside the club. Build the club as its own module so this stays cheap.

## 2. Three versions, one content source

| Version | Route | What it is |
|---|---|---|
| Entrance | `/` | Hallway with two doors |
| Party | `/party` | 3D drive, music, toys |
| Clean | `/clean` | Same content, silent, still. Inherits party lettering, colors and frozen dot-matrix art |
| Text | `/simple` | For recruiters. Plain formatted text, almost no CSS, works with JavaScript off. "Copy as Markdown" button |

- All copy lives in one typed content file. No version has its own copy.
- `/simple` and `/clean` never download Three.js, audio code or audio files.
- You can switch between party and clean from any section and stay on that section.
- Opening `/party` directly shows the hallway, because the browser needs a click before sound.

## 3. Hallway

1. Dark screen. Visible: a light switch, light leaking around the party door, and a "Just the text" link to `/simple`.
2. Flipping the switch unlocks audio. The bulb flashes on once, dies, and a flashlight takes over the cursor.
3. The bass is muffled (lowpass around 230 to 460 Hz). It gets louder and slightly clearer as the flashlight nears the party door. The door and light leak pulse with the kick.
4. Clicking the party door opens it. The filter sweeps open and the full mix lands exactly on a beat. The hallway must be clearly quieter than the party or the drop has no impact.
5. Clicking the simple door fades the sound and opens `/clean`.

- **Touch:** dragging moves the flashlight. First tap on the party door previews, second tap enters.
- **Keyboard:** focusing a door moves the flashlight to it. Enter opens it.
- Start loading the 3D world when the switch is flipped, not before.

## 4. The drive

**Look:** clean and stylized. Smooth simple shapes, flat bold color, soft light. No photo textures, no film grain, no synthwave purple grid.

**Camera:** third person behind a low coupe. On desktop the car sits right of center so text owns the left. On phones the text is on top and the car is below it.

**Motion:** scroll position is road position, smoothed. When scrolling stops the car stops, bounces lightly on its suspension to the beat, and the city keeps pulsing.

**City:** towers made of stacked slabs. Each tower is one frequency band. Slabs light up with the level and the top one is a bright peak cap that falls slowly.

| # | Section | Stop on the road |
|---|---|---|
| 1 | Intro | Open road, equalizer city both sides, large radial spectrum on the horizon |
| 2 | BuildCore | A building goes up beside the road, one floor per beat, with a crane |
| 3 | Client projects | Four giant CDs stand by the road. The loaded one spins |
| 4 | Stack | Tunnel of pulsing rings. Each skill group is a mixer fader |
| 5 | Approach | Bridge with the live waveform running along both rails |
| 6 | Contact | The club: LED wall, speaker stacks with moving cones, sweeping lights, crowd in silhouette |

**Text legibility:** body text sits on a solid-to-transparent wash of the background color. Minimum contrast 4.5:1 in every skin.

## 5. Sound

- Placeholder for now: the synth loop in the prototype, 118 BPM, 4-bar chord loop.
- Stems: `kick, bass, hat, clap, pad, arp, lead`. All share one clock.
- Each section has a stem mix. Changes fade over about 0.1 to 0.3 s. The track never restarts.
- Put a `TrackSource` interface between the engine and the sound, with a synth version now and a stem-file version later. Swapping in real music must not touch the UI or the 3D.
- All visuals read one shared state: beat position, kick pulse, frequency bands, waveform. Nothing keeps its own timer.
- Pause audio when the tab is hidden.

## 6. The stereo bar

Fixed at the bottom in party mode: volume knob, display with section name and mini spectrum, jog wheel, section presets 1 to 6, skins, pads, mute. On phones it becomes two rows with previous and next instead of presets.

### Jog wheel
- Dragging scratches the track. Speed and direction follow the finger. Holding still is silent. Letting go returns to the beat in time.
- The live synth cannot be scratched, so render two bars to a buffer with `OfflineAudioContext`, keep a reversed copy, and drive `playbackRate`. Mute the main mix while scratching.
- Scratching also nudges the city animation back and forth.
- Left and right arrows play a short scratch when focused.

### Skins
Four skins. Each changes the world, the bar and the horizon visualizer style. Starting points, tune by eye:

| Skin | Background | Lit slabs | Peak | Accent | Visualizer |
|---|---|---|---|---|---|
| Cobalt (default) | `#1222d6` | `#7f9bff` | `#d6f4ff` | `#ff5a3c` | Radial bars |
| Tangerine | `#d0350e` | `#ffb08a` | `#fff0dc` | `#ffe14d` | Waveform ribbon |
| Jade | `#00604f` | `#5fd6b0` | `#e6fff3` | `#ff8ec4` | Expanding rings |
| Blackout | `#16161b` | `#8d92a6` | `#ffffff` | `#ff3d2e` | Dot matrix |

Remember the choice in localStorage and work without it.

### Project CDs
- Four discs, one per client project. Click or drag one to the stereo slot. It flies in and the display shows the project name.
- Loading a disc shows year, name, description and link, and changes the key or arp pattern of the track.
- Eject returns to the default. Every project stays readable and linkable without loading a disc.

### Drum pads
- Eight pads: kick, snare, clap, hat, tom, zap, horn, cowbell. Click, tap or use keys `Q W E R` and `A S D F`.
- Keys work only while the pad panel is open, so they do not clash with screen readers or browser shortcuts.
- Each hit sends a shockwave through the city.

## 7. Limits

- **Budget:** `/simple` under 50 KB. `/clean` under 200 KB. Party under 1 MB before real music.
- **Frame rate:** 60 fps on a recent laptop, 30 or better on a mid-range phone. Lower the pixel ratio first, then the tower count, when frames run slow.
- Stop rendering when the tab is hidden or party mode is closed.
- **Reduced motion:** no camera travel, shake or pulsing. Jump between stops and show a still frame.
- **Flashing:** nothing large flashes more than three times a second. Pulse size and glow, no strobes.
- **No WebGL:** fall back to the 2D dot-matrix scenes in the prototype.
- Mute is always visible. Everything works by keyboard with visible focus.
- Sections grow past the screen when content needs it. Soft scroll snap only.

## 8. Content

**Intro:** From business problems to working software. I connect business requirements, design and technology to ship digital products. Seven-plus years, 40+ project engagements, based in Tacoma, WA.

**BuildCore:** It started as a procurement platform I designed in Figma. Over three years that grew into leading product delivery, automating how the business runs, and helping build one integrated construction management system. It replaced their Monday.com workflows and added reporting and catalog management. Links: `/work/buildcore`, `/work/platform-migration`.

**Client projects**
- 2024, JNA Group: site for a structural engineering firm, commercial, residential and community work (`/work#project-jna`)
- 2024, C.S. Media: digital marketing agency site organized around client goals (`/work#project-csmedia`)
- 2023, EMBR Solar: residential solar marketing site with a custom 3D hero (`/work#project-embr`)
- 2021, Muscle Bees: mobile-first Shopify storefront for sports nutrition (`/work#project-bees`)

**Stack and its fader**
- Workflow (drums): Figma, Linear, Notion, Claude Code, Cursor
- Frontend (lead and arp): TypeScript, React, Next.js, Tailwind, Webflow
- Backend (bass): AWS Lambda, DynamoDB, Cognito, S3, API Gateway, CDK, Supabase, Neon
- Glue (pads): Make.com, Zapier, webhooks, Postmark, SES

**Approach:** Understand, Evaluate, Prioritize, Deliver. Descriptions are in the prototype.

**Contact:** direct@alexbilba.com. Open to full-time roles, technical consulting, independent projects and longer collaborations. Pacific time.

**Role history, `/simple` only (confirm before launch)**
- BuildCore, Senior Project Manager, contract, June 2025 to July 2026
- Valorem, Senior UI/UX Designer and Project Manager, contract, May 2023 to May 2025. Led a team of 5 developers
- Freelance, web design and development, 2019 to 2023. 30+ websites end to end

## 9. Open items

- [ ] Confirm the role history, and how "three years" of BuildCore reads next to the June 2025 start date
- [ ] Upwork and LinkedIn URLs
- [ ] Footer studio name: "Websense" or "Websence"
- [ ] Real track: stems or one file, and the custom contact song
- [ ] If any AI songs are used, check the license covers a business site

## 10. Not in scope

Realistic 3D, driving controls, multiplayer, a CMS, new case study pages, a real music library.
