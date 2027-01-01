
(function () {
  'use strict';

  // Cross-browser API compatibility shim
  const ext = typeof browser !== 'undefined' ? browser : chrome; // eslint-disable-line no-undef

  /** @type {{ clickbaitFilter: boolean, doomscrollTimer: boolean, aiSummarize: boolean, toxicFilter: boolean, timeLimit: number }} */
  let settings = {
    toxicFilter: true,
    spamFilter: true,
  };

  /** @type {WeakSet<Element>} Tracks already-processed tweet elements */
  const processedTweets = new WeakSet();

  /** @type {Map<string, { toxic: boolean, ragebait: boolean, clickbait: boolean, spam?: boolean, reason: string }>} */
  const MAX_CACHE_SIZE = 500;
  const analysisCache = new Map();

  function setCache(key, value) {
    if (analysisCache.has(key)) {
      analysisCache.delete(key);
    } else if (analysisCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = analysisCache.keys().next().value;
      if (oldestKey !== undefined) analysisCache.delete(oldestKey);
    }
    analysisCache.set(key, value);
  }

  /** @type {Set<string>} Tracks tweet texts currently queued/in-flight to prevent duplicate API calls */
  const inFlightTexts = new Set();

  // Local Heuristic Scoring (Weighted, Normalized, Explainable)

  const SEVERE_TOXIC_PATTERNS = [
    /\b(kill\s+(your\s*self|urself)|kys)\b/i,
    /\b(retard|retarded|subhuman|piece\s+of\s+shit|brain\s*dead)\b/i,
    /\b(worthless|degenerate|scum|asshole|bastard)\b/i,
  ];

  const MILD_TOXIC_PATTERNS = [
    /\b(trash|garbage|clown|loser|idiot|moron|stupid)\b/i,
    /\b(cry\s+harder|cope\s+harder|seethe)\b/i,
  ];

  const SPAM_PATTERNS = [
    { re: /\b(bit\.ly|tinyurl\.com|t\.me|discord\.gg)\/\S+/i, weight: 35, signal: 'suspicious_link' },
    { re: /\b(free|claim|airdrop|giveaway)\b.{0,40}\b(crypto|eth|sol|btc|usdt|nft|token)\b/i, weight: 45, signal: 'crypto_giveaway' },
    { re: /\b(dm\s+(me|for)|check\s+bio|link\s+in\s+bio)\b.{0,30}\b(promo|collab|signal|profit|earn)\b/i, weight: 35, signal: 'promo_bait' },
    { re: /\b(guaranteed\s+returns|100x|passive\s+income|whatsapp\s+me)\b/i, weight: 40, signal: 'financial_spam' },
  ];

  const RAGEBAIT_PATTERNS = [
    { re: /\b(outrageous|shocking\s+truth|media\s+is\s+lying)\b/i, weight: 30, signal: 'sensational_claim' },
    { re: /\b(they'?re\s+hiding|they\s+don'?t\s+want\s+you\s+to\s+see|the\s+media\s+won'?t\s+show)\b/i, weight: 35, signal: 'conspiracy_framing' },
    { re: /\byou\s+won'?t\s+believe\b/i, weight: 25, signal: 'curiosity_gap' },
  ];

  function normalizeText(text) {
    return text
      .normalize('NFKC')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeLeetspeak(text) {
    return text
      .toLowerCase()
      .replace(/@/g, 'a')
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/\$/g, 's')
      .replace(/3/g, 'e');
  }

  /**
   * Computes weighted heuristic scores across spam, toxicity, and rage-bait.
   * @param {string} rawText
   * @returns {{ spamScore: number, toxicScore: number, ragebaitScore: number, signals: string[] }}
   */
  function scoreHeuristics(rawText) {
    if (!rawText) return { spamScore: 0, toxicScore: 0, ragebaitScore: 0, signals: [] };

    const norm = normalizeText(rawText);
    const leet = normalizeLeetspeak(norm);
    const signals = [];
    let spamScore = 0;
    let toxicScore = 0;
    let ragebaitScore = 0;

    // Negation / reporting guard reduces false positives on quoted or reported speech
    const isQuotedOrNegated = /^["“]|(\b(not|never|said|called|reported|claims?)\b)/i.test(norm);

    for (const re of SEVERE_TOXIC_PATTERNS) {
      if (re.test(norm) || re.test(leet)) {
        toxicScore += isQuotedOrNegated ? 40 : 75;
        signals.push('severe_toxic');
        break;
      }
    }

    for (const re of MILD_TOXIC_PATTERNS) {
      if (re.test(norm)) {
        toxicScore += isQuotedOrNegated ? 10 : 25;
        signals.push('mild_toxic');
      }
    }

    for (const { re, weight, signal } of SPAM_PATTERNS) {
      if (re.test(norm)) {
        spamScore += weight;
        signals.push(signal);
      }
    }

    const mentions = (norm.match(/@\w+/g) || []).length;
    const hashtags = (norm.match(/#\w+/g) || []).length;
    if (mentions >= 4) {
      spamScore += 25;
      signals.push('mention_flood');
    }
    if (hashtags >= 5) {
      spamScore += 25;
      signals.push('hashtag_flood');
    }

    for (const { re, weight, signal } of RAGEBAIT_PATTERNS) {
      if (re.test(norm)) {
        ragebaitScore += weight;
        signals.push(signal);
      }
    }

    const letters = norm.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 15) {
      const upperRatio = (letters.match(/[A-Z]/g) || []).length / letters.length;
      if (upperRatio > 0.55) {
        ragebaitScore += 20;
        signals.push('excessive_caps');
      }
    }

    if (/[!?]{2,}/.test(norm)) {
      ragebaitScore += 15;
      signals.push('excessive_punctuation');
    }

    return {
      spamScore: Math.min(100, spamScore),
      toxicScore: Math.min(100, toxicScore),
      ragebaitScore: Math.min(100, ragebaitScore),
      signals,
    };
  }

  //Badge Injection
  /**
   * Injects a warning banner above a tweet article element.
   * @param {Element} article - The tweet article element
   * @param {{ toxic: boolean, ragebait: boolean, reason: string }} result
   */
  function injectWarningBadge(article, result) {
    if (article.querySelector('.fg-tweet-warning')) return;

    const { toxic, ragebait, spam, reason } = result;
    const isToxic = toxic;
    const isRage = ragebait;
    const isSpam = spam;

    const banner = document.createElement('div');
    banner.className = 'fg-tweet-warning';
    banner.style.cssText = `
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 14px;
      border-left: 3px solid ${isToxic ? '#ef4444' : '#f59e0b'};
      background: ${isToxic ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.08)'};
      margin: 4px 12px 4px 12px;
      border-radius: 6px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    `;

    const icon = isToxic ? '☣️' : isSpam ? '🚫' : '⚠️';
    const label = isToxic
      ? 'Toxic Content Detected'
      : isSpam
      ? 'Spam Detected'
      : isRage
      ? 'Rage Bait Detected'
      : 'Potentially Harmful';

    // Build banner content using safe DOM API (no innerHTML with dynamic data)
    const iconEl = document.createElement('span');
    iconEl.style.cssText = 'font-size: 18px; flex-shrink: 0;';
    iconEl.textContent = icon;

    const textWrap = document.createElement('div');
    textWrap.style.cssText = 'flex: 1; min-width: 0;';

    const titleEl = document.createElement('div');
    titleEl.style.cssText = `font-weight: 700; font-size: 13px; color: ${isToxic ? '#fca5a5' : '#fcd34d'}; margin-bottom: 3px;`;
    titleEl.textContent = `\uD83D\uDEE1 FeedGuard \u2014 ${label}`;

    const reasonEl = document.createElement('div');
    reasonEl.style.cssText = 'font-size: 12px; color: #94a3b8; line-height: 1.4;';
    reasonEl.textContent = reason || 'This content may be harmful or designed to provoke anger.';

    const revealBtn = document.createElement('button');
    revealBtn.className = 'fg-reveal-btn';
    revealBtn.style.cssText = `
      margin-top: 6px; background: transparent; border: 1px solid #334155;
      color: #64748b; font-size: 11px; padding: 2px 10px; border-radius: 20px;
      cursor: pointer; font-family: inherit;
    `;
    revealBtn.textContent = 'Show tweet anyway';

    textWrap.appendChild(titleEl);
    textWrap.appendChild(reasonEl);
    textWrap.appendChild(revealBtn);
    banner.appendChild(iconEl);
    banner.appendChild(textWrap);

    // Insert the banner before the tweet's main content
    const tweetContent = findTweetTextEl(article);
    if (tweetContent) {
      tweetContent.style.filter = 'blur(4px)';
      tweetContent.style.transition = 'filter 0.3s ease';
    }

    article.insertBefore(banner, article.firstChild);

    revealBtn.addEventListener('click', () => {
      banner.remove();
      if (tweetContent) tweetContent.style.filter = 'none';
    });
  }
  function isContextValid() {
    try {
      return Boolean(ext && ext.runtime && ext.runtime.id);
    } catch {
      return false;
    }
  }

  /**
   * Resilient wrapper around ext.runtime.sendMessage.
   * Handles inactive service worker wakeups and silently handles extension context invalidation.
   */
  async function safeSendMessage(message) {
    if (!isContextValid()) return null;
    try {
      return await ext.runtime.sendMessage(message);
    } catch (err) {
      if (err?.message?.includes('Extension context invalidated')) {
        return null;
      }
      if (
        err?.message?.includes('Receiving end does not exist') ||
        err?.message?.includes('Could not establish connection')
      ) {
        await new Promise((r) => setTimeout(r, 300));
        try {
          if (!isContextValid()) return null;
          return await ext.runtime.sendMessage(message);
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  async function classifyTweet(text) {
    const unified = await safeSendMessage({ type: 'CLASSIFY_TWEET', payload: { text } });
    if (unified && !unified.error && unified.spam && unified.toxic) {
      return unified;
    }
    // Fallback if backend hasn't deployed /api/classify yet
    const [spam, toxic] = await Promise.all([
      settings.spamFilter ? checkSpam(text) : Promise.resolve(null),
      checkToxic(text),
    ]);
    return { spam, toxic };
  }

  // NEW - goes through background.js
  async function checkSpam(text) {
    return safeSendMessage({ type: 'CHECK_SPAM', payload: { text } });
  }

  // To check the toxicity
  async function checkToxic(text) {
    return safeSendMessage({ type: 'CHECK_TOXIC', payload: { text } });
  }
  // Concurrency Limiter & Timeout helpers for ML/LLM requests
  function withTimeout(promise, ms = 2500) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
  }

  let activeRequests = 0;
  const MAX_CONCURRENT = 3;
  const requestQueue = [];

  function enqueueAnalysis(fn) {
    return new Promise((resolve) => {
      requestQueue.push({ fn, resolve });
      drainQueue();
    });
  }

  function drainQueue() {
    if (activeRequests >= MAX_CONCURRENT || requestQueue.length === 0) return;
    const { fn, resolve } = requestQueue.shift();
    activeRequests++;
    fn()
      .then(resolve)
      .catch(() => resolve(null))
      .finally(() => {
        activeRequests--;
        drainQueue();
      });
  }

  function findTweetContainers() {
    const classic = document.querySelectorAll('article[data-testid="tweet"]');
    if (classic.length > 0) return [...classic];

    const roleArticles = document.querySelectorAll('[role="article"]');
    if (roleArticles.length > 0) return [...roleArticles];

    // Fallback: locate tweet cards via /<user>/status/<id> permalink anchors (no expensive '*' scan)
    const statusLinks = [...document.querySelectorAll('a[href*="/status/"]')].filter((a) =>
      /^\/[^/]+\/status\/\d+$/.test(a.getAttribute('href') || '')
    );
    const seen = new Set();
    const containers = [];
    for (const link of statusLinks) {
      const href = link.getAttribute('href');
      if (seen.has(href)) continue;
      seen.add(href);

      let cur = link.parentElement;
      let candidate = null;
      for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
        const distinctIds = new Set(
          [...cur.querySelectorAll('a[href*="/status/"]')]
            .map((a) => (a.getAttribute('href') || '').match(/\/status\/(\d+)/)?.[1])
            .filter(Boolean)
        );
        if (distinctIds.size > 1) break;
        if (findTweetTextEl(cur)) candidate = cur;
        cur = cur.parentElement;
      }
      if (candidate && !containers.includes(candidate)) {
        containers.push(candidate);
      }
    }
    return containers;
  }

  // Tweet Analysis
  function findTweetTextEl(container) {
    const byTestId = container.querySelector('[data-testid="tweetText"]');
    if (byTestId) return byTestId;

    const byLang = [...container.querySelectorAll('[lang][dir="auto"]')].find(
      (el) => !el.closest('a, button') && (el.textContent?.trim().length || 0) >= 3
    );
    if (byLang) return byLang;

    const dirAutos = [...container.querySelectorAll('div[dir="auto"], span[dir="auto"]')].filter(
      (el) => !el.closest('a, button') && (el.textContent?.trim().length || 0) >= 10
    );
    dirAutos.sort((a, b) => (b.textContent?.length || 0) - (a.textContent?.length || 0));
    return dirAutos[0] || null;
  }

  /**
   * Analyzes a single tweet element using the Tri-Layer pipeline:
   * Layer 1: Local Heuristics (0ms, 100% offline)
   * Layer 2: Fast ML microservice check (queued)
   * Layer 3: Groq LLM escalation for nuanced text (queued)
   * @param {Element} article - Tweet article DOM element
   */
  async function analyzeTweet(article) {
    if (processedTweets.has(article)) return;
    processedTweets.add(article);

    const textEl = findTweetTextEl(article);
    if (!textEl) return;

    const text = textEl.textContent.trim();
    if (!text || text.length < 3) return;

    pendingScanned += 1;

    // Cache & in-flight check
    if (analysisCache.has(text)) {
      const cached = analysisCache.get(text);
      if (cached.toxic || cached.ragebait || cached.spam) {
        injectWarningBadge(article, cached);
      }
      return;
    }
    if (inFlightTexts.has(text)) return;

    // ─── Layer 1: Weighted Local Heuristic Pre-Screen (0ms) ───────────────
    const h = scoreHeuristics(text);
    if (h.toxicScore >= 65) {
      const heuristicData = {
        toxic: true,
        ragebait: false,
        clickbait: false,
        reason: `Flagged by FeedGuard heuristics (${h.signals.join(', ')})`,
      };
      setCache(text, heuristicData);
      injectWarningBadge(article, heuristicData);
      updateToxicStats();
      return;
    }
    if (settings.spamFilter && h.spamScore >= 65) {
      const spamData = {
        toxic: false,
        ragebait: false,
        spam: true,
        clickbait: false,
        reason: `Flagged as spam by FeedGuard heuristics (${h.signals.join(', ')})`,
      };
      setCache(text, spamData);
      injectWarningBadge(article, spamData);
      updateSpamStats();
      return;
    }

    inFlightTexts.add(text);

    // ─── Layer 2 & 3: Queued ML & AI Analysis (Non-blocking) ─────────────
    enqueueAnalysis(async () => {
      try {
      // Re-check cache in case processed while queued
      if (analysisCache.has(text)) {
        const cached = analysisCache.get(text);
        if (cached.toxic || cached.ragebait || cached.spam) {
          injectWarningBadge(article, cached);
        }
        return;
      }

      let hadMlError = false;
      const mlResult = await withTimeout(classifyTweet(text), 8000).catch(() => null);
      const spamResult = mlResult?.spam || null;
      const toxicResult = mlResult?.toxic || null;

      // Layer 2A: ML spam check
      if (settings.spamFilter) {
        if (!spamResult || spamResult.error) {
          hadMlError = true;
        } else if (spamResult.label === 'SPAM' && (spamResult.confidence || 0) >= 65) {
          const spamData = {
            toxic: false,
            ragebait: false,
            spam: true,
            clickbait: false,
            reason: `ML spam detector flagged this (${spamResult.confidence}% confident)`,
          };
          setCache(text, spamData);
          injectWarningBadge(article, spamData);
          updateSpamStats();
          return;
        }
      }

      // Layer 2B: ML toxic check
      if (!toxicResult || toxicResult.error) {
        hadMlError = true;
      } else if (toxicResult.label === 'TOXIC' && (toxicResult.confidence || 0) >= 65) {
        const toxicData = {
          toxic: true,
          ragebait: false,
          clickbait: false,
          reason: `ML toxicity model flagged this (${toxicResult.confidence}% confident)`,
        };
        setCache(text, toxicData);
        injectWarningBadge(article, toxicData);
        updateToxicStats();
        return;
      }

      // Layer 3: Conditional escalation to Groq LLM
      // Confident ML CLEAN (>= 85%) bypasses Groq unless rage-bait/toxic heuristic signals are present
      const confidentClean =
        toxicResult &&
        !toxicResult.error &&
        toxicResult.label === 'CLEAN' &&
        (toxicResult.confidence || 0) >= 85;
      const uncertainToxic =
        toxicResult && !toxicResult.error && (toxicResult.confidence || 0) < 65;
      const shouldEscalate =
        h.ragebaitScore >= 30 ||
        h.toxicScore >= 25 ||
        uncertainToxic ||
        (!confidentClean && text.length > 80);

      if (shouldEscalate) {
        try {
          const result = await withTimeout(
            safeSendMessage({
              type: 'ANALYZE_TWEET',
              payload: { text },
            }),
            8000
          ).catch(() => null);

          if (!result || result.error) {
            // Do not cache backend/LLM failures as clean
            return;
          }

          if (result.toxic || result.ragebait) {
            setCache(text, result);
            injectWarningBadge(article, result);
            updateToxicStats();
            return;
          }
        } catch (err) {
          if (!err?.message?.includes('Extension context invalidated')) {
            console.warn('[FeedGuard Twitter] Background AI error:', err);
          }
          return;
        }
      }

      // Only cache clean result if ML checks did not fail/timeout
      if (!hadMlError) {
        setCache(text, { toxic: false, ragebait: false, clickbait: false, reason: '' });
      }
      } finally {
        inFlightTexts.delete(text);
      }
    });
  }

  /**
   * Sends a toxicBlocked increment to background, with direct storage fallback.
   */
  async function updateToxicStats() {
    let synced = false;
    try {
      const res = await safeSendMessage({
        type: 'UPDATE_STATS',
        payload: { toxicBlocked: 1 },
      });
      if (res && res.success) synced = true;
    } catch (_) {}

    if (!synced) {
      try {
        if (ext?.storage?.local) {
          const today = new Date().toISOString().split('T')[0];
          const { stats } = await ext.storage.local.get('stats');
          const current = stats && stats.date === today ? stats : {
            videosFiltered: 0,
            timeSpent: 0,
            toxicBlocked: 0,
            spamBlocked: 0,
            date: today,
          };
          current.toxicBlocked = (current.toxicBlocked || 0) + 1;
          await ext.storage.local.set({ stats: current });
        }
      } catch (_) {}
    }
  }

  /**
   * Sends a spamBlocked increment to background, with direct storage fallback.
   */
  async function updateSpamStats() {
    let synced = false;
    try {
      const res = await safeSendMessage({
        type: 'UPDATE_STATS',
        payload: { spamBlocked: 1 },
      });
      if (res && res.success) synced = true;
    } catch (_) {}

    if (!synced) {
      try {
        if (ext?.storage?.local) {
          const today = new Date().toISOString().split('T')[0];
          const { stats } = await ext.storage.local.get('stats');
          const current = stats && stats.date === today ? stats : {
            videosFiltered: 0,
            timeSpent: 0,
            toxicBlocked: 0,
            spamBlocked: 0,
            date: today,
          };
          current.spamBlocked = (current.spamBlocked || 0) + 1;
          await ext.storage.local.set({ stats: current });
        }
      } catch (_) {}
    }
  }

  // Feed Processing 

  /**
   * Scans the current DOM for unprocessed tweet articles and analyzes them.
   */
  function processTweets() {
    if (!settings.toxicFilter) return;

    const articles = findTweetContainers();
    articles.forEach((article) => {
      analyzeTweet(article);
    });
  }
   //Watches for new tweets injected into the DOM (infinite scroll, navigation).
  //Debounce funtion 
  function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
  function startObserver() {
      const debouncedProcess = debounce(processTweets, 150);
    const observer = new MutationObserver((mutations) => {
      if (!isContextValid()) {
        observer.disconnect();
        return;
      }
      let hasNewNodes = false;
      for (const m of mutations) {
        if (m.addedNodes.length > 0) {
          hasNewNodes = true;
          break;
        }
      }
      if (hasNewNodes) {
        // Debounce to avoid hammering on rapid mutations
        debouncedProcess();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  //Bootstrap

  let pendingScanned = 0;

  async function flushActivityStats(extraTimeSeconds = 0) {
    if (pendingScanned === 0 && extraTimeSeconds === 0) return;
    const payload = {
      tweetsScanned: pendingScanned,
      timeSpent: extraTimeSeconds,
    };
    pendingScanned = 0;
    try {
      await safeSendMessage({ type: 'UPDATE_STATS', payload });
    } catch (_) {}
  }

  /**
   * Initializes the Twitter content script.
   */
  async function init() {
    try {
      const response = await safeSendMessage({ type: 'GET_SETTINGS' });
      if (response && response.settings) {
        settings = response.settings;
      }
    } catch (err) {
      console.warn('[FeedGuard Twitter] Could not load settings:', err);
    }

    processTweets();
    startObserver();

    // Flush scanned tweet count & active X browsing time periodically
    setInterval(() => {
      if (!isContextValid()) return;
      const activeSeconds = document.visibilityState === 'visible' ? 30 : 0;
      flushActivityStats(activeSeconds);
    }, 30000);

    window.addEventListener('pagehide', () => {
      flushActivityStats(0);
    });

    console.log('[FeedGuard AI] Twitter/X content script active. Settings:', settings);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
