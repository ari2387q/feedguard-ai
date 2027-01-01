import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { userService, computeWeeklySummary } from '../services/userService';

export interface UserStatsBody {
  userId: string;
  videosFiltered?: number;
  tweetsScanned?: number;
  toxicBlocked?: number;
  spamBlocked?: number;
  timeSpent?: number;
}

function nonNegativeInt(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return 0;
  return Math.min(Math.floor(val), 100000);
}

/**
 * POST /api/user
 * Controller that handles user stats upsert.
 * Validates input and delegates to service layer.
 */
export const userController = {
  upsertStats: async (
    req: Request<unknown, unknown, UserStatsBody>,
    res: Response
  ): Promise<void> => {
    if (mongoose.connection.readyState !== 1) {
      res.status(503).json({ error: 'Database is not connected.' });
      return;
    }

    try {
      const { userId, videosFiltered, tweetsScanned, toxicBlocked, spamBlocked, timeSpent } =
        req.body ?? {};

      if (!userId || typeof userId !== 'string' || userId.length > 128) {
        res.status(400).json({ error: 'Missing or invalid "userId" field.' });
        return;
      }

      const user = await userService.upsertUserStats({
        userId: userId.trim(),
        videosFiltered: nonNegativeInt(videosFiltered),
        tweetsScanned: nonNegativeInt(tweetsScanned),
        toxicBlocked: nonNegativeInt(toxicBlocked),
        spamBlocked: nonNegativeInt(spamBlocked),
        timeSpent: nonNegativeInt(timeSpent),
      });

      res.json({ success: true, user });
    } catch (err) {
      console.error('[userController.upsertStats] Error:', err);
      res.status(500).json({ error: 'Failed to save user stats.' });
    }
  },

  /**
   * GET /api/user?userId=<id>
   * Controller that retrieves user stats by userId along with a 7-day weekly summary.
   */
  getStats: async (req: Request, res: Response): Promise<void> => {
    if (mongoose.connection.readyState !== 1) {
      res.status(503).json({ error: 'Database is not connected.' });
      return;
    }

    try {
      const userId = req.query.userId as string | undefined;

      if (!userId || !userId.trim()) {
        res.status(400).json({ error: 'Missing "userId" query parameter.' });
        return;
      }

      const user = await userService.getUserStats(userId.trim());

      if (!user) {
        res.json({
          user: {
            userId: userId.trim(),
            videosFiltered: 0,
            tweetsScanned: 0,
            toxicBlocked: 0,
            spamBlocked: 0,
            timeSpent: 0,
            dailyStats: [],
          },
          weeklySummary: computeWeeklySummary([]),
        });
        return;
      }

      const weeklySummary = computeWeeklySummary(user.dailyStats || []);
      res.json({ user, weeklySummary });
    } catch (err) {
      console.error('[userController.getStats] Error:', err);
      res.status(500).json({ error: 'Failed to retrieve user data.' });
    }
  },
};
