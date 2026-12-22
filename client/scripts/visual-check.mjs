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
    performance: argv.includes('--performance'),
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

// Opt-in production scroll benchmark. Frame intervals measure browser scheduling,
// not hardware presentation or battery consumption.
async function measureMobileScroll(client, args, setViewport) {
  await setViewport(390, 844, true);
  await client.navigate(args.url);
  await client.waitFor("document.body.innerText.includes('Hourly timeline')", 30000);
  for (const view of ['Forecast', 'Intelligence']) {
    if (view === 'Intelligence') {
      await client.eval("document.querySelector('[data-tab=Intelligence]').click()");
      await client.waitFor("document.body.innerText.includes('Regional vulnerability')", 20000);
    }
    await new Promise(resolve => setTimeout(resolve, 2200));
    const metrics = await client.eval(`(async () => {
      const frames = [];
      const tasks = [];
      const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()));
      observer.observe({type: 'longtask'});
      const start = performance.now();
      let last = start;
      await new Promise(resolve => requestAnimationFrame(function tick(now) {
        if (last !== start) frames.push(now - last);
        last = now;
        const progress = Math.min((now - start) / 4000, 1);
        const top = (document.documentElement.scrollHeight - innerHeight) * Math.sin(Math.PI * progress);
        scrollTo({top, behavior: 'instant'});
        if (progress < 1) requestAnimationFrame(tick);
        else resolve();
      }));
      observer.disconnect();
      return {
        fps: Number((frames.length * 1000 / frames.reduce((a, b) => a + b, 0)).toFixed(1)),
        p95Ms: Number(frames.sort((a,b) => a-b)[Math.floor(frames.length * .95)].toFixed(1)),
        over24ms: frames.filter(f => f > 24).length,
        longTasks: tasks.length,
        displacementFilters: document.querySelectorAll('feDisplacementMap').length,
        activeIcons: [...document.querySelectorAll('.animated-weather-icon')].filter(s => !s.animationsPaused()).length,
      };
    })()`);
    console.log(view, metrics);
    if (metrics.displacementFilters) throw new Error('Mobile glass displacement still active');
  }
  if (client.exceptions.length) throw new Error(client.exceptions.join(' '));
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
        deviceScaleFactor: args.performance ? 2 : 1,
        mobile,
      });
    };

    if (args.performance) {
      await measureMobileScroll(client, args, setViewport);
      return;
    }

    const checks = [];
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const click = async selector => {
      const target = 'document.querySelector(' + JSON.stringify(selector) + ')';
      await client.waitFor(target);
      await client.eval(target + '.click()');
    };
    const capture = async name => {
      await pause(500);
      const overflow = await client.eval('document.documentElement.scrollWidth - innerWidth');
      if (overflow > 1) throw new Error(name + ' horizontal overflow ' + overflow);
      await client.screenshot(path.join(args.out, name + '.png'));
      checks.push(name);
    };

    await setViewport(1440, 900);
    await client.navigate(args.url);
    await client.waitFor("document.body.innerText.includes('Hourly timeline')", 60000);
    await capture('forecast');
    await click('[aria-label="Saved locations"]');
    await client.waitFor("document.querySelector('main h1')?.innerText.includes('Saved locations')");
    if (await client.eval("!!document.querySelector('[role=combobox], [role=dialog]')")) throw new Error('Saved should be a standalone page');
    await click('[aria-label="Save current location"]');
    await capture('saved');
    await click('.sg-nav button:nth-child(2)');
    await click('[role=combobox]');
    await client.eval("document.querySelector('[role=combobox]').focus()");
    await client.send('Input.insertText', { text: 'Chennai' });
    await client.waitFor("document.querySelector('[role=option]')?.innerText.includes('Chennai')");
    await click('[role=option]');
    await client.waitFor("document.querySelector('main')?.innerText.includes('Chennai')");
    await click('[aria-label="Saved locations"]');
    await click('[aria-label="Save current location"]');
    await client.waitFor("document.querySelector('[aria-label=\"Open forecast for Chennai\"]')");
    await click('.sg-nav button:nth-child(3)');
    await client.waitFor("document.querySelector('[aria-label=\"Weather overlay layer\"]')");
    await capture('map');
    await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await setViewport(390,844,true);
    await click('[data-tab="Intelligence"]');
    await client.waitFor("document.body.innerText.includes('Intelligence dashboard')");
    await client.waitFor("document.body.innerText.includes('Live ML (india-v2)')", 65000);
    const summary = await client.eval(`({
      history: document.querySelector('[aria-label="India weather history"] optgroup')?.children.length,
      source: document.body.innerText.match(/Source: (Node|Python FastAPI)[^\\n]*/)?.[0],
      nav: [...document.querySelectorAll('.nimbus-label')].map(el => el.textContent),
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches
    })`);
    if (!summary.source || summary.history !== 36 || !summary.reduced) throw new Error(JSON.stringify(summary));
    await capture('intelligence-mobile');
    await setViewport(320,700,true);
    await capture('intelligence-small');
    await client.eval("[...document.querySelectorAll('button')].find(b=>b.innerText==='Open simulator').click()");
    await client.waitFor("document.body.innerText.includes('Environmental scenario controls')");
    await capture('simulator-small');
    await click('[data-tab="Settings"]');
    await client.waitFor("document.querySelector('.unit-settings')");
    await capture('settings-small');
    const settings = await client.eval(`({
      searchVisible: document.querySelector('[role=combobox]')?.getBoundingClientRect().width > 0,
      groups: document.querySelectorAll('.unit-row [role=group]').length,
      saved: document.querySelector('main').innerText.includes('Saved locations'),
      animation: getComputedStyle(document.querySelector('main')).animationName
    })`);
    if (settings.searchVisible || settings.groups !== 4 || settings.saved || settings.animation !== 'none') {
      throw new Error(JSON.stringify(settings));
    }
    await click('[data-tab="Saved"]');
    await client.waitFor("document.querySelector('main h1')?.innerText.includes('Saved locations')");
    await capture('saved-small');
    await click('[aria-label="Open forecast for New Delhi"]');
    await client.waitFor("document.querySelector('[role=combobox]') && document.body.innerText.includes('Hourly timeline')");
    await client.waitFor("document.querySelector('main')?.innerText.includes('New Delhi')");
    if (client.exceptions.length) throw new Error(client.exceptions.join(' '));
    console.log(JSON.stringify({checks, summary, out:args.out, consoleErrors:client.consoleErrors.length}));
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
