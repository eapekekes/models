# Документация: AI-чат с глубоким исследованием на CometAPI + Railway

## Обзор архитектуры

Проект представляет собой веб-приложение по типу Perplexity: чат-интерфейс с поддержкой нескольких LLM-моделей через CometAPI, функцией глубокого исследования (Deep Research) и стриминговым выводом ответов. Деплой осуществляется на Railway.

### Стек технологий

| Компонент | Технология | Назначение |
|-----------|-----------|-----------|
| Backend | Node.js + Express | API-сервер, проксирование CometAPI |
| Frontend | Vanilla JS + HTML/CSS | Интерфейс чата |
| Streaming | Server-Sent Events (SSE) | Real-time стриминг токенов |
| API Gateway | CometAPI | Доступ к 500+ LLM-моделям |
| Hosting | Railway | Деплой и хостинг |
| Поиск (Deep Research) | Tavily API или SearXNG | Веб-поиск для глубокого анализа |

---

## Структура проекта

```
ai-chat/
├── server/
│   ├── index.js             # Точка входа Express-сервера
│   ├── routes/
│   │   ├── chat.js          # POST /api/chat — обычный чат
│   │   ├── stream.js        # GET  /api/stream — SSE стриминг
│   │   └── research.js      # POST /api/research — Deep Research
│   ├── services/
│   │   ├── cometapi.js      # Обёртка над CometAPI
│   │   ├── search.js        # Веб-поиск (Tavily / SearXNG)
│   │   └── deepResearch.js  # Логика итеративного исследования
│   └── middleware/
│       └── rateLimit.js     # Rate limiting
├── client/
│   ├── index.html           # SPA-интерфейс
│   ├── style.css            # Стили
│   └── app.js               # Логика фронтенда
├── .env.example             # Шаблон переменных окружения
├── package.json
├── Dockerfile               # Для Railway
└── railway.toml             # Конфигурация Railway
```

---

## Шаг 1: Настройка проекта

### 1.1 Инициализация

```bash
mkdir ai-chat && cd ai-chat
npm init -y
npm install express cors dotenv node-fetch eventsource-parser
npm install --save-dev nodemon
```

### 1.2 package.json — скрипты

```json
{
  "scripts": {
    "start": "node server/index.js",
    "dev": "nodemon server/index.js"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
```

### 1.3 Переменные окружения (.env)

```env
COMET_API_KEY=your_cometapi_key_here
COMET_API_BASE=https://api.cometapi.com/v1
TAVILY_API_KEY=your_tavily_key_here   # для Deep Research
PORT=3000
NODE_ENV=development
```

---

## Шаг 2: Backend — Express-сервер

### 2.1 server/index.js — точка входа

```javascript
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const chatRouter = require('./routes/chat');
const streamRouter = require('./routes/stream');
const researchRouter = require('./routes/research');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Статика фронтенда
app.use(express.static(path.join(__dirname, '../client')));

// API-роуты
app.use('/api/chat', chatRouter);
app.use('/api/stream', streamRouter);
app.use('/api/research', researchRouter);

// Health check для Railway
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Fallback на SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
```

### 2.2 server/services/cometapi.js — обёртка над CometAPI

CometAPI полностью совместим с OpenAI API — используется тот же интерфейс, но с другим base URL и API-ключом.

```javascript
const fetch = require('node-fetch');

const COMET_BASE = process.env.COMET_API_BASE || 'https://api.cometapi.com/v1';
const COMET_KEY = process.env.COMET_API_KEY;

// Список доступных моделей с группировкой
const AVAILABLE_MODELS = [
  // OpenAI
  { id: 'gpt-4o',          label: 'GPT-4o',            provider: 'OpenAI',    tier: 'premium' },
  { id: 'gpt-4o-mini',     label: 'GPT-4o Mini',       provider: 'OpenAI',    tier: 'fast' },
  { id: 'gpt-4.1',         label: 'GPT-4.1',           provider: 'OpenAI',    tier: 'premium' },
  // Anthropic
  { id: 'claude-opus-4-5', label: 'Claude Opus 4.5',   provider: 'Anthropic', tier: 'premium' },
  { id: 'claude-sonnet-4', label: 'Claude Sonnet 4',   provider: 'Anthropic', tier: 'balanced' },
  { id: 'claude-haiku-3-5',label: 'Claude Haiku 3.5',  provider: 'Anthropic', tier: 'fast' },
  // Google
  { id: 'gemini-2.5-pro',  label: 'Gemini 2.5 Pro',    provider: 'Google',    tier: 'premium' },
  { id: 'gemini-2.0-flash',label: 'Gemini 2.0 Flash',  provider: 'Google',    tier: 'fast' },
  // DeepSeek
  { id: 'deepseek-r1',     label: 'DeepSeek R1',       provider: 'DeepSeek',  tier: 'reasoning' },
  { id: 'deepseek-v3',     label: 'DeepSeek V3',       provider: 'DeepSeek',  tier: 'balanced' },
  // xAI
  { id: 'grok-4',          label: 'Grok 4',            provider: 'xAI',       tier: 'premium' },
  // Meta
  { id: 'llama-4-maverick',label: 'Llama 4 Maverick',  provider: 'Meta',      tier: 'balanced' },
];

/**
 * Обычный (не-стриминговый) запрос к CometAPI
 */
async function chatCompletion({ model, messages, temperature = 0.7, maxTokens = 4096 }) {
  const response = await fetch(`${COMET_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${COMET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: false,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`CometAPI error ${response.status}: ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Стриминговый запрос — возвращает поток ReadableStream чанков
 */
async function chatCompletionStream({ model, messages, temperature = 0.7, maxTokens = 8192 }) {
  const response = await fetch(`${COMET_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${COMET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`CometAPI stream error ${response.status}: ${err}`);
  }

  return response.body; // Node.js ReadableStream
}

module.exports = { chatCompletion, chatCompletionStream, AVAILABLE_MODELS };
```

### 2.3 server/routes/stream.js — SSE стриминг

```javascript
const express = require('express');
const router = express.Router();
const { chatCompletionStream } = require('../services/cometapi');

// GET /api/stream?model=gpt-4o&message=...&history=...
router.get('/', async (req, res) => {
  const { model, message, history } = req.query;

  if (!model || !message) {
    return res.status(400).json({ error: 'model and message are required' });
  }

  // Устанавливаем SSE-заголовки
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // важно для Railway/nginx

  const sendEvent = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    let messages = [];

    // Системный промпт
    messages.push({
      role: 'system',
      content: 'You are a helpful AI assistant. Provide clear, accurate, and well-structured responses. Use markdown for formatting when appropriate.',
    });

    // История диалога из query (base64 JSON)
    if (history) {
      try {
        const hist = JSON.parse(Buffer.from(history, 'base64').toString('utf8'));
        messages = messages.concat(hist);
      } catch (_) { /* игнорируем ошибки парсинга */ }
    }

    messages.push({ role: 'user', content: message });

    const stream = await chatCompletionStream({ model, messages });

    let buffer = '';

    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop(); // последняя неполная строка остаётся в буфере

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') {
            sendEvent({ type: 'done' });
            res.end();
            return;
          }
          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              sendEvent({ type: 'token', content: delta });
            }
          } catch (_) { /* пропускаем нераспарсенные строки */ }
        }
      }
    });

    stream.on('end', () => {
      sendEvent({ type: 'done' });
      res.end();
    });

    stream.on('error', (err) => {
      sendEvent({ type: 'error', message: err.message });
      res.end();
    });

    // Закрываем при дисконнекте клиента
    req.on('close', () => { res.end(); });

  } catch (err) {
    sendEvent({ type: 'error', message: err.message });
    res.end();
  }
});

module.exports = router;
```

### 2.4 server/services/search.js — веб-поиск для Deep Research

```javascript
const fetch = require('node-fetch');

const TAVILY_KEY = process.env.TAVILY_API_KEY;

/**
 * Поиск через Tavily API
 * Альтернатива: SearXNG self-hosted (бесплатно)
 */
async function searchWeb(query, maxResults = 5) {
  if (!TAVILY_KEY) {
    // Fallback: эмулируем поиск без ключа
    console.warn('TAVILY_API_KEY not set, returning mock search results');
    return [];
  }

  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: TAVILY_KEY,
      query,
      search_depth: 'advanced',
      max_results: maxResults,
      include_answer: true,
      include_raw_content: false,
    }),
  });

  if (!response.ok) throw new Error(`Tavily error: ${response.status}`);

  const data = await response.json();
  return data.results.map((r) => ({
    title: r.title,
    url: r.url,
    content: r.content,
    score: r.score,
  }));
}

module.exports = { searchWeb };
```

### 2.5 server/services/deepResearch.js — итеративное исследование

Логика Deep Research реализует несколько раундов поиска + синтез:

```javascript
const { chatCompletion } = require('./cometapi');
const { searchWeb } = require('./search');

/**
 * Глубокое исследование:
 * 1. Генерируем поисковые запросы по теме
 * 2. Ищем в вебе (параллельно)
 * 3. Синтезируем промежуточные выводы
 * 4. Генерируем финальный отчёт с источниками
 */
async function deepResearch({ query, model, onProgress }) {
  const steps = [];

  // --- Шаг 1: Генерация поисковых запросов ---
  onProgress({ step: 'planning', message: 'Планирование исследования...' });

  const planPrompt = `Ты — исследовательский ИИ. Для запроса пользователя составь 3-5 конкретных поисковых запроса на английском языке для максимально полного исследования темы. Отвечай ТОЛЬКО JSON массивом строк без комментариев.

Запрос: ${query}`;

  let searchQueriesRaw;
  try {
    searchQueriesRaw = await chatCompletion({
      model,
      messages: [{ role: 'user', content: planPrompt }],
      temperature: 0.3,
      maxTokens: 512,
    });
    // Извлечение JSON из ответа
    const jsonMatch = searchQueriesRaw.match(/\[[\s\S]*\]/);
    steps.searchQueries = jsonMatch ? JSON.parse(jsonMatch[0]) : [query];
  } catch (_) {
    steps.searchQueries = [query];
  }

  onProgress({ step: 'searching', message: `Поиск по ${steps.searchQueries.length} запросам...` });

  // --- Шаг 2: Параллельный поиск ---
  const searchResults = await Promise.allSettled(
    steps.searchQueries.map((q) => searchWeb(q, 4))
  );

  const allResults = searchResults
    .filter((r) => r.status === 'fulfilled')
    .flatMap((r) => r.value);

  // Дедупликация по URL
  const unique = Array.from(new Map(allResults.map((r) => [r.url, r])).values());
  steps.sources = unique.slice(0, 15);

  onProgress({ step: 'analyzing', message: 'Анализ найденных материалов...' });

  // --- Шаг 3: Синтез ---
  const sourcesText = steps.sources
    .map((s, i) => `[${i + 1}] ${s.title}\nURL: ${s.url}\n${s.content}`)
    .join('\n\n---\n\n');

  const synthesisPrompt = `Ты — аналитик. На основе найденных источников напиши подробный аналитический отчёт на РУССКОМ языке по запросу: "${query}".

Требования:
- Структурированный ответ с заголовками (Markdown)
- Ссылки на источники в формате [N] по тексту
- Выводы и итоги в конце
- Минимум 500 слов

ИСТОЧНИКИ:
${sourcesText}`;

  onProgress({ step: 'writing', message: 'Написание финального отчёта...' });

  const report = await chatCompletion({
    model,
    messages: [{ role: 'user', content: synthesisPrompt }],
    temperature: 0.5,
    maxTokens: 8192,
  });

  // --- Финал ---
  const sourcesList = steps.sources.map((s, i) => ({
    index: i + 1,
    title: s.title,
    url: s.url,
  }));

  return {
    report,
    sources: sourcesList,
    searchQueries: steps.searchQueries,
  };
}

module.exports = { deepResearch };
```

### 2.6 server/routes/research.js — Deep Research эндпоинт (SSE)

```javascript
const express = require('express');
const router = express.Router();
const { deepResearch } = require('../services/deepResearch');

// POST /api/research
router.post('/', async (req, res) => {
  const { query, model } = req.body;

  if (!query || !model) {
    return res.status(400).json({ error: 'query and model are required' });
  }

  // SSE-заголовки
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    const result = await deepResearch({
      query,
      model,
      onProgress: (progress) => send({ type: 'progress', ...progress }),
    });

    send({ type: 'result', report: result.report, sources: result.sources });
    send({ type: 'done' });
    res.end();
  } catch (err) {
    send({ type: 'error', message: err.message });
    res.end();
  }

  req.on('close', () => res.end());
});

module.exports = router;
```

### 2.7 server/routes/chat.js — список моделей

```javascript
const express = require('express');
const router = express.Router();
const { AVAILABLE_MODELS } = require('../services/cometapi');

// GET /api/chat/models
router.get('/models', (req, res) => {
  res.json({ models: AVAILABLE_MODELS });
});

module.exports = router;
```

---

## Шаг 3: Frontend

### 3.1 client/index.html — структура SPA

```html
<!DOCTYPE html>
<html lang="ru" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AI Research Chat</title>
  <link rel="stylesheet" href="style.css" />
  <!-- Marked.js для рендеринга Markdown -->
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <!-- Highlight.js для подсветки кода -->
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark.min.css" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>
</head>
<body>
  <!-- Sidebar -->
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-header">
      <svg class="logo" viewBox="0 0 32 32" fill="none" aria-label="AI Chat">
        <circle cx="16" cy="16" r="14" stroke="currentColor" stroke-width="2"/>
        <path d="M10 16 Q16 8 22 16 Q16 24 10 16Z" fill="currentColor"/>
      </svg>
      <span class="logo-text">AI Research</span>
    </div>
    <nav class="sidebar-nav">
      <button class="nav-btn active" data-mode="chat" onclick="setMode('chat')">
        💬 Чат
      </button>
      <button class="nav-btn" data-mode="research" onclick="setMode('research')">
        🔍 Deep Research
      </button>
    </nav>
    <div class="model-section">
      <label class="model-label">Модель</label>
      <select id="modelSelect" class="model-select"></select>
    </div>
    <div class="history-section">
      <div class="history-header">История</div>
      <div id="chatHistory" class="chat-history"></div>
    </div>
    <button class="new-chat-btn" onclick="newChat()">+ Новый чат</button>
  </aside>

  <!-- Main -->
  <main class="main">
    <!-- Chat mode -->
    <div id="chatMode" class="mode-panel">
      <div id="messages" class="messages"></div>
      <div class="input-area">
        <div class="input-wrapper">
          <textarea id="chatInput" class="chat-input" placeholder="Задайте вопрос..." rows="1"></textarea>
          <button id="sendBtn" class="send-btn" onclick="sendMessage()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 2L11 13M22 2L15 22 11 13 2 9l20-7z"/>
            </svg>
          </button>
        </div>
      </div>
    </div>

    <!-- Deep Research mode -->
    <div id="researchMode" class="mode-panel hidden">
      <div class="research-container">
        <h2 class="research-title">🔍 Глубокое исследование</h2>
        <p class="research-desc">Автоматический поиск, анализ и синтез информации из веб-источников</p>
        <div class="research-input-area">
          <textarea id="researchInput" class="research-input" placeholder="Введите тему для исследования..." rows="3"></textarea>
          <button id="researchBtn" class="research-btn" onclick="startResearch()">Начать исследование</button>
        </div>
        <div id="researchProgress" class="research-progress hidden"></div>
        <div id="researchResult" class="research-result hidden"></div>
      </div>
    </div>
  </main>

  <script src="app.js"></script>
</body>
</html>
```

### 3.2 client/app.js — логика фронтенда

```javascript
// ============================================================
// Состояние приложения
// ============================================================
let currentMode = 'chat';
let currentModel = 'gpt-4o';
let chatHistory = []; // { role, content }[]
let isStreaming = false;
let currentEventSource = null;

// ============================================================
// Инициализация
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  await loadModels();
  setupAutoResize();
  setupKeyboardShortcuts();
});

async function loadModels() {
  try {
    const res = await fetch('/api/chat/models');
    const { models } = await res.json();
    const select = document.getElementById('modelSelect');
    select.innerHTML = '';

    // Группировка по провайдеру
    const byProvider = models.reduce((acc, m) => {
      (acc[m.provider] = acc[m.provider] || []).push(m);
      return acc;
    }, {});

    for (const [provider, list] of Object.entries(byProvider)) {
      const group = document.createElement('optgroup');
      group.label = provider;
      list.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.label} (${m.tier})`;
        group.appendChild(opt);
      });
      select.appendChild(group);
    }

    select.value = currentModel;
    select.addEventListener('change', (e) => { currentModel = e.target.value; });
  } catch (err) {
    console.error('Failed to load models:', err);
  }
}

// ============================================================
// Чат — отправка и стриминг
// ============================================================
async function sendMessage() {
  const input = document.getElementById('chatInput');
  const message = input.value.trim();
  if (!message || isStreaming) return;

  input.value = '';
  input.style.height = 'auto';

  appendMessage('user', message);
  chatHistory.push({ role: 'user', content: message });

  const assistantEl = appendMessage('assistant', '');
  isStreaming = true;
  updateSendButton(true);

  // Кодируем историю (без текущего сообщения)
  const historyToSend = chatHistory.slice(0, -1);
  const historyB64 = btoa(unescape(encodeURIComponent(JSON.stringify(historyToSend))));

  const params = new URLSearchParams({
    model: currentModel,
    message,
    history: historyB64,
  });

  if (currentEventSource) currentEventSource.close();
  currentEventSource = new EventSource(`/api/stream?${params}`);

  let fullContent = '';

  currentEventSource.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === 'token') {
      fullContent += data.content;
      renderMessage(assistantEl, fullContent);
    } else if (data.type === 'done') {
      currentEventSource.close();
      isStreaming = false;
      updateSendButton(false);
      chatHistory.push({ role: 'assistant', content: fullContent });
      hljs.highlightAll();
    } else if (data.type === 'error') {
      currentEventSource.close();
      isStreaming = false;
      updateSendButton(false);
      renderMessage(assistantEl, `❌ Ошибка: ${data.message}`);
    }
  };

  currentEventSource.onerror = () => {
    currentEventSource.close();
    isStreaming = false;
    updateSendButton(false);
  };
}

function appendMessage(role, content) {
  const messages = document.getElementById('messages');
  const el = document.createElement('div');
  el.className = `message message-${role}`;

  const inner = document.createElement('div');
  inner.className = 'message-content';
  if (content) renderMessage(inner, content);
  el.appendChild(inner);

  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
  return inner;
}

function renderMessage(el, content) {
  el.innerHTML = marked.parse(content);
  const parent = el.closest('.messages');
  if (parent) parent.scrollTop = parent.scrollHeight;
}

function updateSendButton(loading) {
  const btn = document.getElementById('sendBtn');
  btn.disabled = loading;
  btn.innerHTML = loading
    ? '<span class="spinner"></span>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13M22 2L15 22 11 13 2 9l20-7z"/></svg>';
}

// ============================================================
// Deep Research
// ============================================================
async function startResearch() {
  const input = document.getElementById('researchInput');
  const query = input.value.trim();
  if (!query) return;

  const progressEl = document.getElementById('researchProgress');
  const resultEl = document.getElementById('researchResult');
  const btn = document.getElementById('researchBtn');

  btn.disabled = true;
  btn.textContent = 'Исследование...';
  progressEl.classList.remove('hidden');
  progressEl.innerHTML = '';
  resultEl.classList.add('hidden');

  const addProgress = (msg) => {
    const p = document.createElement('div');
    p.className = 'progress-item';
    p.textContent = msg;
    progressEl.appendChild(p);
  };

  try {
    const response = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, model: currentModel }),
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = JSON.parse(line.slice(6));

        if (data.type === 'progress') {
          addProgress(`${getStepEmoji(data.step)} ${data.message}`);
        } else if (data.type === 'result') {
          // Рендерим отчёт с источниками
          resultEl.classList.remove('hidden');
          let html = marked.parse(data.report);

          if (data.sources?.length) {
            html += '<div class="sources-section"><h3>📚 Источники</h3><ul>';
            data.sources.forEach((s) => {
              html += `<li><a href="${s.url}" target="_blank" rel="noopener">[${s.index}] ${s.title}</a></li>`;
            });
            html += '</ul></div>';
          }

          resultEl.innerHTML = html;
          hljs.highlightAll();
        } else if (data.type === 'done') {
          btn.disabled = false;
          btn.textContent = 'Начать исследование';
        } else if (data.type === 'error') {
          addProgress(`❌ Ошибка: ${data.message}`);
          btn.disabled = false;
          btn.textContent = 'Начать исследование';
        }
      }
    }
  } catch (err) {
    addProgress(`❌ ${err.message}`);
    btn.disabled = false;
    btn.textContent = 'Начать исследование';
  }
}

function getStepEmoji(step) {
  const map = { planning: '🧠', searching: '🔎', analyzing: '📊', writing: '✍️' };
  return map[step] || '⚙️';
}

// ============================================================
// UI-утилиты
// ============================================================
function setMode(mode) {
  currentMode = mode;
  document.getElementById('chatMode').classList.toggle('hidden', mode !== 'chat');
  document.getElementById('researchMode').classList.toggle('hidden', mode !== 'research');
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
}

function newChat() {
  chatHistory = [];
  document.getElementById('messages').innerHTML = '';
}

function setupAutoResize() {
  const ta = document.getElementById('chatInput');
  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
  });
}

function setupKeyboardShortcuts() {
  document.getElementById('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
}
```

---

## Шаг 4: Деплой на Railway

### 4.1 Dockerfile

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["node", "server/index.js"]
```

### 4.2 railway.toml

```toml
[build]
builder = "DOCKERFILE"
dockerfilePath = "Dockerfile"

[deploy]
healthcheckPath = "/health"
healthcheckTimeout = 30
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 3

[[services]]
name = "ai-chat"
```

### 4.3 Пошаговый деплой на Railway

1. **Создайте репозиторий на GitHub** и запушьте код:
   ```bash
   git init
   git add .
   git commit -m "initial commit"
   git remote add origin https://github.com/yourusername/ai-chat.git
   git push -u origin main
   ```

2. **Зарегистрируйтесь** на [railway.app](https://railway.app) и создайте новый проект.

3. **Подключите GitHub-репозиторий**: New Project → Deploy from GitHub repo → выберите `ai-chat`.

4. **Добавьте переменные окружения**: в Railway-проекте откройте сервис → вкладка Variables:
   ```
   COMET_API_KEY    = ваш_ключ_от_cometapi.com
   COMET_API_BASE   = https://api.cometapi.com/v1
   TAVILY_API_KEY   = ваш_ключ_от_tavily.com   (опционально)
   NODE_ENV         = production
   PORT             = 3000
   ```

5. **Сгенерируйте публичный домен**: Settings → Networking → Generate Domain.

6. Railway автоматически деплоит при каждом пуше в `main`.

### 4.4 Настройка кастомного домена (опционально)

В разделе Settings → Networking нажмите **Custom Domain**, добавьте ваш домен и настройте CNAME-запись у регистратора:
```
CNAME  chat  →  your-app.up.railway.app
```

---

## Шаг 5: Оптимизация и расширения

### 5.1 Кэширование результатов Deep Research

Для ускорения повторных запросов можно использовать in-memory кэш или Redis (Railway поддерживает Redis-сервис):

```javascript
// server/services/cache.js
const cache = new Map();
const TTL = 1000 * 60 * 60; // 1 час

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL) { cache.delete(key); return null; }
  return entry.value;
}

function setCached(key, value) {
  cache.set(key, { value, ts: Date.now() });
}

module.exports = { getCached, setCached };
```

### 5.2 Rate Limiting

Для Railway добавьте `express-rate-limit`:

```bash
npm install express-rate-limit
```

```javascript
// server/middleware/rateLimit.js
const rateLimit = require('express-rate-limit');

exports.chatLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 минута
  max: 20,              // 20 запросов с одного IP
  message: { error: 'Too many requests, please try again later.' },
});

exports.researchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,               // deep research — тяжёлая операция
});
```

Подключите в `index.js`:
```javascript
const { chatLimiter, researchLimiter } = require('./middleware/rateLimit');
app.use('/api/stream', chatLimiter);
app.use('/api/research', researchLimiter);
```

### 5.3 Добавление аутентификации (опционально)

Простейший API-ключ в заголовке для личного использования:

```javascript
// server/middleware/auth.js
module.exports = function auth(req, res, next) {
  const token = req.headers['x-access-token'];
  if (!process.env.ACCESS_TOKEN || token === process.env.ACCESS_TOKEN) {
    return next();
  }
  res.status(401).json({ error: 'Unauthorized' });
};
```

Добавьте `ACCESS_TOKEN=your_secret` в Railway Variables.

---

## Шаг 6: Тестирование

### 6.1 Локальный запуск

```bash
# Создайте .env файл (скопируйте из .env.example)
cp .env.example .env
# Заполните API-ключи

npm run dev
# Откройте http://localhost:3000
```

### 6.2 Тест стриминга через curl

```bash
curl -N "http://localhost:3000/api/stream?model=gpt-4o&message=Hello"
```

### 6.3 Тест Deep Research через curl

```bash
curl -X POST http://localhost:3000/api/research \
  -H "Content-Type: application/json" \
  -d '{"query":"квантовые компьютеры 2025","model":"gpt-4o"}'
```

---

## Таблица: сравнение режимов работы

| Параметр | Обычный чат | Deep Research |
|----------|-------------|---------------|
| Скорость | ~2-5 сек | ~30-90 сек |
| Источники | Нет | Веб (Tavily) |
| Токены | ~4k | ~8-16k |
| Поддержка истории | Да | Нет |
| Стоимость API | Низкая | Средняя |

---

## Часто задаваемые вопросы

**Q: CometAPI использует OpenAI-совместимый интерфейс?**
Да — CometAPI предоставляет унифицированный API, совместимый с форматом OpenAI `/v1/chat/completions`. Достаточно изменить `baseURL` и ключ.

**Q: Как добавить новую модель?**
Добавьте объект в массив `AVAILABLE_MODELS` в `cometapi.js` с полями `id` (строка модели из CometAPI), `label`, `provider`, `tier`.

**Q: Что если Tavily недоступен?**
В `search.js` реализован fallback — при отсутствии ключа поиск пропускается и Deep Research работает только на основе знаний модели.

**Q: Как контролировать расходы?**
Railway → Variables добавьте `MAX_TOKENS_PER_REQUEST=4096`. В CometAPI Dashboard настройте лимиты расходов и алерты по бюджету.

