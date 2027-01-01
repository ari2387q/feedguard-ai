import React from 'react';
import DashboardClient from './components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string }>;
}) {
  const params = await searchParams;
  const userId = params?.userId?.trim() || undefined;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <header className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-white mb-2 font-sans">
          Dashboard
        </h1>
        <p className="text-slate-400 font-sans">
          Overview of your digital wellbeing and weekly feed curation.
        </p>
      </header>

      <DashboardClient initialUserId={userId} />
    </div>
  );
}
