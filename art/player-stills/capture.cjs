// Captures the player stills: node art/player-stills/capture.cjs [base]
// Needs the dev server (npx vite --port 5173). Writes art/player-stills/out/*.png.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2] || 'http://localhost:5173';
const out = path.join(__dirname, 'out');
const mock = fs.readFileSync(path.join(__dirname, 'mock.js'), 'utf8');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
  for (const phone of [false, true]) {
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(base + '/party');
    await sleep(4000);
    await page.evaluate(() => window.__lab.enterParty?.());
    await page.waitForFunction(() => window.__lab?.goTo, null, { timeout: 30000 });
    await sleep(3500);
    await page.addScriptTag({ content: mock });
    const dev = phone ? 'phone' : 'desk';
    for (const [scene, stop] of [['intro', 0], ['projects', 2]]) {
      await page.evaluate((s) => window.__lab.goTo(s), stop);
      await sleep(4500);
      let disc = null;
      if (scene === 'projects') {
        await page.evaluate(() => document.querySelector('#projects [data-project="embr"]').click());
        await sleep(4000);
        // The pick moves focus to the title; a still shows the page as after a mouse click.
        await page.evaluate(() => document.activeElement?.blur());
        disc = { name: 'EMBR Solar', label: '#0d0b24' };
      }
      for (const version of ['a', 'b', 'c']) {
        await page.evaluate((o) => window.__playerMock(o), { version, phone, at: (stop + 0.5) / 6, disc, deck: false });
        await sleep(400);
        await page.screenshot({ path: path.join(out, `${version}-${scene}-${dev}.png`) });
        if (scene === 'projects' && !phone) {
          await page.evaluate((o) => window.__playerMock(o), { version, phone, at: (stop + 0.5) / 6, disc, deck: true });
          await sleep(400);
          await page.screenshot({ path: path.join(out, `${version}-projects-deck-${dev}.png`) });
        }
      }
    }
    await ctx.close();
  }
  await b.close();
})();
