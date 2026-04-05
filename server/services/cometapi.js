const COMET_BASE = (process.env.COMET_API_BASE || 'https://api.cometapi.com/v1').replace(/\/$/, '');
const COMET_KEY = process.env.COMET_API_KEY;

const AVAILABLE_MODELS = [
  {
    id: 'claude-opus-4-6',
    label: 'Claude Opus 4.6',
    provider: 'Anthropic',
    tier: 'premium',
    badge: 'Deep reasoning & agents',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 1_000_000,
  },
  {
    id: 'claude-sonnet-4-6',
    label: 'Claude Sonnet 4.6',
    provider: 'Anthropic',
    tier: 'balanced',
    badge: 'Fast balanced',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 200_000,
  },
  {
    id: 'claude-sonnet-4-6-thinking',
    label: 'Claude Sonnet 4.6 (thinking)',
    provider: 'Anthropic',
    tier: 'reasoning',
    badge: 'Extended reasoning',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 200_000,
  },
  {
    id: 'gpt-5.4',
    label: 'GPT-5.4',
    provider: 'OpenAI',
    tier: 'premium',
    badge: 'Alias (latest)',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 1_050_000,
  },
  {
    id: 'gpt-5.4-2026-03-05',
    label: 'GPT-5.4 (snapshot)',
    provider: 'OpenAI',
    tier: 'premium',
    badge: 'Stable snapshot',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 1_050_000,
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro',
    provider: 'Google',
    tier: 'premium',
    badge: 'Multimodal preview',
    supportsResearch: true,
    supportsStreaming: true,
    contextWindow: 1_048_576,
  },
];

const ALLOWED_IDS = new Set(AVAILABLE_MODELS.map((m) => m.id));

function isAllowedModel(model) {
  return typeof model === 'string' && ALLOWED_IDS.has(model);
}

function defaultMaxTokens(model, streaming) {
  if (model && model.startsWith('gpt-5')) return streaming ? 8192 : 4096;
  return streaming ? 8192 : 4096;
}

function assertKey() {
  if (!COMET_KEY) {
    throw new Error('COMET_API_KEY is not configured');
  }
}

/**
 * Non-streaming chat completion (OpenAI-compatible Chat Completions on CometAPI).
 */
async function chatCompletion({
  model,
  messages,
  temperature = 0.7,
  maxTokens,
}) {
  assertKey();
  if (!isAllowedModel(model)) {
    throw new Error('Unsupported model');
  }
  const max_tokens = maxTokens ?? defaultMaxTokens(model, false);

  const response = await fetch(`${COMET_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${COMET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens,
      stream: false,
    }),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`CometAPI error ${response.status}: ${text.slice(0, 500)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('CometAPI returned invalid JSON');
  }

  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new Error('CometAPI response missing message content');
  }
  return content;
}

/**
 * Streaming chat completion — returns the raw fetch Response (caller reads body with getReader).
 */
async function chatCompletionStream({
  model,
  messages,
  temperature = 0.7,
  maxTokens,
  signal,
}) {
  assertKey();
  if (!isAllowedModel(model)) {
    throw new Error('Unsupported model');
  }
  const max_tokens = maxTokens ?? defaultMaxTokens(model, true);

  const response = await fetch(`${COMET_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${COMET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens,
      stream: true,
    }),
    signal,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`CometAPI stream error ${response.status}: ${err.slice(0, 500)}`);
  }

  if (!response.body) {
    throw new Error('CometAPI response has no body');
  }

  return response;
}

module.exports = {
  AVAILABLE_MODELS,
  isAllowedModel,
  chatCompletion,
  chatCompletionStream,
};
