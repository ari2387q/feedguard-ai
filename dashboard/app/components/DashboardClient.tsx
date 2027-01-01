'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LiveStats from './LiveStats';
import UsageChart from './UsageChart';
import RecentActivity from './RecentActivity';

interface DashboardClientProps {
  initialUserId?: string;
}

export default function DashboardClient({ initialUserId }: DashboardClientProps) {
  const router = useRouter();
  const [userId, setUserId] = useState<string>(initialUserId || '');
  const [inputId, setInputId] = useState<string>('');
  const [ready, setReady] = useState<boolean>(Boolean(initialUserId));

  useEffect(() => {
    if (initialUserId) {
      try {
        localStorage.setItem('feedguard_userId', initialUserId);
      } catch {}
      setUserId(initialUserId);
      setReady(true);
      return;
    }

    try {
      const saved = localStorage.getItem('feedguard_userId');
      if (saved) {
        setUserId(saved);
        router.replace(`/?userId=${encodeURIComponent(saved)}`);
      }
    } catch {}
    setReady(true);
  }, [initialUserId, router]);

  const handleLinkUser = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputId.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem('feedguard_userId', trimmed);
    } catch {}
    setUserId(trimmed);
    router.replace(`/?userId=${encodeURIComponent(trimmed)}`);
  };

  if (!ready) {
    return <div className="text-slate-400 text-sm">Loading dashboard…</div>;
  }

  if (!userId) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 max-w-lg">
        <h2 className="text-lg font-semibold text-white mb-2">Link Your FeedGuard Extension</h2>
        <p className="text-sm text-slate-400 mb-4">
          Open the FeedGuard AI popup in your browser and click <strong>Local Dashboard →</strong> /{' '}
          <strong>Cloud →</strong>, or paste your User ID below.
        </p>
        <form onSubmit={handleLinkUser} className="flex gap-2">
          <input
            type="text"
            value={inputId}
            onChange={(e) => setInputId(e.target.value)}
            placeholder="Paste User ID from extension popup..."
            className="flex-1 bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-lg hover:opacity-90"
          >
            Connect
          </button>
        </form>
      </div>
    );
  }

  return (
    <>
      <LiveStats userId={userId} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
        <div className="lg:col-span-2 bg-surface border border-border rounded-xl p-6 shadow-sm">
          <UsageChart userId={userId} />
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-white mb-6 font-sans">Recent Activity</h2>
          <RecentActivity userId={userId} />
        </div>
      </div>
    </>
  );
}
