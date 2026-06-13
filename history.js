function fmtDuration(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${totalSec}s`;
}

function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

async function load() {
  const state = await chrome.runtime.sendMessage({ type: 'getState' });
  const log = state.log || [];
  const body = document.getElementById('log-body');
  const empty = document.getElementById('empty');
  const table = document.getElementById('log-table');

  if (log.length === 0) {
    table.style.display = 'none';
    empty.style.display = 'block';
  } else {
    table.style.display = '';
    empty.style.display = 'none';
    body.innerHTML = log.map(e => `
      <tr>
        <td>${fmtDate(e.start)}</td>
        <td>${fmtTime(e.start)}</td>
        <td>${fmtTime(e.end)}</td>
        <td>${fmtDuration(e.durationMs)}</td>
        <td><span class="tag tag-${e.mode}">${e.mode}</span></td>
        <td><span class="tag ${e.endedEarly ? 'tag-early' : 'tag-complete'}">${e.endedEarly ? 'Ended early' : 'Completed'}</span></td>
      </tr>
    `).join('');
  }

  renderSummary(log);
}

function renderSummary(log) {
  const summary = document.getElementById('summary');
  const totalMs = log.reduce((sum, e) => sum + e.durationMs, 0);
  const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekMs = log.filter(e => e.start >= weekStart).reduce((sum, e) => sum + e.durationMs, 0);
  summary.innerHTML = `
    <div class="stat">
      <div class="value">${log.length}</div>
      <div class="label">Sessions</div>
    </div>
    <div class="stat">
      <div class="value">${fmtDuration(weekMs)}</div>
      <div class="label">Last 7 days</div>
    </div>
    <div class="stat">
      <div class="value">${fmtDuration(totalMs)}</div>
      <div class="label">All time</div>
    </div>
  `;
}

document.getElementById('clear').addEventListener('click', async () => {
  if (!confirm('Clear all session history? This cannot be undone.')) return;
  await chrome.runtime.sendMessage({ type: 'clearLog' });
  await load();
});

load();
