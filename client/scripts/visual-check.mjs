import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function parseArgs(argv) {
  const args = {
    url: 'http://localhost:5173',
    out: path.join(os.tmpdir(), 'skyguard-visual-regression'),
    port: 9229,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--url' && argv[i + 1]) args.url = argv[++i];
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--port' && argv[i + 1]) args.port = Number(argv[++i]);
  }
  return args;
}

async function findBrowserBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next
    }
  }
  throw new Error('No Chromium/Chrome/Edge binary found for headless visual check.');
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server starting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for app server at ${url}`);
}

async function waitForDebugEndpoint(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for Chrome DevTools endpoint on port ${port}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.exceptions = [];
    this.consoleErrors = [];
    this.pausedRequests = [];
    this.onRequestPaused = null;
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(msg.params?.exceptionDetails?.text || 'Runtime exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        this.consoleErrors.push(text);
      } else if (msg.method === 'Fetch.requestPaused') {
        if (this.onRequestPaused) {
          this.onRequestPaused(msg.params);
        } else {
          this.pausedRequests.push(msg.params.requestId);
        }
      }
    });
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Emulation.setGeolocationOverride', {
      latitude: 28.6139,
      longitude: 77.209,
      accuracy: 50,
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Evaluation failed');
    }
    return res.result?.value;
  }

  async navigate(url) {
    await this.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 1400));
  }

  async waitFor(predicateExpr, timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.eval(`Boolean(${predicateExpr})`);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 250));
    }
    const diag = await this.eval(`({
      hasHero: Boolean(document.querySelector('.hero-card')),
      hasSkeleton: Boolean(document.querySelector('[aria-busy="true"][aria-label="Loading weather dashboard"]')),
      hasDialog: Boolean(document.querySelector('[role="dialog"]')),
      hasExploreSection: Boolean(document.querySelector('section[aria-label="Explore weather and hazard map"]')),
      hasExploreCanvas: Boolean(document.querySelector('section[aria-label="Explore weather and hazard map"] canvas')),
      exploreBtnPressed: document.querySelector('[aria-label="Explore map view"]')?.getAttribute('aria-pressed'),
      statusText: document.querySelector('[role="status"]')?.textContent || null,
      bodySnippet: document.body?.innerText?.slice(0, 300) || ''
    })`).catch((e) => ({ diagError: e.message }));
    throw new Error(
      `Timed out waiting for condition: ${predicateExpr}\nDiag: ${JSON.stringify(diag)}\nExceptions: ${JSON.stringify(this.exceptions)}\nConsoleErrors: ${JSON.stringify(this.consoleErrors)}`
    );
  }

  async screenshot(filePath) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(filePath, Buffer.from(data, 'base64'));
  }

  close() {
    this.ws.close();
  }
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  await fs.mkdir(args.out, { recursive: true });
  await waitForServer(args.url);

  const browserBin = await findBrowserBinary();
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'skyguard-cdp-'));

  const chrome = spawn(
    browserBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${args.port}`,
      `--user-data-dir=${profileDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  let client;
  try {
    const wsUrl = await waitForDebugEndpoint(args.port);
    client = new CDPClient(wsUrl);
    await client.connect();

    const setViewport = async (width, height, mobile = false) => {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile,
      });
    };

    // 0. Skeleton Loading State (hold initial /api/weather request briefly)
    await setViewport(1440, 900, false);
    await client.send('Fetch.enable', {
      patterns: [{ urlPattern: '*/api/weather*' }],
    });
    await client.send('Page.navigate', { url: args.url });
    await client.waitFor(`document.querySelector('[aria-busy="true"][aria-label="Loading weather dashboard"]')`);
    const skeletonCheck = await client.eval(`({
      hasBusyWrapper: Boolean(document.querySelector('[aria-busy="true"][aria-label="Loading weather dashboard"]')),
      skeletonCount: document.querySelectorAll('.skeleton-line').length
    })`);
    if (skeletonCheck.skeletonCount < 10) {
      throw new Error(`Expected >= 10 .skeleton-line elements, got ${skeletonCheck.skeletonCount}`);
    }
    await client.screenshot(path.join(args.out, 'skeleton-loading.png'));
    for (const requestId of client.pausedRequests.splice(0)) {
      await client.send('Fetch.continueRequest', { requestId }).catch(() => {});
    }
    await client.send('Fetch.disable');
    await client.waitFor(`document.querySelector('.hero-card') && document.querySelector('.temp-display')`);

    // 1. Desktop Light Mode
    await client.eval(`localStorage.setItem('skyguard_theme', '"light"')`);
    await client.navigate(args.url);
    await client.waitFor(`document.querySelector('.hero-card') && document.querySelector('.temp-display')`);
    await new Promise((r) => setTimeout(r, 500));
    const lightCheck = await client.eval(`({
      theme: document.documentElement.getAttribute('data-theme'),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      temp: document.querySelector('.temp-display')?.textContent
    })`);
    if (lightCheck.theme !== 'light') throw new Error(`Expected light theme, got ${lightCheck.theme}`);
    if (lightCheck.overflow > 1) throw new Error(`Desktop light horizontal overflow: ${lightCheck.overflow}px`);
    await client.screenshot(path.join(args.out, 'desktop-light.png'));

    // 2. Desktop Dark Mode
    await client.eval(`localStorage.setItem('skyguard_theme', '"dark"')`);
    await client.navigate(args.url);
    await client.waitFor(`document.querySelector('.hero-card') && document.querySelector('.temp-display')`);
    await new Promise((r) => setTimeout(r, 500));
    const darkCheck = await client.eval(`({
      theme: document.documentElement.getAttribute('data-theme'),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    })`);
    if (darkCheck.theme !== 'dark') throw new Error(`Expected dark theme, got ${darkCheck.theme}`);
    if (darkCheck.overflow > 1) throw new Error(`Desktop dark horizontal overflow: ${darkCheck.overflow}px`);
    await client.screenshot(path.join(args.out, 'desktop-dark.png'));

    // 2b. Verify Hourly Scrubber, Saved Locations Drawer, and Pull-Release Refresh
    await client.eval(`document.querySelectorAll('[role="listbox"] button[role="option"]')[2]?.click()`);
    await client.waitFor(`document.querySelector('.hero-card')?.textContent?.includes('Back to live')`);

    // Simulate mouse pull-and-release refresh from top of dashboard
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 120, button: 'left', clickCount: 1 });
    for (const y of [160, 210, 270, 320]) {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y, button: 'left' });
      await new Promise((r) => setTimeout(r, 30));
    }
    const pullState = await client.eval(`({
      status: document.querySelector('.pressure-pull-layer')?.getAttribute('data-status') || '',
      mode: document.querySelector('.pressure-pull-layer')?.getAttribute('data-mode') || '',
      caption: document.querySelector('.pressure-pull-caption')?.textContent || ''
    })`);
    if (pullState.status !== 'locked') {
      throw new Error(`Expected pressure pull lock-in state, got ${JSON.stringify(pullState)}`);
    }
    await client.screenshot(path.join(args.out, 'pull-locked.png'));
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 320, button: 'left', clickCount: 1 });
    await client.waitFor(`!document.querySelector('.hero-card')?.textContent?.includes('Back to live')`);
    await client.waitFor(`(() => { const t = document.querySelector('.pressure-pull-caption')?.textContent || ''; return t.includes('Refreshing local conditions') || t.includes('Local conditions updated'); })()`);
    const pullRefreshCheck = { pullState, settled: true };

    // 2c. Verify Weather Change Briefs on meaningful refresh change + Escape dismissal
    await client.waitFor(
      `!document.querySelector('.pressure-pull-layer') && !document.querySelector('[aria-label="Refresh forecast"]')?.disabled`,
      12000
    );
    client.onRequestPaused = async ({ requestId, request }) => {
      try {
        const liveRes = await fetch(request.url);
        const payload = await liveRes.json();
        if (payload?.current) {
          payload.current.temperature_2m = (payload.current.temperature_2m ?? 20) + 4;
          payload.current.weather_code = 2;
        }
        if (payload?.hourly?.time?.length > 4) {
          const baseIdx = Math.max(0, payload.hourly.time.findIndex((t) => new Date(t).getHours() >= new Date().getHours()));
          for (let k = 1; k <= 2; k++) {
            const targetIdx = Math.min(payload.hourly.time.length - 1, baseIdx + k);
            payload.hourly.precipitation_probability[targetIdx] = 75;
            payload.hourly.weather_code[targetIdx] = 80;
          }
          const clearIdx = Math.min(payload.hourly.time.length - 1, baseIdx + 3);
          payload.hourly.precipitation_probability[clearIdx] = 15;
          payload.hourly.weather_code[clearIdx] = 2;
        }
        if (payload?.meta) {
          payload.meta.cachedAt = new Date(Date.now() + 60000).toISOString();
        }
        const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64');
        await client.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'content-type', value: 'application/json' }],
          body,
        });
      } catch {
        await client.send('Fetch.continueRequest', { requestId }).catch(() => {});
      }
    };
    await client.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/weather*' }] });
    await client.eval(`document.querySelector('[aria-label="Refresh forecast"]')?.click()`);
    await client.waitFor(`document.querySelectorAll('.brief-stack .brief-card').length >= 1`);
    await new Promise((r) => setTimeout(r, 300));
    const briefCheck = await client.eval(`({
      count: document.querySelectorAll('.brief-stack .brief-card').length,
      texts: Array.from(document.querySelectorAll('.brief-stack .brief-card')).map((el) => el.textContent?.trim())
    })`);
    await client.screenshot(path.join(args.out, 'weather-briefs.png'));
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await client.waitFor(`document.querySelectorAll('.brief-stack .brief-card').length < ${briefCheck.count}`);
    client.onRequestPaused = null;
    await client.send('Fetch.disable');

    await client.eval(`document.querySelector('[aria-label="Saved locations"]')?.click()`);
    await client.waitFor(`document.querySelector('[role="dialog"][aria-label="Saved locations and preferences"]')`);
    await client.eval(`document.querySelector('[aria-label="Close drawer"]')?.click()`);
    await new Promise((r) => setTimeout(r, 250));

    // 3. Explore Map View
    await client.eval(`document.querySelector('[aria-label="Weather map"]')?.click()`);
    await client.waitFor(`document.querySelector('section[aria-label="Explore weather and hazard map"] canvas')`);
    await new Promise((r) => setTimeout(r, 400));
    await client.screenshot(path.join(args.out, 'explore-dark.png'));
    await client.eval(`document.querySelector('[aria-label="Dashboard view"]')?.click()`);
    await client.waitFor(`document.querySelector('.hero-card')`);

    // 4. Reduced Motion Dark Mode
    await client.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await client.navigate(args.url);
    await client.waitFor(`document.querySelector('.hero-card')`);
    await new Promise((r) => setTimeout(r, 400));
    const reducedCheck = await client.eval(`({
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      webglCanvases: document.querySelectorAll('[aria-hidden="true"] canvas').length
    })`);
    if (!reducedCheck.reduced) throw new Error('prefers-reduced-motion media query did not apply');
    if (reducedCheck.webglCanvases !== 0) {
      throw new Error(`Expected 0 active WebGL canvases in reduced-motion mode, found ${reducedCheck.webglCanvases}`);
    }
    await client.screenshot(path.join(args.out, 'reduced-motion-dark.png'));
    await client.send('Emulation.setEmulatedMedia', { features: [] });

    // 5. Mobile Dark Mode (390x844)
    await setViewport(390, 844, true);
    await client.navigate(args.url);
    await client.waitFor(`document.querySelector('.hero-card')`);
    await new Promise((r) => setTimeout(r, 400));
    const mobileCheck = await client.eval(`({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      hasSectionToggle: Boolean(document.querySelector('.section-toggle-btn'))
    })`);
    if (mobileCheck.overflow > 1) throw new Error(`Mobile horizontal overflow: ${mobileCheck.overflow}px`);
    if (!mobileCheck.hasSectionToggle) throw new Error('Expected mobile collapsible SectionGroup toggles');
    await client.screenshot(path.join(args.out, 'mobile-dark.png'));

    if (client.exceptions.length > 0) {
      throw new Error(`Uncaught runtime exceptions: ${client.exceptions.join('; ')}`);
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          outDir: args.out,
          checks: { skeletonCheck, lightCheck, darkCheck, pullRefreshCheck, briefCheck, reducedCheck, mobileCheck },
          consoleErrors: client.consoleErrors,
        },
        null,
        2
      )
    );
  } finally {
    if (client) client.close();
    chrome.kill();
    await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
