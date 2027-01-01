import { Router } from 'express';

const router = Router();

router.post('/', async (req, res) => {
  const { text } = req.body ?? {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Missing or invalid "text" field.' });
    return;
  }
  if (text.length > 5000) {
    res.status(400).json({ error: 'Text exceeds maximum length of 5000 characters.' });
    return;
  }

  const mlUrl = process.env.ML_SERVICE_URL;
  if (!mlUrl) {
    res.status(503).json({ error: 'ML service URL is not configured.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${mlUrl}/predict-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });

    if (!response.ok) {
      res.status(502).json({ error: `ML service returned ${response.status}` });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('[classify] Error:', err);
    res.status(502).json({ error: 'Classification failed' });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
