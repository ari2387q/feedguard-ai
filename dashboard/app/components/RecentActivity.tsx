'use client';

import React, { useState, useEffect } from 'react';
import { ToxicIcon, SpamIcon, SearchGlassIcon, ClockIcon } from './Icons';

interface Activity {
  id: string;
  action: string;
  time: string;
  icon: React.ReactNode;
  timestamp: number;
}

/**
 * Component that displays recent activity feed based on daily stats changes
 */
export default function RecentActivity({ userId = 'demo' }: { userId?: string }) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchActivities();
    // Refresh every 30 seconds
    const interval = setInterval(fetchActivities, 30000);
    return () => clearInterval(interval);
  }, [userId]);

  const fetchActivities = async () => {
    try {
      const response = await fetch(`/api/user?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Failed to fetch stats');
      
      const result = await response.json();
      const dailyStats = result.user?.dailyStats || [];
      
      // Sort by date descending to get most recent first
      const sorted = [...dailyStats].sort((a, b) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      
      // Generate activities based on stats
      const newActivities: Activity[] = [];
      
      sorted.forEach((stat: any) => {
        const label = stat.date === new Date().toISOString().split('T')[0] ? 'Today' : stat.date;

        if ((stat.toxicBlocked || 0) > 0) {
          newActivities.push({
            id: `toxic-${stat.date}`,
            action: `Blocked ${stat.toxicBlocked} toxic/ragebait post${stat.toxicBlocked !== 1 ? 's' : ''}`,
            time: label,
            icon: <ToxicIcon size={15} />,
            timestamp: new Date(stat.date).getTime() + 2,
          });
        }

        if ((stat.spamBlocked || 0) > 0) {
          newActivities.push({
            id: `spam-${stat.date}`,
            action: `Filtered ${stat.spamBlocked} spam tweet${stat.spamBlocked !== 1 ? 's' : ''}`,
            time: label,
            icon: <SpamIcon size={15} />,
            timestamp: new Date(stat.date).getTime() + 1,
          });
        }

        if ((stat.tweetsScanned || 0) > 0) {
          newActivities.push({
            id: `scanned-${stat.date}`,
            action: `Scanned ${stat.tweetsScanned} tweet${stat.tweetsScanned !== 1 ? 's' : ''}`,
            time: label,
            icon: <SearchGlassIcon size={15} />,
            timestamp: new Date(stat.date).getTime(),
          });
        }

        if ((stat.timeSpent || 0) >= 60) {
          newActivities.push({
            id: `time-${stat.date}`,
            action: `Spent ${formatDuration(stat.timeSpent)} on X`,
            time: label,
            icon: <ClockIcon size={15} />,
            timestamp: new Date(stat.date).getTime(),
          });
        }
      });
      
      setActivities(newActivities.slice(0, 4)); // Show only 4 most recent
    } catch (err) {
      console.error('[RecentActivity] Failed to fetch activities:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-12 bg-surface-2 rounded-lg animate-pulse" />
        <div className="h-12 bg-surface-2 rounded-lg animate-pulse" />
        <div className="h-12 bg-surface-2 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-slate-500">
        <p className="text-sm">No activity yet. Start using FeedGuard!</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {activities.map((item) => (
        <div key={item.id} className="flex items-start gap-3">
          <div className="flex-shrink-0 w-8 h-8 bg-surface-2 rounded-full flex items-center justify-center text-sm border border-border">
            {item.icon}
          </div>
          <div>
            <p className="text-sm font-medium text-slate-200 font-sans">{item.action}</p>
            <p className="text-xs text-slate-500 mt-0.5 font-sans">{item.time}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Format seconds into a readable duration
 */
function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}m` : `${h}h`;
}

/**
 * Get human-readable time difference from now
 */
function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  
  return date.toLocaleDateString();
}
