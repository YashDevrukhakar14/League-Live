import express from 'express';
import { handleStoreRequest } from './store.mjs';

const app = express();
app.use(express.json({ limit: '64kb' }));

const PORT = Number(process.env.AI_PORT || 8787);
const API_KEY = process.env.ANTHROPIC_API_KEY || '';

app.all('/api/store/*', (req, res) => {
  const subPath = '/' + (req.params[0] || '');
  const out = handleStoreRequest(req.method.toUpperCase(), subPath, req.body);
  res.status(out.status).json(out.body);
});

app.get('/api/ai/status', (_req, res) => {
  res.json({ available: Boolean(API_KEY) });
});

app.post('/api/ai/rewrite', async (req, res) => {
  if (!API_KEY) {
    return res.json({ available: false, rewritten: null });
  }

  const { templateText, facts, level } = req.body ?? {};
  if (typeof templateText !== 'string' || !facts) {
    return res.status(400).json({ available: true, error: 'Missing templateText or facts' });
  }

  try {
    const prompt = [
      `Rewrite this cricket replay summary for a "${level}" level fan in 1-2 crisp sentences.`,
      `STRICT RULE: You may ONLY use numbers that already appear in the JSON facts below. Do not invent or round any new numbers.`,
      `Facts: ${JSON.stringify(facts)}`,
      `Template: ${templateText}`,
    ].join('\n');

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-latest',
        max_tokens: 180,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      return res.json({ available: false, rewritten: null });
    }

    const json = await response.json();
    const rewritten = json?.content?.[0]?.text ?? null;
    return res.json({ available: true, rewritten });
  } catch {
    return res.json({ available: false, rewritten: null });
  }
});

app.listen(PORT, () => {
  console.log(
    `[League Live AI Server] listening on http://localhost:${PORT} (ANTHROPIC_API_KEY ${API_KEY ? 'configured' : 'not set - template mode'})`,
  );
});
