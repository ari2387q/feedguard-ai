/**
 * FeedGuard AI - Background Service Worker (Manifest V3)
 * Handles inter-script messaging, alarm management, and storage initialization.
 */

// Cross-browser API compatibility shim
/* global browser */
const ext = typeof browser !== 'undefined' ? browser : chrome; // eslint-disable-line no-undef

const DEFAULT_BACKEND_URL = 'https://feedguard.onrender.com';

/** Default settings applied on first install */
const DEFAULT_SETTINGS = {
  toxicFilter: true,
  spamFilter: true,
  backendUrl: DEFAULT_BACKEND_URL,
};

async function getBackendUrl() {
  try {
    const { settings } = await ext.storage.sync.get('settings');
    return (settings && settings.backendUrl) || DEFAULT_BACKEND_URL;
  } catch {
    return DEFAULT_BACKEND_URL;
  }
}

/** Default stats object for daily tracking */
const DEFAULT_STATS = {
  videosFiltered: 0,
  tweetsScanned: 0,
  timeSpent: 0,
  toxicBlocked: 0,
  spamBlocked: 0,
  date: new Date().toISOString().split('T')[0],
};

// ─── Initialization ──────────────────────────────────────────────────────────

/**
 * Runs on extension install/update.
 * Seeds ext.storage.sync with default settings if not already present.
 */
ext.runtime.onInstalled.addListener(async () => {
  const { userId } = await ext.storage.local.get('userId');
  if (!userId) {
    await ext.storage.local.set({ userId: crypto.randomUUID() });
  }
  const existing = await ext.storage.sync.get('settings');
  if (!existing.settings) {
    await ext.storage.sync.set({ settings: DEFAULT_SETTINGS });
    console.log('[FeedGuard] Default settings initialized.');
  }

  const existingStats = await ext.storage.local.get('stats');
  if (!existingStats.stats) {
    await ext.storage.local.set({ stats: DEFAULT_STATS });
    console.log('[FeedGuard] Default stats initialized.');
  }
});

// ─── Alarms for daily stats reset & background sync retry ──────────────────

ext.alarms.create('dailyReset', { periodInMinutes: 60 });
ext.alarms.create('statsSyncRetry', { periodInMinutes: 5 });
// Ping the backend every 12 min to prevent Render free-tier cold starts (sleeps after 15 min)
ext.alarms.create('backendKeepAlive', { periodInMinutes: 12 });

ext.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'dailyReset') {
    const today = new Date().toISOString().split('T')[0];
    const { stats } = await ext.storage.local.get('stats');
    if (stats && stats.date !== today) {
      await syncLocalStatsToBackend();
      const fresh = { ...DEFAULT_STATS, date: today };
      await ext.storage.local.set({
        stats: fresh,
        syncedStats: fresh,
      });
      console.log('[FeedGuard] Daily stats reset for:', today);
    }
  } else if (alarm.name === 'statsSyncRetry') {
    await syncLocalStatsToBackend();
  } else if (alarm.name === 'backendKeepAlive') {
    // Fire-and-forget warm-up ping to keep Render backend alive
    try {
      const backendUrl = await getBackendUrl();
      const res = await fetch(`${backendUrl}/api/health`, { method: 'GET' });
      if (res.ok) {
        console.log('[FeedGuard] Backend keep-alive ping OK');
      }
    } catch (err) {
      console.warn('[FeedGuard] Backend keep-alive ping failed:', err.message);
    }
  }
});

// â”€â”€â”€ Message Handling â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Central message router for content scripts and popup.
 * All Groq API calls are proxied through the backend via this service worker.
 */
ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'GET_SETTINGS':
      handleGetSettings(sendResponse);
      break;

    case 'UPDATE_STATS':
      handleUpdateStats(message.payload, sendResponse);
      break;

    case 'GET_STATS':
      handleGetStats(sendResponse);
      break;

    case 'SUMMARIZE':
      handleSummarize(message.payload, sendResponse);
      break;

    case 'ANALYZE_TWEET':
      handleAnalyzeTweet(message.payload, sendResponse);
      break;
    case 'CHECK_SPAM':
      handleCheckSpam(message.payload, sendResponse);
      break;
    case 'CHECK_TOXIC':
      handleCheckToxic(message.payload, sendResponse);
      break;
    case 'CLASSIFY_TWEET':
      handleClassifyTweet(message.payload, sendResponse);
      break;
    case 'SYNC_STATS':
      syncLocalStatsToBackend()
        .then(() => sendResponse({ success: true }))
        .catch(() => sendResponse({ success: false }));
      break;


    default:
      sendResponse({ error: 'Unknown message type' });
  }

  // Return true to keep the message channel open for async responses
  return true;
});

// â”€â”€â”€ Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Retrieves current settings from ext.storage.sync.
 * @param {function} sendResponse - Callback to send data back to caller
 */
async function handleGetSettings(sendResponse) {
  try {
    const { settings } = await ext.storage.sync.get('settings');
    sendResponse({ settings: settings || DEFAULT_SETTINGS });
  } catch (err) {
    console.error('[FeedGuard] GET_SETTINGS error:', err);
    sendResponse({ error: err.message });
  }
}

/**
 * Merges incremental stat updates into ext.storage.local.
 * @param {{ videosFiltered?: number, toxicBlocked?: number, timeSpent?: number }} payload
 * @param {function} sendResponse
 */
async function handleUpdateStats(payload, sendResponse) {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { stats, syncedStats } = await ext.storage.local.get(['stats', 'syncedStats']);
    const isNewDay = !stats || stats.date !== today;
    const current = isNewDay ? { ...DEFAULT_STATS, date: today } : stats;

    const updated = {
      ...current,
      videosFiltered: (current.videosFiltered || 0) + (payload.videosFiltered || 0),
      tweetsScanned: (current.tweetsScanned || 0) + (payload.tweetsScanned || 0),
      toxicBlocked: (current.toxicBlocked || 0) + (payload.toxicBlocked || 0),
      spamBlocked: (current.spamBlocked || 0) + (payload.spamBlocked || 0),
      timeSpent: (current.timeSpent || 0) + (payload.timeSpent || 0),
    };

    const nextStorage = { stats: updated };
    if (isNewDay || (syncedStats && syncedStats.date !== today)) {
      nextStorage.syncedStats = { ...DEFAULT_STATS, date: today };
    }
    await ext.storage.local.set(nextStorage);

    // Sync summary stats to the backend so the dashboard matches extension activity.
    const syncSuccess = await postStatsToBackend({
      userId: await getUserId(),
      videosFiltered: payload.videosFiltered || 0,
      tweetsScanned: payload.tweetsScanned || 0,
      toxicBlocked: payload.toxicBlocked || 0,
      spamBlocked: payload.spamBlocked || 0,
      timeSpent: payload.timeSpent || 0,
    });

    if (syncSuccess) {
      await ext.storage.local.set({ syncedStats: updated });
    }

    sendResponse({ success: true, stats: updated });
  } catch (err) {
    console.error('[FeedGuard] UPDATE_STATS error:', err);
    sendResponse({ error: err.message });
  }
}

/**
 * Returns today's stats from ext.storage.local.
 * @param {function} sendResponse
 */
async function handleGetStats(sendResponse) {
  try {
    const { stats } = await ext.storage.local.get('stats');
    sendResponse({ stats: stats || DEFAULT_STATS });
  } catch (err) {
    console.error('[FeedGuard] GET_STATS error:', err);
    sendResponse({ error: err.message });
  }
}

async function postStatsToBackend(payload) {
  try {
    const backendUrl = await getBackendUrl();
    const response = await fetch(`${backendUrl}/api/user`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unable to read body');
      throw new Error(`Backend sync failed: ${response.status} ${errorText}`);
    }

    return true;
  } catch (err) {
    console.warn('[FeedGuard] postStatsToBackend error:', err);
    return false;
  }
}

async function syncLocalStatsToBackend() {
  try {
    const { stats, syncedStats } = await ext.storage.local.get(['stats', 'syncedStats']);
    if (!stats) return;

    const last =
      syncedStats && syncedStats.date === stats.date
        ? syncedStats
        : { videosFiltered: 0, tweetsScanned: 0, toxicBlocked: 0, spamBlocked: 0, timeSpent: 0, date: stats.date };
    const delta = {
      userId: await getUserId(),
      videosFiltered: Math.max(0, (stats.videosFiltered || 0) - (last.videosFiltered || 0)),
      tweetsScanned: Math.max(0, (stats.tweetsScanned || 0) - (last.tweetsScanned || 0)),
      toxicBlocked: Math.max(0, (stats.toxicBlocked || 0) - (last.toxicBlocked || 0)),
      spamBlocked: Math.max(0, (stats.spamBlocked || 0) - (last.spamBlocked || 0)),
      timeSpent: Math.max(0, (stats.timeSpent || 0) - (last.timeSpent || 0)),
    };

    const hasDelta =
      delta.videosFiltered || delta.tweetsScanned || delta.toxicBlocked || delta.spamBlocked || delta.timeSpent;
    if (!hasDelta) return;

    const success = await postStatsToBackend(delta);
    if (success) {
      await ext.storage.local.set({ syncedStats: stats });
    }
  } catch (err) {
    console.warn('[FeedGuard] syncLocalStatsToBackend error:', err);
  }
}

/**
 * Proxies a summarization request to the backend /api/summarize endpoint.
 * @param {{ title: string, description: string }} payload
 * @param {function} sendResponse
 */
async function handleSummarize(payload, sendResponse) {
  try {
    const backendUrl = await getBackendUrl();
    const response = await fetch(`${backendUrl}/api/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const data = await response.json();
    sendResponse({ summary: data.summary });
  } catch (err) {
    console.error('[FeedGuard] SUMMARIZE error:', err);
    sendResponse({ error: err.message });
  }
}

async function postJsonWithTimeout(path, body, timeoutMs = 9000) {
  const backendUrl = await getBackendUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${backendUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function handleCheckSpam(payload, sendResponse) {
  try {
    const data = await postJsonWithTimeout('/api/spam', { text: payload.text });
    sendResponse(data);
  } catch (err) {
    console.error('[FeedGuard] CHECK_SPAM error:', err);
    sendResponse({ error: err instanceof Error ? err.message : String(err) });
  }
}

async function handleCheckToxic(payload, sendResponse) {
  try {
    const data = await postJsonWithTimeout('/api/toxic', { text: payload.text });
    sendResponse(data);
  } catch (err) {
    console.error('[FeedGuard] CHECK_TOXIC error:', err);
    sendResponse({ error: err instanceof Error ? err.message : String(err) });
  }
}

async function handleClassifyTweet(payload, sendResponse) {
  try {
    const data = await postJsonWithTimeout('/api/classify', { text: payload.text });
    sendResponse(data);
  } catch (err) {
    console.error('[FeedGuard] CLASSIFY_TWEET error:', err);
    sendResponse({ error: err instanceof Error ? err.message : String(err) });
  }
}

/**
 * Proxies a tweet analysis request to the backend /api/analyze endpoint.
 * @param {{ text: string }} payload
 * @param {function} sendResponse
 */
async function handleAnalyzeTweet(payload, sendResponse) {
  try {
    const backendUrl = await getBackendUrl();
    const response = await fetch(`${backendUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => 'Unable to read body');
      throw new Error(`Backend returned ${response.status}: ${errorBody}`);
    }

    const data = await response.json();
    sendResponse(data);
  } catch (err) {
    console.error('[FeedGuard] ANALYZE_TWEET error:', err);
    sendResponse({ error: err instanceof Error ? err.message : String(err) });
  }
}

syncLocalStatsToBackend().catch((err) => {
  console.warn('[FeedGuard] Initial stats sync error:', err);
});

async function getUserId(){
  const {userId}= await ext.storage.local.get('userId')
  if (userId) return userId;
  const newId=crypto.randomUUID();
  await ext.storage.local.set({userId:newId})
  return newId;
}

