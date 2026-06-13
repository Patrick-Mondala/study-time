const RULE_ID_BLOCK = 1;
const RULE_ID_ALLOW_START = 100;
const ALARM_END = 'session-end';
const ALARM_TICK = 'session-tick';
const DEFAULT_SETTINGS = { mode: 'timed', defaultDurationMin: 60, whitelist: [] };

async function getState() {
  const { settings, activeSession, log } = await chrome.storage.local.get([
    'settings', 'activeSession', 'log'
  ]);
  return {
    settings: settings || DEFAULT_SETTINGS,
    activeSession: activeSession || null,
    log: log || []
  };
}

async function setSettings(next) {
  await chrome.storage.local.set({ settings: next });
}

function buildRules(whitelist) {
  const rules = [{
    id: RULE_ID_BLOCK,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: {
        regexSubstitution: chrome.runtime.getURL('blocked.html') + '?from=\\0'
      }
    },
    condition: {
      resourceTypes: ['main_frame'],
      regexFilter: '^https?://.*'
    }
  }];
  whitelist.forEach((domain, i) => {
    rules.push({
      id: RULE_ID_ALLOW_START + i,
      priority: 100,
      action: { type: 'allow' },
      condition: {
        resourceTypes: ['main_frame'],
        requestDomains: [domain]
      }
    });
  });
  return rules;
}

async function installRules(whitelist) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map(r => r.id),
    addRules: buildRules(whitelist)
  });
}

async function clearRules() {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  if (existing.length) {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existing.map(r => r.id)
    });
  }
}

async function startSession({ mode, durationMin }) {
  const { settings } = await getState();
  const startedAt = Date.now();
  const endsAt = mode === 'timed' ? startedAt + durationMin * 60 * 1000 : null;
  await chrome.storage.local.set({
    activeSession: { mode, startedAt, endsAt }
  });
  await installRules(settings.whitelist);
  await chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });
  if (mode === 'timed') {
    await chrome.alarms.create(ALARM_END, { when: endsAt });
  }
  await chrome.alarms.create(ALARM_TICK, { periodInMinutes: 1 });
  await updateBadge();
}

async function endSession({ endedEarly }) {
  const { activeSession, log } = await getState();
  if (!activeSession) return;
  const end = Date.now();
  const entry = {
    start: activeSession.startedAt,
    end,
    durationMs: end - activeSession.startedAt,
    mode: activeSession.mode,
    endedEarly: !!endedEarly
  };
  const newLog = [entry, ...log].slice(0, 500);
  await chrome.storage.local.set({ activeSession: null, log: newLog });
  await clearRules();
  await chrome.alarms.clear(ALARM_END);
  await chrome.alarms.clear(ALARM_TICK);
  await chrome.action.setBadgeText({ text: '' });
}

async function updateBadge() {
  const { activeSession } = await getState();
  if (!activeSession) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  if (activeSession.mode === 'manual') {
    await chrome.action.setBadgeText({ text: 'ON' });
    return;
  }
  const remainingMs = activeSession.endsAt - Date.now();
  if (remainingMs <= 0) {
    await endSession({ endedEarly: false });
    return;
  }
  const mins = Math.ceil(remainingMs / 60000);
  const text = mins >= 60 ? Math.floor(mins / 60) + 'h' : mins + 'm';
  await chrome.action.setBadgeText({ text });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_END) {
    await endSession({ endedEarly: false });
  } else if (alarm.name === ALARM_TICK) {
    await updateBadge();
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.local.get(['settings']);
  if (!settings) await setSettings(DEFAULT_SETTINGS);
});

chrome.runtime.onStartup.addListener(async () => {
  const { activeSession, settings } = await getState();
  if (!activeSession) return;
  if (activeSession.endsAt && activeSession.endsAt <= Date.now()) {
    await endSession({ endedEarly: false });
    return;
  }
  await installRules(settings.whitelist);
  await chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });
  if (activeSession.endsAt) {
    await chrome.alarms.create(ALARM_END, { when: activeSession.endsAt });
  }
  await chrome.alarms.create(ALARM_TICK, { periodInMinutes: 1 });
  await updateBadge();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'getState') {
        sendResponse(await getState());
      } else if (msg.type === 'startSession') {
        await startSession(msg.payload);
        sendResponse({ ok: true });
      } else if (msg.type === 'endSession') {
        await endSession({ endedEarly: true });
        sendResponse({ ok: true });
      } else if (msg.type === 'updateSettings') {
        const { settings, activeSession } = await getState();
        const merged = { ...settings, ...msg.payload };
        await setSettings(merged);
        if (activeSession && msg.payload.whitelist) {
          await installRules(merged.whitelist);
        }
        sendResponse({ ok: true });
      } else if (msg.type === 'clearLog') {
        await chrome.storage.local.set({ log: [] });
        sendResponse({ ok: true });
      } else {
        sendResponse({ error: 'unknown message type' });
      }
    } catch (e) {
      sendResponse({ error: String(e) });
    }
  })();
  return true;
});
