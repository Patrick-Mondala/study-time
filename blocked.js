function getFromUrl() {
  const search = window.location.search;
  const idx = search.indexOf('from=');
  if (idx === -1) return null;
  return search.slice(idx + 5);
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
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function renderFrom() {
  const from = getFromUrl();
  const el = document.getElementById('from');
  if (from) {
    try {
      const u = new URL(from);
      el.innerHTML = `You tried to visit <span class="url">${u.hostname}</span>`;
    } catch {
      el.textContent = '';
    }
  }
}

async function refresh() {
  const state = await chrome.runtime.sendMessage({ type: 'getState' });
  const statusEl = document.getElementById('status');
  const headline = document.getElementById('headline');
  if (!state.activeSession) {
    statusEl.classList.add('ended');
    statusEl.innerHTML = `
      <div class="countdown">Session ended</div>
      <div class="label">You can navigate freely again</div>
    `;
    headline.textContent = 'Study session is over';
    return;
  }
  statusEl.classList.remove('ended');
  if (state.activeSession.mode === 'timed') {
    const ms = state.activeSession.endsAt - Date.now();
    statusEl.innerHTML = `
      <div class="countdown">${fmtCountdown(ms)}</div>
      <div class="label">Time remaining</div>
    `;
  } else {
    const ms = Date.now() - state.activeSession.startedAt;
    statusEl.innerHTML = `
      <div class="countdown">${fmtElapsed(ms)}</div>
      <div class="label">Elapsed (manual mode)</div>
    `;
  }
}

renderFrom();
refresh();
setInterval(refresh, 1000);
