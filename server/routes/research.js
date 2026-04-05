const express = require('express');
const { deepResearch } = require('../services/deepResearch');
const { isAllowedModel } = require('../services/cometapi');

const router = express.Router();

const MAX_QUERY_LEN = 8000;

router.post('/', async (req, res) => {
  const { query, model } = req.body || {};

  if (!query || !model) {
    return res.status(400).json({ error: 'query and model are required' });
  }

  if (!isAllowedModel(model)) {
    return res.status(400).json({ error: 'Unsupported model' });
  }

  if (typeof query !== 'string' || query.length > MAX_QUERY_LEN) {
    return res.status(400).json({ error: 'query too long' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const send = (data) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await deepResearch({
      query,
      model,
      onProgress: (progress) => send({ type: 'progress', ...progress }),
    });

    send({ type: 'result', report: result.report, sources: result.sources });
    send({ type: 'done' });
  } catch (err) {
    send({ type: 'error', message: err.message || 'Research failed' });
  } finally {
    if (!res.writableEnded) res.end();
  }

  req.on('close', () => {
    if (!res.writableEnded) res.end();
  });
});

module.exports = router;
