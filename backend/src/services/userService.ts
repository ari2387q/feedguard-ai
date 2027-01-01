import User from '../models/User';

export interface DailyStat {
  date: string;
  timeSpent: number;
  filtered: number;
  tweetsScanned: number;
  toxicBlocked: number;
  spamBlocked: number;
}

export interface UpsertPayload {
  userId: string;
  videosFiltered?: number;
  tweetsScanned?: number;
  toxicBlocked?: number;
  spamBlocked?: number;
  timeSpent?: number;
}

export interface WeeklySummary {
  toxicBlocked: number;
  spamBlocked: number;
  tweetsScanned: number;
  timeSpent: number;
  toxicRate: number;
  spamRate: number;
  prevWeekBlocked: number;
  blockedDeltaPct: number | null;
}

export function computeWeeklySummary(dailyStats: DailyStat[], now = new Date()): WeeklySummary {
  const byDate = new Map<string, DailyStat>();
  for (const d of dailyStats) {
    if (d?.date) byDate.set(d.date, d);
  }

  let toxicBlocked = 0;
  let spamBlocked = 0;
  let tweetsScanned = 0;
  let timeSpent = 0;
  let prevWeekBlocked = 0;

  for (let i = 0; i < 7; i++) {
    const dt = new Date(now.getTime() - i * 86400000).toISOString().split('T')[0];
    const s = byDate.get(dt);
    if (s) {
      toxicBlocked += s.toxicBlocked || 0;
      spamBlocked += s.spamBlocked || 0;
      tweetsScanned += s.tweetsScanned || 0;
      timeSpent += s.timeSpent || 0;
    }
  }

  for (let i = 7; i < 14; i++) {
    const dt = new Date(now.getTime() - i * 86400000).toISOString().split('T')[0];
    const s = byDate.get(dt);
    if (s) {
      prevWeekBlocked += (s.toxicBlocked || 0) + (s.spamBlocked || 0);
    }
  }

  const currentBlocked = toxicBlocked + spamBlocked;
  const toxicRate = tweetsScanned > 0 ? Math.round((toxicBlocked / tweetsScanned) * 1000) / 10 : 0;
  const spamRate = tweetsScanned > 0 ? Math.round((spamBlocked / tweetsScanned) * 1000) / 10 : 0;
  const blockedDeltaPct =
    prevWeekBlocked > 0
      ? Math.round(((currentBlocked - prevWeekBlocked) / prevWeekBlocked) * 100)
      : null;

  return {
    toxicBlocked,
    spamBlocked,
    tweetsScanned,
    timeSpent,
    toxicRate,
    spamRate,
    prevWeekBlocked,
    blockedDeltaPct,
  };
}

/**
 * Service layer for user operations.
 * Uses atomic MongoDB updates so concurrent extension requests never overwrite each other.
 */
export const userService = {
  upsertUserStats: async (payload: UpsertPayload) => {
    const {
      userId,
      videosFiltered = 0,
      tweetsScanned = 0,
      toxicBlocked = 0,
      spamBlocked = 0,
      timeSpent = 0,
    } = payload;

    const today = new Date().toISOString().split('T')[0];

    // Step 1: Atomically increment top-level totals + today's dailyStats entry if it exists
    let user = await User.findOneAndUpdate(
      { userId, 'dailyStats.date': today },
      {
        $inc: {
          videosFiltered,
          tweetsScanned,
          toxicBlocked,
          spamBlocked,
          timeSpent,
          'dailyStats.$.timeSpent': timeSpent,
          'dailyStats.$.filtered': videosFiltered,
          'dailyStats.$.tweetsScanned': tweetsScanned,
          'dailyStats.$.toxicBlocked': toxicBlocked,
          'dailyStats.$.spamBlocked': spamBlocked,
        },
      },
      { new: true }
    );

    if (!user) {
      // Step 2: Either user doesn't exist yet, or today's entry doesn't exist yet
      user = await User.findOneAndUpdate(
        { userId },
        {
          $inc: {
            videosFiltered,
            tweetsScanned,
            toxicBlocked,
            spamBlocked,
            timeSpent,
          },
          $push: {
            dailyStats: {
              $each: [
                {
                  date: today,
                  timeSpent,
                  filtered: videosFiltered,
                  tweetsScanned,
                  toxicBlocked,
                  spamBlocked,
                },
              ],
              $slice: -90,
            },
          },
        },
        { new: true, upsert: true }
      );
    }

    return user;
  },

  getUserStats: async (userId: string) => {
    return User.findOne({ userId }).lean();
  },
};
