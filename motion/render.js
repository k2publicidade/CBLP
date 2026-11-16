const { chromium } = require('playwright');
const fs = require('fs'); const { execSync } = require('child_process');
const FPS = 30;
const VIDEOS = require('./videos.js');
const only = process.argv[2];
(async () => {
  const b = await chromium.launch();
  for (const v of VIDEOS) {
    if (only && v.id !== only) continue;
    const page = await b.newPage({ viewport: v.cfg.vertical ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
    await page.goto('http://127.0.0.1:8765/stage.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await page.waitForTimeout(1200);
    const frame = page.frame({ url: /app\.html/ });
    await frame.waitForSelector('#root > *');
    await frame.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}[aria-live]{display:none!important}.scroll-area{scrollbar-width:none}.scroll-area::-webkit-scrollbar{display:none}' });
    const f = page.frameLocator('#app');
    if (v.prep) await v.prep(f, frame);
    await page.evaluate((cfg) => STAGE.setup(cfg), v.cfg);
    await page.waitForTimeout(300);
    await page.evaluate(() => document.fonts.ready);
    const dir = `frames_${v.id}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
    const N = Math.round(v.cfg.duration * FPS);
    const acts = v.actions.map(a => ({ ...a }));
    for (let i = 0; i < N; i++) {
      const t = i / FPS;
      for (const a of acts) {
        if (a.tap && !a.resolved && t >= a.t - 0.75) {
          const box = await a.tap(f).boundingBox();
          if (!box) throw new Error(`${v.id}: tap target not found at ${a.t}`);
          a.resolved = true; await page.evaluate(([tt, x, y]) => STAGE.addTap(tt, x, y), [a.t, box.x + box.width / 2, box.y + box.height / 2]);
        }
        if (a.tap && !a.done && t >= a.t) { a.done = true; await a.tap(f).click({ timeout: 4000 }); await page.waitForTimeout(220); }
        if (a.scroll != null && t >= a.t && t <= a.t1 + 1 / FPS) {
          const k = Math.min(1, (t - a.t) / (a.t1 - a.t));
          await frame.evaluate(([to, k]) => {
            const els = [...document.querySelectorAll('.scroll-area')].filter(e => e.scrollHeight > e.clientHeight + 5 && e.getClientRects().length);
            const el = els.sort((x, y) => y.clientHeight - x.clientHeight)[0]; if (!el) return;
            if (el._from == null || k === 0 || el._to !== to) { el._from = el.scrollTop; el._to = to; }
            const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
            el.scrollTop = el._from + (to - el._from) * e;
            if (k >= 1) { el._from = null; }
          }, [a.scroll, k]);
        }
      }
      await page.evaluate((t) => STAGE.render(t), t);
      await page.screenshot({ path: `${dir}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
    }
    await page.close();
    execSync(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${dir}/%05d.jpg -vf "scale=${v.cfg.vertical ? "1080:1920" : "1920:1080"}:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf 16 -movflags +faststart ${v.out}`);
    console.log('rendered', v.out);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
