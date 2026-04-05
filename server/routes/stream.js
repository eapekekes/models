const express = require('express');
const { chatCompletionStream, isAllowedModel } = require('../services/cometapi');

const router = express.Router();

const MAX_MESSAGE_LEN = 32000;

function extractDeltaContent(parsed) {
  const delta = parsed.choices?.[0]?.delta;
  if (!delta) return '';
  const c = delta.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    return c
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  return '';
}

router.get('/', async (req, res) => {
  const { model, message, history } = req.query;

  if (!model || !message) {
    return res.status(400).json({ error: 'model and message are required' });
  }

  if (!isAllowedModel(model)) {
    return res.status(400).json({ error: 'Unsupported model' });
  }

  if (typeof message !== 'string' || message.length > MAX_MESSAGE_LEN) {
    return res.status(400).json({ error: 'message too long' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const sendEvent = (data) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const messages = [
    {
      role: 'system',
      content:
        'You are a helpful AI assistant. Provide clear, accurate, and well-structured responses. Use markdown when appropriate.',
    },
  ];

  if (history) {
    try {
      const json = Buffer.from(String(history), 'base64').toString('utf8');
      const hist = JSON.parse(json);
      if (Array.isArray(hist)) {
        for (const m of hist) {
          if (
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
          ) {
            messages.push({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_LEN) });
          }
        }
      }
    } catch {
      /* ignore invalid history */
    }
  }

  messages.push({ role: 'user', content: message });

  const abortController = new AbortController();
  const onClose = () => abortController.abort();
  req.on('close', onClose);

  try {
    const upstream = await chatCompletionStream({
      model,
      messages,
      signal: abortController.signal,
    });

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') {
          sendEvent({ type: 'done' });
          req.removeListener('close', onClose);
          return res.end();
        }
        try {
          const parsed = JSON.parse(data);
          const delta = extractDeltaContent(parsed);
          if (delta) sendEvent({ type: 'token', content: delta });
        } catch {
          /* skip non-JSON lines */
        }
      }
    }

    sendEvent({ type: 'done' });
  } catch (err) {
    if (err.name === 'AbortError') {
      sendEvent({ type: 'done' });
    } else {
      sendEvent({
        type: 'error',
        message: err.message || 'Stream failed',
      });
    }
  } finally {
    req.removeListener('close', onClose);
    if (!res.writableEnded) res.end();
  }
});

module.exports = router;
