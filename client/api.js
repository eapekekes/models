export async function fetchModels() {
  const res = await fetch('/api/chat/models');
  if (!res.ok) throw new Error('Не удалось загрузить список моделей');
  return res.json();
}

export function buildStreamUrl({ model, message, history }) {
  let prior = history;
  const last = prior[prior.length - 1];
  if (last?.role === 'assistant' && last.content === '') {
    prior = prior.slice(0, -1);
  }
  const historyToSend = prior.slice(0, -1);
  const historyJson = JSON.stringify(historyToSend);
  const historyB64 = btoa(
    unescape(encodeURIComponent(historyJson)),
  );
  const params = new URLSearchParams({
    model,
    message,
    history: historyB64,
  });
  return `/api/stream?${params.toString()}`;
}

export async function runResearch({ query, model, signal, onEvent }) {
  const res = await fetch('/api/research', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, model }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const payload = line.slice(6).trim();
      if (!payload) continue;
      let data;
      try {
        data = JSON.parse(payload);
      } catch {
        continue;
      }
      onEvent(data);
    }
  }
}
