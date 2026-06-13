let state = null;
let tickHandle = null;

function normalizeDomain(input) {
  let d = (input || '').trim().toLowerCase();
  if (!d) return null;
  d = d.replace(/^https?:\/\//, '');
  d = d.split('/')[0].split('?')[0].split('#')[0];
  d = d.replace(/^www\./, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return null;
  return d;
}

function fmtCountdown(ms) {
  if (ms <= 0) return '0:00';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtElapsed(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

async function send(type, payload) {
  return chrome.runtime.sendMessage({ type, payload });
}

async function load() {
  state = await send('getState');
  render();
}

function render() {
  if (tickHandle) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
  const root = document.getElementById('app');
  root.innerHTML = '';
  if (state.activeSession) {
    renderActive(root);
  } else {
    renderIdle(root);
  }
  renderFooter(root);
}

function renderIdle(root) {
  const { settings } = state;
  root.insertAdjacentHTML('beforeend', `
    <h1>Study Time</h1>

    <div class="section">
      <div class="section-label">Mode</div>
      <div class="mode-tabs">
        <button class="mode-tab ${settings.mode === 'timed' ? 'active' : ''}" data-mode="timed">Timed</button>
        <button class="mode-tab ${settings.mode === 'manual' ? 'active' : ''}" data-mode="manual">Manual</button>
      </div>
    </div>

    ${settings.mode === 'timed' ? `
      <div class="section">
        <div class="section-label">Duration (minutes)</div>
        <div class="row" style="margin-bottom: 0">
          <input type="number" id="duration" min="1" max="1440" value="${settings.defaultDurationMin}">
        </div>
      </div>
    ` : ''}

    <div class="section">
      <div class="section-label">Allowed sites</div>
      <ul class="whitelist" id="whitelist"></ul>
      <div class="row" style="margin-top: 8px; margin-bottom: 6px">
        <input type="text" id="domain-input" placeholder="e.g. wikipedia.org">
        <button class="btn-secondary" id="add-domain">Add</button>
      </div>
      <div class="row" style="margin-bottom: 0">
        <button class="btn-secondary" id="add-current" style="flex: 1">+ Add current site</button>
      </div>
    </div>

    <button class="btn-primary" id="start">Start session</button>
  `);

  renderWhitelist(false);

  root.querySelectorAll('.mode-tab').forEach(b => {
    b.addEventListener('click', async () => {
      const mode = b.dataset.mode;
      await send('updateSettings', { mode });
      await load();
    });
  });

  if (settings.mode === 'timed') {
    const dur = document.getElementById('duration');
    dur.addEventListener('change', async () => {
      const val = Math.max(1, Math.min(1440, parseInt(dur.value) || 60));
      dur.value = val;
      await send('updateSettings', { defaultDurationMin: val });
      state.settings.defaultDurationMin = val;
    });
  }

  document.getElementById('add-domain').addEventListener('click', addDomainFromInput);
  document.getElementById('domain-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') addDomainFromInput();
  });
  document.getElementById('add-current').addEventListener('click', addCurrentSite);

  document.getElementById('start').addEventListener('click', async () => {
    const mode = state.settings.mode;
    const durationMin = mode === 'timed'
      ? Math.max(1, parseInt(document.getElementById('duration').value) || 60)
      : null;
    await send('startSession', { mode, durationMin });
    await load();
  });
}

function renderActive(root) {
  const { activeSession } = state;
  const isTimed = activeSession.mode === 'timed';
  root.insertAdjacentHTML('beforeend', `
    <h1>Study Time</h1>

    <div class="status">
      <div class="countdown" id="countdown">--:--</div>
      <div class="label" id="status-label">${isTimed ? 'Time remaining' : 'Session active'}</div>
    </div>

    <div class="section">
      <div class="section-label">Allowed sites</div>
      <ul class="whitelist" id="whitelist"></ul>
      <div class="lock-note">Adding new sites is locked during a session. You can still remove sites.</div>
    </div>

    <button class="btn-danger" id="end">End session</button>
  `);

  renderWhitelist(true);

  document.getElementById('end').addEventListener('click', async () => {
    await send('endSession');
    await load();
  });

  tick();
  tickHandle = setInterval(tick, 1000);
}

function tick() {
  if (!state.activeSession) return;
  const el = document.getElementById('countdown');
  const label = document.getElementById('status-label');
  if (!el) return;
  if (state.activeSession.mode === 'timed') {
    const ms = state.activeSession.endsAt - Date.now();
    if (ms <= 0) {
      load();
      return;
    }
    el.textContent = fmtCountdown(ms);
    label.textContent = 'Time remaining';
  } else {
    const ms = Date.now() - state.activeSession.startedAt;
    el.textContent = fmtElapsed(ms);
    label.textContent = 'Elapsed';
  }
}

function renderWhitelist(sessionActive) {
  const ul = document.getElementById('whitelist');
  ul.innerHTML = '';
  state.settings.whitelist.forEach(d => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${d}</span><button class="remove" title="Remove">×</button>`;
    li.querySelector('.remove').addEventListener('click', async () => {
      const next = state.settings.whitelist.filter(x => x !== d);
      await send('updateSettings', { whitelist: next });
      state.settings.whitelist = next;
      renderWhitelist(sessionActive);
    });
    ul.appendChild(li);
  });
}

async function addDomainFromInput() {
  if (state.activeSession) return;
  const input = document.getElementById('domain-input');
  const d = normalizeDomain(input.value);
  if (!d) {
    input.style.borderColor = '#dc2626';
    return;
  }
  if (state.settings.whitelist.includes(d)) {
    input.value = '';
    return;
  }
  const next = [...state.settings.whitelist, d].sort();
  await send('updateSettings', { whitelist: next });
  state.settings.whitelist = next;
  input.value = '';
  input.style.borderColor = '';
  renderWhitelist(false);
}

async function addCurrentSite() {
  if (state.activeSession) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url) return;
  let host;
  try {
    host = new URL(tab.url).hostname;
  } catch {
    return;
  }
  const d = normalizeDomain(host);
  if (!d) return;
  if (state.settings.whitelist.includes(d)) return;
  const next = [...state.settings.whitelist, d].sort();
  await send('updateSettings', { whitelist: next });
  state.settings.whitelist = next;
  renderWhitelist(false);
}

function renderFooter(root) {
  root.insertAdjacentHTML('beforeend', `
    <div class="footer">
      <a href="#" id="history-link">View history</a>
    </div>
  `);
  document.getElementById('history-link').addEventListener('click', e => {
    e.preventDefault();
    chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
  });
}

load();
