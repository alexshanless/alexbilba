// Still mockups of the new player (not built). Injected into the real club page by
// capture.cjs, over the real Intro and Projects scenes, with the old bar hidden.
// Three versions: A smoked rail, B floating console, C mixer lip.
// window.__playerMock({ version, phone, at, disc, deck })

(() => {
  const SECTIONS = ['Intro', 'BuildCore', 'Projects', 'Stack', 'Approach', 'Contact'];
  // Rough energy of each section's mix, for the waveform's shape.
  const ENERGY = [0.55, 0.85, 0.7, 0.9, 0.45, 1];

  function wave(width, height, bars, played, accent) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const gap = 3;
    const per = Math.floor((bars - gap * 5) / 6);
    const step = width / bars;
    let out = '';
    let x = 0;
    let level = 0.5;
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i < per; i++) {
        const t = i / per;
        const env = ENERGY[s] * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.1)));
        level += (rnd() - 0.5) * 0.5;
        level = Math.min(1, Math.max(0.15, level));
        const h = Math.max(2, height * env * (0.35 + 0.65 * level));
        const lit = (x + step / 2) / width < played;
        out += `<rect x="${(x + step * 0.18).toFixed(1)}" y="${((height - h) / 2).toFixed(1)}" width="${(step * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="${(step * 0.3).toFixed(1)}" fill="${lit ? accent : 'rgba(255,255,255,.26)'}"/>`;
        x += step;
      }
      x += step * gap;
    }
    return `<svg class="pv-wave-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
  }

  const icon = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 5.5 8.5 12l7 6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8.5 5.5 7 6.5-7 6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15 9a4.2 4.2 0 0 1 0 6M17.5 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  const CSS = `
  .stereo-bar { visibility: hidden !important; }
  .pv { position: fixed; z-index: 50; left: 0; right: 0; bottom: 0; color: #fff; font: 300 13px/1.2 Saira, system-ui, sans-serif; font-stretch: 112%; letter-spacing: .01em; --acc: var(--skin-accent, #ff5a3c); --tint: var(--skin-bg, #1222d6); }
  .pv * { box-sizing: border-box; }
  .pv button { all: unset; display: grid; place-items: center; cursor: pointer; color: inherit; }
  .pv svg { display: block; }
  .pv-name small { display: block; font-size: 10px; letter-spacing: .16em; text-transform: uppercase; color: var(--skin-peak, #d6f4ff); opacity: .85; font-weight: 400; }
  .pv-name b { display: block; font-weight: 400; font-size: 16px; letter-spacing: .02em; white-space: nowrap; }
  .pv-wave { position: relative; flex: 1; min-width: 0; height: 100%; }
  .pv-wave-svg { position: absolute; left: 0; right: 0; width: 100%; }
  .pv-head { position: absolute; top: 8px; bottom: 18px; width: 2px; margin-left: -1px; background: #fff; border-radius: 1px; box-shadow: 0 0 8px #fff, 0 0 18px var(--acc); }
  .pv-labels { position: absolute; left: 0; right: 0; display: grid; grid-template-columns: repeat(6, 1fr); font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.62); }
  .pv-labels span { padding-left: 2px; white-space: nowrap; }
  .pv-labels .on { color: #fff; }
  /* brushed metal */
  .pv .pv-metal, .pv-panel .pv-metal { background:
      repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, rgba(0,0,0,.04) 1px 2px, transparent 2px 4px),
      linear-gradient(180deg, #b9bec6 0%, #7d838c 46%, #565b63 54%, #8a9099 100%); color: #101216; }
  .pv .pv-metal-round, .pv-panel .pv-metal-round { background:
      repeating-conic-gradient(from 0deg, rgba(255,255,255,.07) 0 2deg, rgba(0,0,0,.06) 2deg 4deg),
      radial-gradient(circle at 35% 28%, #e3e6ea 0, #9aa0a8 45%, #5d636b 100%); color: #121418;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.7), inset 0 -2px 3px rgba(0,0,0,.35), 0 2px 6px rgba(0,0,0,.6); }
  .pv .pv-cd { border-radius: 50%; background:
      radial-gradient(circle, #0c0c0e 0 7%, #d8dadf 7.5% 9%, transparent 9.5%),
      radial-gradient(circle, var(--label, #0d0b24) 0 33%, rgba(255,255,255,.5) 33.5%, transparent 34.5%),
      conic-gradient(from 25deg, #c4c8cf, #f5f6f8 9%, #979ea8 21%, #e4e7eb 34%, #b2b8c1 49%, #f7f8fa 61%, #8d949e 74%, #dcdfe4 87%, #c4c8cf);
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.45), 0 2px 6px rgba(0,0,0,.6); }
  .pv-vol { display: flex; align-items: center; gap: 8px; color: rgba(255,255,255,.85); }
  .pv-vol svg { width: 20px; height: 20px; }
  .pv-track { position: relative; width: 84px; height: 3px; border-radius: 2px; background: rgba(255,255,255,.2); }
  .pv-track i { position: absolute; left: 0; top: 0; bottom: 0; width: 72%; border-radius: 2px; background: #fff; }
  .pv-track i::after { content: ''; position: absolute; right: -7px; top: -6px; width: 14px; height: 14px; border-radius: 50%; }

  /* ---------------- A: smoked rail ---------------- */
  .pv-a { height: 64px; display: flex; align-items: center; gap: 18px; padding: 0 22px;
    background: radial-gradient(60% 180% at 50% 120%, color-mix(in srgb, var(--tint) 30%, transparent), transparent 70%),
      linear-gradient(180deg, rgba(20,22,30,.5), rgba(5,6,9,.82));
    backdrop-filter: blur(18px) saturate(1.25); -webkit-backdrop-filter: blur(18px) saturate(1.25);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.16), inset 0 2px 0 rgba(255,255,255,.04), 0 -24px 48px rgba(0,0,0,.35); }
  .pv-a .pv-play { width: 44px; height: 44px; border-radius: 50%; }
  .pv-a .pv-play svg { width: 20px; height: 20px; }
  .pv-a .pv-name { width: 150px; }
  .pv-a .pv-wave-svg { top: 10px; height: 26px; }
  .pv-a .pv-labels { bottom: 6px; }
  .pv-a .pv-deck { height: 44px; padding: 0 16px 0 12px; border-radius: 22px; gap: 8px; display: flex; font-weight: 500; letter-spacing: .06em; font-size: 13px; }
  .pv-a .pv-deck .pv-jogicon { width: 22px; height: 22px; border-radius: 50%; }
  .pv-a .pv-track i::after { background: #e8ebef; box-shadow: 0 1px 3px #000a; }
  .pv-a .pv-cd { width: 30px; height: 30px; flex: none; }

  /* ---------------- B: floating console ---------------- */
  .pv-b { left: 50%; right: auto; bottom: 14px; width: min(1080px, calc(100% - 40px)); transform: translateX(-50%); height: 64px; border-radius: 22px; padding: 1.5px;
    background: linear-gradient(180deg, #c9cdd3, #5a5f67 45%, #2e3238 55%, #9aa0a8);
    box-shadow: 0 18px 40px rgba(0,0,0,.6), 0 4px 10px rgba(0,0,0,.5), 0 0 60px color-mix(in srgb, var(--tint) 35%, transparent); }
  .pv-b .pv-in { height: 100%; border-radius: 20.5px; display: flex; align-items: center; gap: 16px; padding: 0 10px 0 10px;
    background: linear-gradient(180deg, rgba(34,37,46,.78), rgba(8,9,12,.9)), radial-gradient(80% 140% at 20% 0, color-mix(in srgb, var(--tint) 40%, transparent), transparent);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); box-shadow: inset 0 1px 0 rgba(255,255,255,.18), inset 0 -10px 20px rgba(0,0,0,.35); }
  .pv-b .pv-discplay { position: relative; width: 46px; height: 46px; flex: none; }
  .pv-b .pv-discplay .pv-cd { position: absolute; inset: 0; }
  .pv-b .pv-discplay .pv-tray { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle, #1a1c22 0 30%, #0b0c0f 31% 100%); box-shadow: inset 0 2px 5px #000, inset 0 0 0 1px rgba(255,255,255,.12); }
  .pv-b .pv-discplay .pv-pp { position: absolute; inset: 12px; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; backdrop-filter: blur(2px); }
  .pv-b .pv-discplay .pv-pp svg { width: 14px; height: 14px; }
  .pv-b .pv-name { width: 160px; }
  .pv-b .pv-wave-svg { top: 22px; height: 24px; }
  .pv-b .pv-labels { top: 6px; }
  .pv-b .pv-head { top: 18px; bottom: 14px; }
  .pv-b .pv-knob { width: 34px; height: 34px; border-radius: 50%; position: relative; }
  .pv-b .pv-knob::after { content: ''; position: absolute; left: 50%; top: 4px; width: 2px; height: 9px; margin-left: -1px; background: var(--acc); border-radius: 1px; transform-origin: 50% 13px; transform: rotate(52deg); box-shadow: 0 0 5px var(--acc); }
  .pv-b .pv-deck { height: 46px; padding: 0 18px; border-radius: 16px; font-weight: 500; letter-spacing: .08em; font-size: 12px; text-transform: uppercase; }
  .pv-b .pv-vol { gap: 10px; }

  /* ---------------- C: mixer lip ---------------- */
  .pv-c { height: 66px; display: flex; align-items: stretch; gap: 0;
    background: linear-gradient(180deg, #0b0c10, #050608); box-shadow: 0 -18px 40px rgba(0,0,0,.45); }
  .pv-c::before { content: ''; position: absolute; left: 0; right: 0; top: -6px; height: 6px;
    background: repeating-linear-gradient(90deg, rgba(255,255,255,.06) 0 1px, transparent 1px 3px), linear-gradient(180deg, #d2d6dc, #8c929b 60%, #50555d);
    box-shadow: 0 -1px 0 rgba(255,255,255,.35), 0 3px 6px rgba(0,0,0,.6); }
  .pv-c .pv-side { display: flex; align-items: center; gap: 14px; padding: 0 18px; }
  .pv-c .pv-play { width: 42px; height: 42px; border-radius: 50%; }
  .pv-c .pv-play svg { width: 18px; height: 18px; }
  .pv-c .pv-name { width: 140px; }
  .pv-c .pv-lcd { position: relative; flex: 1; margin: 9px 0; border-radius: 6px; padding: 0 14px;
    background: linear-gradient(180deg, rgba(0,0,0,.6), rgba(14,16,22,.7)), radial-gradient(100% 160% at 50% 100%, color-mix(in srgb, var(--tint) 28%, transparent), transparent);
    box-shadow: inset 0 2px 6px rgba(0,0,0,.9), inset 0 -1px 0 rgba(255,255,255,.08), 0 1px 0 rgba(255,255,255,.07); }
  .pv-c .pv-wave-svg { top: 7px; height: 26px; filter: drop-shadow(0 0 3px color-mix(in srgb, var(--acc) 70%, transparent)); }
  .pv-c .pv-labels { bottom: 4px; font-size: 9.5px; color: rgba(255,255,255,.55); }
  .pv-c .pv-head { top: 5px; bottom: 16px; }
  .pv-c .pv-fader { position: relative; width: 92px; height: 4px; border-radius: 2px; background: #000; box-shadow: inset 0 1px 2px #000, 0 1px 0 rgba(255,255,255,.12); }
  .pv-c .pv-fader i { position: absolute; top: -9px; left: 62%; width: 14px; height: 22px; border-radius: 3px; }
  .pv-c .pv-deck { height: 42px; padding: 0 16px; border-radius: 8px; font-weight: 500; letter-spacing: .08em; text-transform: uppercase; font-size: 12px; }
  .pv-c .pv-cd { width: 30px; height: 30px; flex: none; }

  /* ---------------- the Deck panel (desktop) ---------------- */
  .pv-panel { position: fixed; z-index: 49; right: 22px; bottom: 82px; width: 440px; padding: 18px; display: grid; grid-template-columns: 176px 1fr; gap: 18px; border-radius: 18px;
    background: linear-gradient(180deg, rgba(26,28,36,.72), rgba(6,7,10,.88)), radial-gradient(90% 120% at 0 0, color-mix(in srgb, var(--skin-bg, #1222d6) 30%, transparent), transparent);
    backdrop-filter: blur(18px) saturate(1.2); -webkit-backdrop-filter: blur(18px) saturate(1.2);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 24px 50px rgba(0,0,0,.6); color: #fff; font: 300 12px/1.2 Saira, system-ui, sans-serif; font-stretch: 112%; }
  .pv-b ~ .pv-panel { bottom: 92px; right: max(20px, calc(50% - 540px)); }
  .pv-c ~ .pv-panel { border-radius: 10px; }
  .pv-jog { width: 176px; height: 176px; border-radius: 50%; position: relative;
    background: repeating-radial-gradient(circle, rgba(255,255,255,.05) 0 1px, transparent 1px 3px),
      conic-gradient(from 30deg, #2a2d33, #6b7079 10%, #23262b 25%, #5d626b 40%, #1e2125 55%, #747a83 70%, #25282d 85%, #2a2d33);
    box-shadow: inset 0 0 0 6px #121418, inset 0 0 0 7px rgba(255,255,255,.18), 0 10px 22px rgba(0,0,0,.7); }
  .pv-jog::before { content: ''; position: absolute; inset: 58px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #e3e6ea, #8f959d 55%, #4d5259); box-shadow: 0 2px 5px #000a; }
  .pv-jog::after { content: ''; position: absolute; left: 50%; top: 9px; width: 3px; height: 16px; margin-left: -1.5px; border-radius: 2px; background: var(--skin-accent, #ff5a3c); box-shadow: 0 0 8px var(--skin-accent, #ff5a3c); }
  .pv-side-panel { display: grid; gap: 12px; align-content: start; }
  .pv-side-panel h4 { margin: 0; font-weight: 400; font-size: 10px; letter-spacing: .16em; text-transform: uppercase; color: var(--skin-peak, #d6f4ff); }
  .pv-pads { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
  .pv-pads span { aspect-ratio: 1; border-radius: 7px; background: linear-gradient(180deg, #2b2e36, #15171c); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), inset 0 -2px 4px rgba(0,0,0,.5), 0 2px 4px rgba(0,0,0,.6); }
  .pv-pads span.hit { background: radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--skin-accent, #ff5a3c) 80%, #fff), var(--skin-accent, #ff5a3c) 70%); box-shadow: 0 0 14px var(--skin-accent, #ff5a3c), inset 0 1px 0 rgba(255,255,255,.4); }
  .pv-skins { display: flex; gap: 10px; }
  .pv-skins span { width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 1px 0 rgba(255,255,255,.3), 0 2px 4px rgba(0,0,0,.6); }
  .pv-skins span.on { box-shadow: 0 0 0 2px #0a0b0e, 0 0 0 3.5px #fff; }

  /* ---------------- phones ---------------- */
  .pv.pv-phone { height: auto; padding-bottom: 10px; display: block; }
  .pv-phone .pv-progress { position: relative; height: 3px; margin: 0 0 0; background: rgba(255,255,255,.18); }
  .pv-phone .pv-progress i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--acc); box-shadow: 0 0 8px var(--acc); }
  .pv-phone .pv-progress b { position: absolute; top: -3px; width: 1.5px; height: 9px; background: rgba(255,255,255,.6); }
  .pv-phone .pv-row { display: flex; align-items: center; gap: 4px; padding: 8px 10px 0; height: 60px; }
  .pv-phone .pv-row button { width: 44px; height: 44px; }
  .pv-phone .pv-row svg { width: 22px; height: 22px; }
  .pv-phone .pv-sname { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 6px; }
  .pv-phone .pv-sname svg { width: 16px; height: 16px; opacity: .8; }
  .pv-phone .pv-sname .pv-name b { font-size: 16px; }
  .pv-phone .pv-row .pv-play { width: 44px; height: 44px; border-radius: 50%; }
  .pv-phone .pv-row .pv-play svg { width: 18px; height: 18px; }
  .pv-phone .pv-deck { width: auto !important; padding: 0 14px; height: 40px !important; border-radius: 20px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; font-weight: 500; }
  .pv-a.pv-phone { padding-top: 0; }
  .pv-b.pv-phone { left: 10px; right: 10px; width: auto; transform: none; bottom: 10px; height: auto; padding: 1.5px; border-radius: 20px; }
  .pv-b.pv-phone .pv-in { display: block; height: auto; padding: 0 0 6px; border-radius: 18.5px; overflow: hidden; }
  .pv-b.pv-phone .pv-progress { margin: 0 18px; top: 8px; }
  .pv-b.pv-phone .pv-deck { border-radius: 14px; }
  .pv-c.pv-phone { display: block; }
  .pv-c.pv-phone .pv-progress { height: 4px; margin: 8px 12px 0; border-radius: 2px; background: #000; box-shadow: inset 0 1px 2px #000, 0 1px 0 rgba(255,255,255,.1); }
  .pv-c.pv-phone .pv-deck { border-radius: 8px; }
  .pv-sheet { position: fixed; z-index: 49; left: 0; right: 0; bottom: 0; padding: 14px 18px 96px; border-radius: 22px 22px 0 0; }
  `;

  function labels(at) {
    return `<div class="pv-labels">${SECTIONS.map((s, i) => `<span class="${i === Math.floor(at * 6 - 1e-6) ? 'on' : ''}">${s}</span>`).join('')}</div>`;
  }
  function vol(version) {
    if (version === 'b') return `<div class="pv-vol">${icon.vol}<span class="pv-knob pv-metal-round"></span></div>`;
    if (version === 'c') return `<div class="pv-vol">${icon.vol}<span class="pv-fader"><i class="pv-metal"></i></span></div>`;
    return `<div class="pv-vol">${icon.vol}<span class="pv-track"><i></i></span></div>`;
  }
  function name(at, disc) {
    const section = SECTIONS[Math.min(5, Math.floor(at * 6))];
    return `<div class="pv-name"><small>${disc ? 'Now playing' : 'Section'}</small><b>${disc ? disc.name : section}</b></div>`;
  }

  function desktop(o) {
    const at = o.at;
    const w = Math.max(400, innerWidth - (o.version === 'b' ? 600 : 560));
    const waveSvg = wave(w, 30, 180, at, 'var(--acc)');
    const head = `<span class="pv-head" style="left:${(at * 100).toFixed(2)}%"></span>`;
    const disc = o.disc ? `<span class="pv-cd" style="--label:${o.disc.label}"></span>` : '';
    const deck = (cls) => `<button class="pv-deck ${cls}" type="button">${o.version === 'a' ? '<span class="pv-jogicon pv-metal-round"></span>' : ''}Deck</button>`;
    if (o.version === 'a')
      return `<div class="pv pv-a"><button class="pv-play pv-metal-round" aria-label="Pause">${icon.pause}</button>${disc}${name(at, o.disc)}<div class="pv-wave">${waveSvg}${head}${labels(at)}</div>${vol('a')}${deck('pv-metal')}</div>`;
    if (o.version === 'b')
      return `<div class="pv pv-b"><div class="pv-in"><div class="pv-discplay">${o.disc ? `<span class="pv-cd" style="--label:${o.disc.label}"></span>` : '<span class="pv-tray"></span>'}<span class="pv-pp">${icon.pause}</span></div>${name(at, o.disc)}<div class="pv-wave">${labels(at)}${waveSvg}${head}</div>${vol('b')}${deck('pv-metal')}</div></div>`;
    return `<div class="pv pv-c"><div class="pv-side"><button class="pv-play pv-metal-round">${icon.pause}</button>${disc}${name(at, o.disc)}</div><div class="pv-lcd"><div class="pv-wave">${waveSvg}${head}${labels(at)}</div></div><div class="pv-side">${vol('c')}${deck('pv-metal')}</div></div>`;
  }

  function phone(o) {
    const at = o.at;
    const marks = [1, 2, 3, 4, 5].map((i) => `<b style="left:${(i / 6) * 100}%"></b>`).join('');
    const progress = `<div class="pv-progress"><i style="width:${(at * 100).toFixed(2)}%"></i>${marks}</div>`;
    const disc = o.disc ? `<span class="pv-cd" style="--label:${o.disc.label};width:26px;height:26px;flex:none"></span>` : '';
    const row = `<div class="pv-row"><button aria-label="Previous section">${icon.prev}</button><button class="pv-play pv-metal-round" aria-label="Pause">${icon.pause}</button><button aria-label="Next section">${icon.next}</button><button class="pv-sname">${disc}${name(at, o.disc)}${icon.chev}</button><button class="pv-deck pv-metal">Deck</button></div>`;
    if (o.version === 'b') return `<div class="pv pv-b pv-phone"><div class="pv-in">${progress}${row}</div></div>`;
    return `<div class="pv pv-${o.version} pv-phone">${progress}${row}</div>`;
  }

  function panel() {
    const pads = Array.from({ length: 8 }, (_, i) => `<span class="${i === 2 ? 'hit' : ''}"></span>`).join('');
    const skins = ['#1222d6', '#bd310d', '#00604f', '#16161b'].map((c, i) => `<span class="${i === 0 ? 'on' : ''}" style="background:${c}"></span>`).join('');
    return `<div class="pv-panel" role="dialog" aria-label="Deck"><div class="pv-jog"></div><div class="pv-side-panel"><h4>Pads</h4><div class="pv-pads">${pads}</div><h4>Skin</h4><div class="pv-skins">${skins}</div></div></div>`;
  }

  window.__playerMock = (o) => {
    document.querySelectorAll('.pv, .pv-panel, #pv-style').forEach((n) => n.remove());
    const style = document.createElement('style');
    style.id = 'pv-style';
    style.textContent = CSS;
    document.head.append(style);
    const holder = document.createElement('div');
    holder.innerHTML = (o.phone ? phone(o) : desktop(o)) + (o.deck && !o.phone ? panel() : '');
    document.body.append(...holder.children);
  };
})();
