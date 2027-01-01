import React from 'react';
import type { DailyStats } from '../App';
import { ToxicIcon, SpamIcon } from './Icons';

/** Props for the Stats component */
interface StatsProps {
  /** Today's aggregated usage statistics */
  stats: DailyStats;
}

/** A single stat tile configuration */
interface StatTile {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
  bg: string;
}

/**
 * Renders stat cards showing today's toxic and spam blocked counts.
 */
const Stats: React.FC<StatsProps> = ({ stats }) => {
  const tiles: StatTile[] = [
    {
      icon: <ToxicIcon size={18} color="#34d399" />,
      label: 'Toxic Blocked',
      value: String(stats.toxicBlocked),
      color: '#34d399',
      bg: 'rgba(52,211,153,0.08)',
    },
    {
      icon: <SpamIcon size={18} color="#f87171" />,
      label: 'Spam Blocked',
      value: String(stats.spamBlocked ?? 0),
      color: '#f87171',
      bg: 'rgba(239,68,68,0.08)',
    },
  ];

  return (
    <div style={styles.grid}>
      {tiles.map((tile) => (
        <div
          key={tile.label}
          style={{ ...styles.card, background: tile.bg, border: `1px solid ${tile.color}22` }}
          title={`${tile.label}: ${tile.value}`}
        >
          <span style={styles.tileIcon}>{tile.icon}</span>
          <span style={{ ...styles.tileValue, color: tile.color }}>{tile.value}</span>
          <span style={styles.tileLabel}>{tile.label}</span>
        </div>
      ))}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 6,
    paddingTop: 2,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: '9px 8px',
    borderRadius: 10,
    cursor: 'default',
    transition: 'transform 0.15s ease',
  },
  tileIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileValue: {
    fontSize: 16,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: '-0.5px',
  },
  tileLabel: {
    fontSize: 10,
    color: 'var(--muted)',
    fontWeight: 500,
    textAlign: 'center' as const,
  },
};

export default Stats;
