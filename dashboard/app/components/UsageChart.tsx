'use client';

import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface ChartData {
  day: string;
  toxicBlocked: number;
  spamBlocked: number;
  timeSpent: number;
}

export default function UsageChart({ userId = 'demo' }: { userId?: string }) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<ChartData[]>([]);
  const [weeklyRates, setWeeklyRates] = useState<{ toxicRate: number; spamRate: number }>({
    toxicRate: 0,
    spamRate: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const fetchChartData = async () => {
      try {
        const response = await fetch(`/api/user?userId=${encodeURIComponent(userId)}`, {
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Failed to fetch stats');

        const result = await response.json();
        const dailyStats = result.user?.dailyStats || [];
        if (result.weeklySummary) {
          setWeeklyRates({
            toxicRate: result.weeklySummary.toxicRate || 0,
            spamRate: result.weeklySummary.spamRate || 0,
          });
        }

        const statsMap = new Map<string, any>();
        dailyStats.forEach((stat: any) => {
          if (stat.date) statsMap.set(stat.date, stat);
        });

        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const chartData: ChartData[] = [];
        const now = new Date();

        for (let i = 6; i >= 0; i--) {
          const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
          const dateStr = d.toISOString().split('T')[0];
          const stat = statsMap.get(dateStr);

          chartData.push({
            day: dayNames[d.getDay()],
            toxicBlocked: stat?.toxicBlocked || 0,
            spamBlocked: stat?.spamBlocked || 0,
            timeSpent: stat ? Math.floor((stat.timeSpent || 0) / 60) : 0,
          });
        }

        setData(chartData);
      } catch (err) {
        console.error('[UsageChart] Failed to fetch data:', err);
        setData(getDefaultChartData());
      } finally {
        setLoading(false);
      }
    };

    fetchChartData();
    const interval = setInterval(fetchChartData, 30000);
    return () => clearInterval(interval);
  }, [userId]);

  if (!mounted || loading) {
    return (
      <div className="w-full h-[300px] flex items-center justify-center text-slate-500">
        Loading chart...
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <h2 className="text-lg font-semibold text-white font-sans">Weekly Toxic &amp; Spam Breakdown</h2>
        <div className="flex gap-4 text-xs text-slate-400">
          <span>Toxic rate: <strong className="text-red-400">{weeklyRates.toxicRate}%</strong></span>
          <span>Spam rate: <strong className="text-amber-400">{weeklyRates.spamRate}%</strong></span>
        </div>
      </div>
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" axisLine={false} tickLine={false} dy={10} />
            <YAxis axisLine={false} tickLine={false} dx={-10} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: '#2a2a2a' }}
              contentStyle={{
                backgroundColor: '#1a1a1a',
                border: '1px solid #2a2a2a',
                borderRadius: '8px',
                color: '#f1f5f9',
              }}
              itemStyle={{ color: '#f1f5f9' }}
            />
            <Bar dataKey="toxicBlocked" name="Toxic Blocked" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={36} />
            <Bar dataKey="spamBlocked" name="Spam Blocked" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function getDefaultChartData(): ChartData[] {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const today = new Date();
  return Array.from({ length: 7 }).map((_, i) => {
    const date = new Date(today.getTime() - (6 - i) * 24 * 60 * 60 * 1000);
    return {
      day: dayNames[date.getDay()],
      toxicBlocked: 0,
      spamBlocked: 0,
      timeSpent: 0,
    };
  });
}
