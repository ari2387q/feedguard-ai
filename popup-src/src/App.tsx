import React, { useEffect, useState, useCallback } from 'react';
import Toggle from './components/Toggle';
import Stats from './components/Stats';
import { ShieldLogo, ToxicIcon, SpamIcon } from './components/Icons';

/** Shape of persisted settings stored in chrome.storage.sync */
export interface Settings {
  toxicFilter: boolean;
  spamFilter: boolean;
}

/** Shape of daily statistics stored in chrome.storage.local */
export interface DailyStats {
  videosFiltered: number;
  timeSpent: number;
  toxicBlocked: number;
  spamBlocked: number;
  date: string;
}

const DEFAULT_SETTINGS: Settings = {
  toxicFilter: true,
  spamFilter: true,
};

const DEFAULT_STATS: DailyStats = {
  videosFiltered: 0,
  timeSpent: 0,
  toxicBlocked: 0,
  spamBlocked: 0,
  date: new Date().toISOString().split('T')[0],
};

/**
 * Root popup component.
 * Loads settings and stats from chrome.storage, renders controls,
 * and persists any changes back to storage.
 */
const App: React.FC = () => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<DailyStats>(DEFAULT_STATS);
  const [userId, setUserId] = useState<string>('demo');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  // ─── Load from storage on mount & listen for live changes ─────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const syncData = await chrome.storage.sync.get('settings');
        if (syncData.settings) setSettings(syncData.settings as Settings);

        const localData = await chrome.storage.local.get(['stats', 'userId']);
        if (localData.stats) setStats(localData.stats as DailyStats);

        let currentUserId = localData.userId as string;
        if (!currentUserId || currentUserId === 'demo') {
          currentUserId = crypto.randomUUID();
          await chrome.storage.local.set({ userId: currentUserId });
        }
        setUserId(currentUserId);
        // Immediately sync local stats to backend so dashboard is up-to-date
        chrome.runtime.sendMessage({ type: 'SYNC_STATS' }, () => {
          if (chrome.runtime.lastError) { /* ignore */ }
        });
      } catch (err) {
        console.error('[FeedGuard Popup] Failed to load storage:', err);
      } finally {
        setLoading(false);
      }
    };
    load();

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName === 'local') {
        if (changes.stats?.newValue) {
          setStats(changes.stats.newValue as DailyStats);
          chrome.runtime.sendMessage({ type: 'SYNC_STATS' }, () => {
            if (chrome.runtime.lastError) { /* ignore */ }
          });
        }
        if (changes.userId?.newValue) {
          setUserId(changes.userId.newValue as string);
        }
      }
      if (areaName === 'sync' && changes.settings?.newValue) {
        setSettings(changes.settings.newValue as Settings);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  // ─── Persist settings on change ──────────────────────────────────────────────
  const persistSettings = useCallback(async (next: Settings) => {
    try {
      await chrome.storage.sync.set({ settings: next });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      console.error('[FeedGuard Popup] Failed to save settings:', err);
    }
  }, []);

  /**
   * Toggles a boolean setting field and persists.
   * @param key - The settings key to toggle
   */
  const handleToggle = (key: keyof Settings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    persistSettings(next);
  };

  // ─── Render ───────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner} />
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>Loading…</span>
      </div>
    );
  }

  return (
    <div style={styles.app}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}><ShieldLogo size={24} /></span>
          <div>
            <div style={styles.logoName}>FeedGuard AI</div>
            <div style={styles.logoSub}>Feed Curator</div>
          </div>
        </div>
        {saved && <span style={styles.savedBadge}>✓ Saved</span>}
      </header>

      {/* Divider */}
      <div style={styles.divider} />

      {/* Toggle Controls */}
      <section style={styles.section}>
        <div style={styles.sectionTitle}>FILTERS</div>

        <Toggle
          id="toggle-toxic"
          label="Toxic Content Filter"
          description="Flags rage bait & toxic tweets on X"
          icon={<ToxicIcon size={18} color="#f59e0b" />}
          enabled={settings.toxicFilter}
          onToggle={() => handleToggle('toxicFilter')}
        />
        <Toggle
          id="toggle-spam"
          label="Spam Filter"
          description="Detects and hides spam tweets"
          icon={<SpamIcon size={18} color="#f87171" />}
          enabled={settings.spamFilter}
          onToggle={() => handleToggle('spamFilter')}
        />
      </section>

      {/* Stats */}
      <section style={styles.section}>
        <div style={styles.sectionTitle}>TODAY'S STATS</div>
        <Stats stats={stats} />
      </section>

      {/* User ID Sync Helper */}
      <section style={styles.userSection}>
        <div style={styles.userIdRow}>
          <span style={styles.userIdLabel}>User ID:</span>
          <span style={styles.userIdVal} title={userId}>
            {userId.length > 14 ? `${userId.slice(0, 12)}...` : userId}
          </span>
          <button
            onClick={() => {
              navigator.clipboard.writeText(userId);
              setSaved(true);
              setTimeout(() => setSaved(false), 1500);
            }}
            style={styles.copyBtn}
            title="Copy User ID for Dashboard"
          >
            📋 Copy
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer style={styles.footer}>
        <a
          href={`http://localhost:3000/?userId=${userId}`}
          target="_blank"
          rel="noreferrer"
          style={styles.dashboardLink}
          title="Open Local Dashboard"
        >
          Local Dashboard →
        </a>
        <a
          href={`https://feedguard-ai-dashboard.vercel.app/?userId=${userId}`}
          target="_blank"
          rel="noreferrer"
          style={styles.dashboardLinkMuted}
          title="Open Cloud Dashboard"
        >
          Cloud →
        </a>
      </footer>
    </div>
  );
};

// ─── Inline Styles ────────────────────────────────────────────────────────────
/** Using inline styles to avoid CSS module complexity in a single-file popup */
const styles: Record<string, React.CSSProperties> = {
  app: {
    display: 'flex',
    flexDirection: 'column',
    width: 340,
    background: 'var(--bg)',
    overflow: 'hidden',
    borderRadius: 12,
    boxShadow: '0 6px 18px rgba(0,0,0,0.45) inset',
  },
  loadingContainer: {
    width: 320,
    height: 200,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    background: 'var(--bg)',
  },
  spinner: {
    width: 24,
    height: 24,
    border: '2px solid var(--border)',
    borderTop: '2px solid var(--accent)',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 12px',
    background: 'var(--surface)',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  logoIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoName: {
    fontSize: 15,
    fontWeight: 700,
    color: 'var(--text)',
    letterSpacing: '-0.3px',
  },
  logoSub: {
    fontSize: 10,
    color: 'var(--accent)',
    fontWeight: 500,
    letterSpacing: '0.8px',
    textTransform: 'uppercase' as const,
  },
  savedBadge: {
    fontSize: 11,
    color: 'var(--success)',
    background: 'rgba(34,197,94,0.08)',
    padding: '4px 8px',
    borderRadius: 12,
    fontWeight: 700,
  },
  divider: { height: 1, background: 'var(--border)' },
  section: { padding: '6px 12px', display: 'flex', flexDirection: 'column', gap: 6 },
  sectionTitle: {
    fontSize: 10,
    fontWeight: 700,
    color: 'var(--muted)',
    letterSpacing: '0.8px',
    marginBottom: 6,
  },
  userSection: {
    padding: '4px 12px 8px 12px',
  },
  userIdRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid var(--border)',
    borderRadius: 6,
    padding: '4px 8px',
    fontSize: 11,
  },
  userIdLabel: {
    color: 'var(--muted)',
    fontSize: 10,
    fontWeight: 600,
    textTransform: 'uppercase' as const,
  },
  userIdVal: {
    color: 'var(--text)',
    fontFamily: 'monospace',
    flex: 1,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap' as const,
  },
  copyBtn: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    color: 'var(--accent)',
    borderRadius: 4,
    padding: '2px 6px',
    fontSize: 10,
    cursor: 'pointer',
    fontWeight: 600,
  },
  footer: {
    padding: '8px 14px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTop: '1px solid var(--border)',
  },
  dashboardLink: {
    color: 'var(--accent)',
    textDecoration: 'none',
    fontSize: 11,
    fontWeight: 600,
  },
  dashboardLinkMuted: {
    color: 'var(--muted)',
    textDecoration: 'none',
    fontSize: 11,
    fontWeight: 500,
  },
};

export default App;
