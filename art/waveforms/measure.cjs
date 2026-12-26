// Measures each stem's loudness over one loop of the real synth, for the player's
// waveform (src/player/stems.json). Run with the dev server up (npx vite --port 5173):
//   NODE_PATH=<a node_modules with playwright> node art/waveforms/measure.cjs
// Re-run it when the music changes. Each stem is rendered alone, offline, in a real
// browser, and its loudness taken in 64 even slices, scaled to its own peak.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.goto(process.env.BASE || 'http://localhost:5173/party');
  const stems = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/audio/engine.ts');
    const { SynthSource } = await import('/src/audio/synthSource.ts');
    const { STEMS } = await import('/src/content/types.ts');
    const BINS = 64;
    const out = {};
    for (const stem of STEMS) {
      const mix = Object.fromEntries(STEMS.map((s) => [s, s === stem ? 1 : 0]));
      const x = await AudioEngine.renderSection(new SynthSource(), mix);
      const per = Math.floor(x.length / BINS);
      const env = [];
      for (let b = 0; b < BINS; b++) {
        let sum = 0;
        for (let i = b * per; i < (b + 1) * per; i++) sum += x[i] * x[i];
        env.push(Math.sqrt(sum / per));
      }
      const peak = Math.max(1e-9, ...env);
      out[stem] = env.map((v) => Math.round((v / peak) * 1000) / 1000);
    }
    return out;
  });
  const file = path.join(__dirname, '../../src/player/stems.json');
  fs.writeFileSync(file, JSON.stringify(stems) + '\n');
  console.log('wrote', file, Object.keys(stems).join(', '));
  await browser.close();
})();
