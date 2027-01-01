'use client';

import React, { useState, useEffect } from 'react';
import StatCard from './StatCard';
import { ClockIcon, SearchGlassIcon, ToxicIcon, SpamIcon } from './Icons';

interface LiveStatsProps {
  userId: string;
}

interface StatsState {
  timeSpent: string;
  tweetsScanned: number;
  toxicBlocked: number;
  spamBlocked: number;
  toxicRate: number;
  spamRate: number;
  blockedDeltaPct: number | null;
}

function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0m';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}m` : `${h}h`;
}

export default function LiveStats({ userId }: LiveStatsProps) {
  const [stats, setStats] = useState<StatsState>({
    timeSpent: '0m',
    tweetsScanned: 0,
    toxicBlocked: 0,
    spamBlocked: 0,
    toxicRate: 0,
    spamRate: 0,
    blockedDeltaPct: null,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`/api/user?userId=${encodeURIComponent(userId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();

        const today = new Date().toISOString().split('T')[0];
        const todayStats = data?.user?.dailyStats?.find((s: { date: string }) => s.date === today);
        const weekly = data?.weeklySummary;

        const displayTime = todayStats?.timeSpent ?? data?.user?.timeSpent ?? 0;
        const displayScanned = todayStats?.tweetsScanned ?? data?.user?.tweetsScanned ?? 0;
        const displayToxic = todayStats?.toxicBlocked ?? data?.user?.toxicBlocked ?? 0;
        const displaySpam = todayStats?.spamBlocked ?? data?.user?.spamBlocked ?? 0;

        setStats({
          timeSpent: formatDuration(displayTime),
          tweetsScanned: displayScanned,
          toxicBlocked: displayToxic,
          spamBlocked: displaySpam,
          toxicRate: weekly?.toxicRate ?? 0,
          spamRate: weekly?.spamRate ?? 0,
          blockedDeltaPct: weekly?.blockedDeltaPct ?? null,
        });
      } catch {
        // Keep existing values on error
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 20000);
    return () => clearInterval(interval);
  }, [userId]);

  const deltaLabel =
    stats.blockedDeltaPct !== null
      ? `${stats.blockedDeltaPct >= 0 ? '+' : ''}${stats.blockedDeltaPct}% vs last wk`
      : undefined;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      <StatCard title="Time on X (Today)" value={stats.timeSpent} icon={<ClockIcon size={20} />} />
      <StatCard title="Tweets Scanned" value={stats.tweetsScanned.toString()} icon={<SearchGlassIcon size={20} />} />
      <StatCard
        title="Toxic Blocked"
        value={stats.toxicBlocked.toString()}
        icon={<ToxicIcon size={20} />}
        trend={stats.toxicRate > 0 ? `${stats.toxicRate}% 7d rate` : deltaLabel}
        trendPositive={false}
      />
      <StatCard
        title="Spam Blocked"
        value={stats.spamBlocked.toString()}
        icon={<SpamIcon size={20} />}
        trend={stats.spamRate > 0 ? `${stats.spamRate}% 7d rate` : undefined}
        trendPositive={true}
      />
    </div>
  );
}
