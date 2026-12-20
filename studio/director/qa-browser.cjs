#!/usr/bin/env node
'use strict';

/**
 * Repeatable diagnostic e2e harness for the atelier browser scene.
 * Real pointer/keyboard/touch actions only. Read-only window.__atelier.inspect()
 * is used for measurements; it never triggers view changes.
 *
 *   node studio/director/qa-browser.cjs --url http://127.0.0.1:4184 --out .project/evidence/qa-baseline
 *
 * This file records functional facts and measurements. It does not score art.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');

const CHROMIUM_PATH =
  '/Users/it/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const PLAYWRIGHT_MODULE = '/Users/it/.npm/_npx/e41f203b7505f1fb/node_modules/playwright';

const VIEWPORTS = [
  { id: '1440', width: 1440, height: 900, mobile: false },
  { id: '390', width: 390, height: 844, mobile: true },
];

function parseArgs(argv) {
  const out = {
    url: 'http://127.0.0.1:4184/',
    outDir: path.resolve('.project/evidence/qa-baseline'),
  };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--url') out.url = argv[++i];
    else if (arg === '--out') out.outDir = path.resolve(argv[++i]);
    else if (arg === '--help' || arg === '-h') out.help = true;
    else throw new Error('Unknown argument: ' + arg);
  }
  if (!out.url) throw new Error('--url requires a value');
  out.url = new URL(out.url).href;
  return out;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function sameOrigin(requestUrl, pageUrl) {
  try {
    return new URL(requestUrl).origin === new URL(pageUrl).origin;
  } catch {
    return false;
  }
}

function inViewport(target, viewport) {
  return Boolean(
    target &&
      target.x > 2 &&
      target.y > 2 &&
      target.x < viewport.width - 2 &&
      target.y < viewport.height - 2
  );
}

async function inspect(page) {
  return page.evaluate(() => {
    if (!window.__atelier || typeof window.__atelier.inspect !== 'function') {
      throw new Error('window.__atelier.inspect is missing');
    }
    return window.__atelier.inspect();
  });
}

async function collectLoadMetrics(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource').map((entry) => ({
      name: entry.name,
      initiatorType: entry.initiatorType,
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      decodedBodySize: entry.decodedBodySize,
      duration: entry.duration,
    }));
    const encodedBodySize = resources.reduce((sum, item) => sum + (item.encodedBodySize || 0), 0);
    const transferSize = resources.reduce((sum, item) => sum + (item.transferSize || 0), 0);
    return {
      navigation: nav
        ? {
            type: nav.type,
            duration: nav.duration,
            domContentLoaded: nav.domContentLoadedEventEnd,
            loadEvent: nav.loadEventEnd,
            transferSize: nav.transferSize,
            encodedBodySize: nav.encodedBodySize,
          }
        : null,
      resourceCount: resources.length,
      encodedBodySize,
      transferSize,
      resources,
    };
  });
}

async function measureFrames(page, sampleCount) {
  return page.evaluate((count) => {
    return new Promise((resolve) => {
      const stamps = [];
      function loop(now) {
        stamps.push(now);
        if (stamps.length < count) requestAnimationFrame(loop);
        else {
          const deltas = stamps.slice(1).map((value, index) => value - stamps[index]).sort((a, b) => a - b);
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
          const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
          resolve({
            samples: deltas.length,
            medianMs: deltas[Math.floor(deltas.length / 2)] ?? null,
            p95Ms: deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] ?? null,
            maxMs: deltas[deltas.length - 1] ?? null,
            fpsMedian: deltas.length ? 1000 / deltas[Math.floor(deltas.length / 2)] : null,
            gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
          });
        }
      }
      requestAnimationFrame(loop);
    });
  }, sampleCount);
}

async function waitReady(page) {
  await page.waitForFunction(
    () =>
      window.__atelier &&
      typeof window.__atelier.inspect === 'function' &&
      document.querySelector('#atelier canvas, canvas') &&
      (!document.querySelector('#loading') || document.querySelector('#loading').hidden),
    null,
    { timeout: 20000 }
  );
}

async function waitView(page, view) {
  await page.waitForFunction(
    (expected) => {
      const state = window.__atelier && window.__atelier.inspect();
      return state && state.view === expected && !state.transition;
    },
    view,
    { timeout: 10000 }
  );
}

function createInput(page, context, viewport) {
  const click = async (x, y) => {
    if (viewport.mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const tapSelector = async (selector) => {
    const locator = page.locator(selector);
    await locator.waitFor({ state: 'visible', timeout: 4000 });
    if (viewport.mobile) await locator.tap();
    else await locator.click();
  };
  let cdp = null;
  const ensureCdp = async () => {
    if (!cdp) cdp = await context.newCDPSession(page);
    return cdp;
  };
  const pointer = {
    async down(x, y) {
      if (viewport.mobile) {
        const session = await ensureCdp();
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
      }
    },
    async move(x, y) {
      if (viewport.mobile) {
        const session = await ensureCdp();
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      } else {
        await page.mouse.move(x, y);
      }
    },
    async up() {
      if (viewport.mobile) {
        const session = await ensureCdp();
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.up();
      }
    },
    async drag(from, to, steps) {
      if (viewport.mobile) {
        await pointer.down(from.x, from.y);
        for (let i = 1; i <= steps; i += 1) {
          await pointer.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
        }
        await pointer.up();
      } else {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps });
        await page.mouse.up();
      }
    },
  };
  return { click, tapSelector, pointer };
}

async function clickSceneTarget(page, input, viewport, kind, expectedView) {
  const before = await inspect(page);
  const candidates = (before.targets || []).filter((target) => target.kind === kind && inViewport(target, viewport));
  const attempts = [];
  for (const target of candidates) {
    await input.click(target.x, target.y);
    const after = await inspect(page);
    attempts.push({ target, view: after.view, transition: after.transition });
    if (after.transition || after.view !== expectedView) return { ok: true, target, attempts, via: 'scene-object' };
    const doc = await page.locator('.school-ui[data-doc]').count();
    if (kind === 'program' || kind === 'contacts') {
      if (doc && (await page.locator('.school-ui').getAttribute('data-doc')) === kind) {
        return { ok: true, target, attempts, via: 'scene-object' };
      }
    }
  }
  return { ok: false, attempts, via: null };
}

async function coverBoard(page, input, corners, phase) {
  const [a, b] = corners;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rows = 19;
  await input.pointer.down(a.x + 1, a.y + 1);
  for (let j = 0; j <= rows; j += 1) {
    const y = a.y + dy * (j / rows);
    for (let i = 0; i <= 7; i += 1) {
      const x = j % 2 ? b.x - dx * (i / 7) : a.x + dx * (i / 7);
      await input.pointer.move(x, y);
    }
    const state = await inspect(page);
    if (state.art.phase !== phase) break;
  }
  await input.pointer.up();
}

async function runViewport(browser, options, viewport, report) {
  const label = viewport.id;
  const shot = (name) => page.screenshot({ path: path.join(options.outDir, label + '-' + name + '.png'), timeout: 15000 });
  const checks = [];
  const notes = [];
  const errors = [];
  const failures = [];
  const blocked = [];
  const record = (id, ok, evidence) => {
    checks.push({ id, ok, evidence });
    if (!ok) throw new Error(label + ' ' + id + ': ' + JSON.stringify(evidence));
  };

  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    hasTouch: viewport.mobile,
    isMobile: viewport.mobile,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('favicon')) {
      failures.push({ status: response.status(), url: response.url() });
    }
  });
  await context.route('**/*', (route) => {
    const requestUrl = route.request().url();
    if (
      requestUrl.startsWith('data:') ||
      requestUrl.startsWith('blob:') ||
      sameOrigin(requestUrl, options.url)
    ) {
      return route.continue();
    }
    blocked.push(requestUrl);
    return route.abort();
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  const input = createInput(page, context, viewport);
  const coldStarted = Date.now();
  await page.goto(options.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await waitReady(page);
  const coldReadyMs = Date.now() - coldStarted;
  const loadAtReady = await collectLoadMetrics(page);
  const identity = await page.evaluate(() => ({
    title: document.title,
    script: document.querySelector('script[src]')?.getAttribute('src') || null,
    canvas: Boolean(document.querySelector('canvas')),
  }));

  const first = await inspect(page);
  record('ready-entry', first.view === 'entry' && first.transition == null, {
    view: first.view,
    transition: first.transition,
    identity,
  });

  await page.waitForTimeout(900);
  const idle = await inspect(page);
  record('idle-no-auto-transition', idle.view === 'entry' && idle.transition == null, {
    view: idle.view,
    transition: idle.transition,
  });
  record('entry-gaze-locked-idle', JSON.stringify(idle.camera) === JSON.stringify(first.camera) && JSON.stringify(idle.cameraAngle) === JSON.stringify(first.cameraAngle), {
    before: { camera: first.camera, cameraAngle: first.cameraAngle },
    after: { camera: idle.camera, cameraAngle: idle.cameraAngle },
  });

  await input.pointer.drag(
    { x: viewport.width * 0.35, y: viewport.height * 0.42 },
    { x: viewport.width * 0.62, y: viewport.height * 0.55 },
    10
  );
  await page.locator('canvas').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(250);
  const afterLookAttempt = await inspect(page);
  record(
    'entry-gaze-locked-until-click',
    afterLookAttempt.view === 'entry' &&
      afterLookAttempt.transition == null &&
      JSON.stringify(afterLookAttempt.camera) === JSON.stringify(first.camera) &&
      JSON.stringify(afterLookAttempt.cameraAngle) === JSON.stringify(first.cameraAngle),
    {
      view: afterLookAttempt.view,
      transition: afterLookAttempt.transition,
      camera: afterLookAttempt.camera,
      cameraAngle: afterLookAttempt.cameraAngle,
    }
  );

  const emptyPoint = { x: 18, y: 18 };
  const emptyHitsTarget = (afterLookAttempt.targets || []).some(
    (target) => Math.hypot(target.x - emptyPoint.x, target.y - emptyPoint.y) < 36
  );
  if (!emptyHitsTarget) {
    await input.click(emptyPoint.x, emptyPoint.y);
    await page.waitForTimeout(200);
    const afterEmpty = await inspect(page);
    record('transition-requires-action', afterEmpty.view === 'entry' && afterEmpty.transition == null, {
      click: emptyPoint,
      view: afterEmpty.view,
      transition: afterEmpty.transition,
    });
  } else {
    notes.push('Empty-corner click skipped: a scene target occupies the sample point.');
  }

  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await shot('entry');

  const framesEntry = await measureFrames(page, 48);
  record('frame-time-entry-measured', Number.isFinite(framesEntry.medianMs) && framesEntry.samples > 0, framesEntry);

  const enterHit = await clickSceneTarget(page, input, viewport, 'enter', 'entry');
  record('enter-by-scene-click', enterHit.ok, enterHit);
  const duringEnter = await inspect(page);
  record('transition-only-after-action', duringEnter.transition === 'desk' || duringEnter.view === 'desk', {
    view: duringEnter.view,
    transition: duringEnter.transition,
    target: enterHit.target,
  });
  await waitView(page, 'desk');
  await shot('desk');
  const desk = await inspect(page);
  record('arrived-desk', desk.view === 'desk' && desk.transition == null, { view: desk.view, camera: desk.camera });

  if (!viewport.mobile) {
    const beforeGaze = await inspect(page);
    await input.pointer.drag({ x: 820, y: 390 }, { x: 898, y: 407 }, 8);
    await page.waitForTimeout(350);
    const afterGaze = await inspect(page);
    record('desk-camera-moves-on-drag', JSON.stringify(afterGaze.cameraAngle) !== JSON.stringify(beforeGaze.cameraAngle), {
      before: beforeGaze.cameraAngle,
      after: afterGaze.cameraAngle,
    });
    await input.pointer.drag({ x: 898, y: 407 }, { x: 820, y: 390 }, 8);
    await page.waitForTimeout(450);
  } else {
    notes.push('Desktop drag-look at the desk was not repeated as a required mobile camera assertion.');
  }

  const framesDesk = await measureFrames(page, 48);
  record('frame-time-desk-measured', Number.isFinite(framesDesk.medianMs) && framesDesk.samples > 0, framesDesk);

  const documents = [];
  for (const [kind, buttonName, heading] of [
    ['program', 'Программа', 'Программа студии'],
    ['contacts', 'Контакты', 'Контакты'],
  ]) {
    const objectHit = await clickSceneTarget(page, input, viewport, kind, 'desk');
    let via = objectHit.ok ? 'scene-object' : null;
    if (!objectHit.ok) {
      const button = page.getByRole('button', { name: buttonName, exact: true });
      if (await button.count()) {
        if (viewport.mobile) await button.tap();
        else await button.click();
        via = 'visible-ui-button';
      }
    }
    await page.waitForSelector('.school-ui[data-doc="' + kind + '"]', { timeout: 3500 });
    const dialog = page.locator('.school-ui__doc--' + kind);
    const headingText = (await dialog.locator('h2').innerText()).trim();
    const visible = await dialog.isVisible();
    record('document-' + kind, visible && headingText === heading, {
      via,
      objectHit,
      headingText,
      visible,
    });
    await shot('doc-' + kind);
    const close = page.getByRole('button', { name: 'Закрыть' });
    if (viewport.mobile) await close.tap();
    else await close.click();
    await page.waitForFunction(() => !document.querySelector('.school-ui[data-doc]'), null, { timeout: 3000 });
    documents.push({ kind, via, headingText });
  }

  const tabletHit = await clickSceneTarget(page, input, viewport, 'tablet', 'desk');
  record('tablet-by-scene-click', tabletHit.ok, tabletHit);
  await waitView(page, 'tablet');
  const blank = await inspect(page);
  record(
    'drawing-starts-blank-outline',
    blank.art.phase === 'outline' && blank.art.line === 0 && blank.art.color === 0,
    blank.art
  );
  assert(blank.artCorners, 'tablet artCorners missing');
  const [cornerA, cornerB] = blank.artCorners;
  record(
    'art-board-in-viewport',
    cornerA.x > 2 && cornerA.y > 2 && cornerB.x < viewport.width - 2 && cornerB.y < viewport.height - 2,
    { artCorners: blank.artCorners, viewport }
  );
  await shot('blank');

  const cx = (cornerA.x + cornerB.x) / 2;
  const cy = (cornerA.y + cornerB.y) / 2;
  await input.pointer.down(cx - 18, cy);
  for (let i = 1; i <= 7; i += 1) await input.pointer.move(cx - 18 + 5 * i, cy + i * 0.4);
  const early = await inspect(page);
  record(
    'outline-before-color-early-stroke',
    early.art.phase === 'outline' && early.art.line > 0 && early.art.color === 0,
    early.art
  );
  record(
    'stylus-contact',
    Boolean(early.tip) &&
      Math.abs(early.tip.planeGap) < 0.0005 &&
      early.tip.uv.every((value) => value > 0 && value < 1),
    early.tip
  );
  await shot('early-ink');
  await input.pointer.up();

  await coverBoard(page, input, blank.artCorners, 'outline');
  await page.waitForTimeout(420);
  const outline = await inspect(page);
  record(
    'full-outline-before-color',
    outline.art.phase === 'color' && outline.art.line === 1 && outline.art.color === 0,
    outline.art
  );
  await shot('outline');

  await coverBoard(page, input, outline.artCorners || blank.artCorners, 'color');
  await page.waitForFunction(
    () => {
      const art = window.__atelier.inspect().art;
      return art.phase === 'ready' && art.color === 1 && art.motion > 0.85;
    },
    null,
    { timeout: 5000 }
  );
  const colored = await inspect(page);
  record(
    'color-then-animation',
    colored.art.phase === 'ready' && colored.art.color === 1 && colored.art.motion > 0.85,
    colored.art
  );
  await shot('color');
  if(Array.isArray(colored.artQuad)&&colored.artQuad.length===4) {
    fs.writeFileSync(path.join(options.outDir,label+'-artquad.json'),JSON.stringify({
      note:'Actual production camera projection, TL/TR/BR/BL. Used only for independent screenshot-to-original comparison.',
      cssViewport:viewport,quad:colored.artQuad
    },null,2));
  }

  // Capture real LCD pixels at two instants, independently of internal phase and shader state.
  const quad=colored.artQuad||[],xs=quad.map(p=>p.x),ys=quad.map(p=>p.y);
  const clip=quad.length===4?{x:Math.ceil(Math.min(...xs))+3,y:Math.ceil(Math.min(...ys))+3,width:Math.floor(Math.max(...xs)-Math.min(...xs))-6,height:Math.floor(Math.max(...ys)-Math.min(...ys))-6}:null;
  const shotMotion=async tag=>{if(clip)await page.screenshot({path:path.join(options.outDir,label+'-'+tag+'.png'),clip})};
  await shotMotion('motion-a');await page.waitForTimeout(730);await shotMotion('motion-b');
  const framesTablet = await measureFrames(page, 72);
  record('frame-time-tablet-measured', Number.isFinite(framesTablet.medianMs) && framesTablet.samples > 0, framesTablet);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(220);
  const reduced = await inspect(page);
  record('reduced-motion-stops-animation', reduced.art.motion === 0, reduced.art);
  await shotMotion('still-a');await page.waitForTimeout(730);await shotMotion('still-b');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  if (!viewport.mobile) {
    await page.locator('canvas').focus();
    await page.keyboard.press('r');
  } else {
    await input.tapSelector('[data-action="resetDrawing"]');
  }
  const reset = await inspect(page);
  record(
    'reset-clears-drawing',
    reset.art.phase === 'outline' && reset.art.line === 0 && reset.art.color === 0,
    reset.art
  );
  await shot('reset');

  const resetCorners = reset.artCorners || blank.artCorners;
  const rx = (resetCorners[0].x + resetCorners[1].x) / 2;
  const ry = (resetCorners[0].y + resetCorners[1].y) / 2;
  await input.pointer.down(rx - 16, ry);
  for (let i = 1; i <= 6; i += 1) await input.pointer.move(rx - 16 + 5 * i, ry);
  await input.pointer.up();
  const repeated = await inspect(page);
  record(
    'repeat-drawing-after-reset',
    repeated.art.phase === 'outline' && repeated.art.line > 0 && repeated.art.color === 0,
    repeated.art
  );
  await shot('repeat');

  const lookUp = page.locator('[data-action="lookUp"]');
  if (await lookUp.isVisible()) {
    if (viewport.mobile) await lookUp.tap();
    else await lookUp.click();
    await waitView(page, 'desk');
    const back = await inspect(page);
    record('return-tablet-to-desk', back.view === 'desk', { view: back.view });
  } else {
    notes.push('Return control [data-action=lookUp] was not visible after drawing.');
  }

  const loadAtEnd = await collectLoadMetrics(page);
  record('zero-page-errors', errors.length === 0, errors);
  record('zero-http-failures', failures.length === 0, failures);
  record('zero-external-requests', blocked.length === 0, blocked);
  record('cold-load-measured', coldReadyMs > 0 && loadAtReady.resourceCount > 0, {
    coldReadyMs,
    resources: loadAtReady.resourceCount,
    encodedBodySize: loadAtReady.encodedBodySize,
  });

  const viewportReport = {
    viewport,
    identity,
    coldReadyMs,
    loadAtReady: {
      navigation: loadAtReady.navigation,
      resourceCount: loadAtReady.resourceCount,
      encodedBodySize: loadAtReady.encodedBodySize,
      transferSize: loadAtReady.transferSize,
    },
    loadAtEnd: {
      resourceCount: loadAtEnd.resourceCount,
      encodedBodySize: loadAtEnd.encodedBodySize,
      transferSize: loadAtEnd.transferSize,
      resources: loadAtEnd.resources,
    },
    frames: { entry: framesEntry, desk: framesDesk, tablet: framesTablet },
    documents,
    checks,
    notes,
    errors,
    failures,
    blocked,
    artisticAcceptance: 'not-evaluated',
  };
  fs.writeFileSync(path.join(options.outDir, label + '.json'), JSON.stringify(viewportReport, null, 2));
  await context.close();
  report.viewports[label] = viewportReport;
}

(async () => {
  const options = parseArgs(process.argv);
  if (options.help) {
    console.log('Usage: node studio/director/qa-browser.cjs --url <url> --out <dir>');
    return;
  }
  fs.mkdirSync(options.outDir, { recursive: true });
  const report = {
    startedAt: new Date().toISOString(),
    url: options.url,
    outDir: options.outDir,
    playwright: PLAYWRIGHT_MODULE,
    chromium: CHROMIUM_PATH,
    headless: true,
    userProfile: false,
    artisticAcceptance: 'not-evaluated',
    g3Parity: 'not-run',
    physicalPhone: 'not-run',
    viewports: {},
    unchecked: [
      'Artistic composition, materials, city and lighting: screenshots are diagnostic only.',
      'G3 paired Blender/browser frames: not part of this run.',
      'Physical phone hardware: 390x844 is Playwright emulation.',
      'New project URL: reserved for a later run via --url/--out.',
    ],
  };

  assert.equal(fs.existsSync(CHROMIUM_PATH), true, 'headless Chromium path missing');
  const browser = await chromium.launch({
    executablePath: CHROMIUM_PATH,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const viewport of VIEWPORTS) {
      await runViewport(browser, options, viewport, report);
    }
    report.finishedAt = new Date().toISOString();
    report.functional = 'PASS';
    fs.writeFileSync(path.join(options.outDir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ functional: report.functional, url: report.url, outDir: report.outDir }, null, 2));
  } catch (error) {
    report.finishedAt = new Date().toISOString();
    report.functional = 'FAIL';
    report.error = String(error && error.stack ? error.stack : error);
    fs.writeFileSync(path.join(options.outDir, 'report.json'), JSON.stringify(report, null, 2));
    console.error(report.error);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
