import express from 'express';
import { corsMiddleware } from './middleware/corsconfig';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import summarizeRouter from './routes/summarize';
import analyzeRouter from './routes/analyze';
import userRouter from './routes/user';
import spamRouter from './routes/spam';
import toxicRouter from './routes/toxic';
import classifyRouter from './routes/classify';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(corsMiddleware);
app.use(express.json({ limit: '1mb' }));

app.use('/api/summarize', summarizeRouter);
app.use('/api/analyze', analyzeRouter);
app.use('/api/user', userRouter);
app.use('/api/spam', spamRouter);
app.use('/api/toxic', toxicRouter);
app.use('/api/classify', classifyRouter);
/** Root route for quick browser checks */
app.get('/', (_req, res) => {
  res.json({ status: 'FeedGuard backend', api: '/api/health' });
});

/** Health-check endpoint (also pings ML service to prevent cold starts) */
app.get('/api/health', async (_req, res) => {
  const mlUrl = process.env.ML_SERVICE_URL;
  let mlStatus = 'unconfigured';

  if (mlUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const mlRes = await fetch(mlUrl, { signal: controller.signal });
      clearTimeout(timer);
      mlStatus = mlRes.ok ? 'ok' : `error:${mlRes.status}`;
    } catch {
      mlStatus = 'waking';
    }
  }

  res.json({ status: 'ok', ml: mlStatus, timestamp: new Date().toISOString() });
});

async function start(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;

  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri);
      console.log('✅ Connected to MongoDB');
    } catch (err) {
      console.error('❌ MongoDB connection error:', err);
      console.warn('⚠️  Server will start without database connectivity.');
    }
  } else {
    console.warn('⚠️  MONGODB_URI not set — running without database.');
  }

  app.listen(PORT, () => {
    console.log(`🚀 FeedGuard backend running on http://localhost:${PORT}`);
  });
}

start();

export default app;
