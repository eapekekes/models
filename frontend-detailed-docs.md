# Очень подробная документация по фронтенду AI-чат-сайта на CometAPI

Этот документ описывает фронтенд для AI-сайта в стиле Perplexity: чат, выбор моделей, глубокое исследование, потоковый вывод ответов, история сессий, управление состоянием, UX-паттерны и рекомендации по производительности.

## 1. Цели фронтенда

Фронтенд должен решать сразу несколько задач:

- давать быстрый и понятный интерфейс для обычного чата;
- позволять пользователю переключать модели без перезагрузки страницы;
- поддерживать режим Deep Research с отдельным UX-потоком;
- показывать потоковую генерацию ответа в реальном времени;
- отображать markdown, код, таблицы, списки и ссылки на источники;
- оставаться быстрым, адаптивным и удобным на десктопе и мобильных устройствах.

По UX такой интерфейс ближе не к обычному мессенджеру, а к "answer engine" с акцентом на ясный ввод, быстрый model switcher и режимы работы в одной точке ввода [web:20][web:21]. Для потоковой генерации на фронтенде лучше использовать стандартный паттерн SSE/EventSource или парсинг SSE-потока через `fetch` reader, потому что браузер уже умеет работать с `text/event-stream` без постоянного polling [web:25][web:31].

## 2. Основной UX-сценарий

У пользователя должны быть два главных сценария:

1. **Обычный чат** — быстрый вопрос, ответ стримится по токенам.
2. **Deep Research** — длительный сценарий, где пользователь видит стадии: планирование, поиск, анализ, синтез, итоговый отчёт.

Лучше держать эти сценарии в одном приложении, но визуально разделить их на два режима, потому что паттерны взаимодействия у них разные [web:24][web:26]. В обычном чате пользователь ожидает минимальную задержку и короткий путь от ввода к ответу, а в Deep Research — прозрачность прогресса, статус шагов и отдельный блок результатов с источниками [web:23][web:26].

## 3. Информационная архитектура

Рекомендуемая структура интерфейса:

- левый sidebar;
- центральная зона контента;
- единая точка выбора модели;
- отдельный composer для чата;
- отдельная панель Deep Research;
- блок истории;
- блок настроек;
- отображение источников и статусов.

### 3.1 Sidebar

Sidebar должен содержать:

- логотип;
- переключатель режимов: Chat / Deep Research;
- выбор модели;
- список прошлых сессий;
- кнопку нового чата;
- кнопку открытия настроек.

Sidebar особенно полезен на десктопе, потому что позволяет держать режимы, историю и model switcher в постоянной доступности. При этом на мобильном он должен сворачиваться в off-canvas drawer, чтобы не забирать основную ширину у контента.

### 3.2 Main area

Центральная часть экрана делится на два состояния:

- **Chat View** — поток сообщений;
- **Research View** — форма запроса, прогресс, финальный отчёт, источники.

Для пользователя это должно выглядеть как одно приложение, а не как две отдельные страницы. Лучше переключать состояние через CSS-классы и клиентское состояние, а не через полный reload.

## 4. Компонентная модель фронтенда

Даже если фронтенд пишется на vanilla JS, его стоит проектировать как набор независимых компонентов.

### 4.1 Компоненты верхнего уровня

- `AppShell`
- `Sidebar`
- `ModeSwitcher`
- `ModelSelector`
- `ChatView`
- `ResearchView`
- `MessageList`
- `MessageItem`
- `Composer`
- `ProgressTimeline`
- `ResearchReport`
- `SourcesList`
- `SessionHistory`
- `SettingsPanel`
- `Toast`
- `Modal`

### 4.2 Логическое разделение файлов

Рекомендуемая структура фронтенда:

```text
client/
├── index.html
├── style.css
├── app.js
├── state.js
├── api.js
├── ui/
│   ├── chat.js
│   ├── research.js
│   ├── sidebar.js
│   ├── messages.js
│   ├── composer.js
│   └── settings.js
└── utils/
    ├── markdown.js
    ├── storage.js
    ├── dom.js
    └── formatters.js
```

Даже без React это делает код предсказуемым и уменьшает связность между частями. Особенно важно не смешивать API-вызовы, DOM-рендеринг и состояние в одном длинном файле.

## 5. HTML-структура страницы

Ниже рекомендуемый каркас `index.html`:

```html
<body>
  <div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <div class="brand"></div>
      <div class="mode-switcher"></div>
      <div class="model-selector"></div>
      <div class="session-history"></div>
      <div class="sidebar-footer"></div>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <button class="mobile-menu-btn"></button>
        <div class="topbar-model-pill"></div>
        <div class="topbar-actions"></div>
      </header>

      <section id="chatView" class="view view-chat"></section>
      <section id="researchView" class="view view-research hidden"></section>
    </main>
  </div>
</body>
```

### 5.1 Почему именно так

Такой каркас даёт:

- фиксированную навигацию слева;
- независимую основную область;
- возможность держать sticky composer внизу;
- отдельные контейнеры под chat и research;
- хорошую основу для мобильной адаптации.

Perplexity-подобные интерфейсы выигрывают от максимально упрощённой input bar и видимого выбранного режима/модели прямо рядом с композером [web:20][web:21]. Поэтому часть состояния модели и режима желательно дублировать не только в sidebar, но и в верхней/нижней управляющей панели.

## 6. Дизайн-система фронтенда

Ниже рекомендуемая система токенов для чата.

### 6.1 CSS-переменные

```css
:root {
  --bg: #0b0d12;
  --surface: #11141b;
  --surface-2: #171b24;
  --surface-3: #1d2330;
  --border: rgba(255,255,255,0.08);
  --text: #eef2ff;
  --text-muted: #a9b1c7;
  --text-faint: #7c8498;
  --primary: #5eead4;
  --primary-hover: #2dd4bf;
  --danger: #fb7185;
  --warning: #f59e0b;
  --success: #22c55e;

  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 20px;
  --radius-xl: 28px;

  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;

  --shadow-sm: 0 1px 2px rgba(0,0,0,0.25);
  --shadow-md: 0 8px 24px rgba(0,0,0,0.28);
  --shadow-lg: 0 20px 40px rgba(0,0,0,0.35);

  --sidebar-width: 300px;
  --content-max: 920px;
}
```

### 6.2 Шрифты

Рекомендация:

- body: `Inter`, `Manrope` или `Satoshi`;
- code: `JetBrains Mono`;
- заголовки: тот же body font, но с большим весом.

Проблема многих AI-интерфейсов в том, что дизайнеры выбирают слишком «характерный» шрифт и теряют читаемость. Жалобы пользователей на неудачные редизайны Perplexity в 2026 в том числе касались именно читаемости текста [web:18]. Поэтому в этом проекте приоритет — читаемость, контраст и компактный интерфейс.

## 7. Макет Chat View

### 7.1 Состав экрана чата

Chat View состоит из:

- приветственного пустого состояния;
- списка сообщений;
- sticky composer внизу;
- панели быстрых действий;
- состояния генерации;
- блока с источниками, если модель/режим их возвращает.

### 7.2 Пустое состояние

Когда сообщений ещё нет, показывай:

- короткий заголовок;
- 3–6 suggestion chips;
- подсказку по режимам;
- видимую выбранную модель.

Хороший пустой экран уменьшает тревожность и подсказывает, с чего начать. Для conversational UI это особенно важно, потому что пользователь часто не знает допустимый уровень детализации вопроса [web:29].

Пример:

```html
<section class="empty-state" id="emptyState">
  <h1>О чем хотите узнать?</h1>
  <p>Задайте вопрос или включите Deep Research для многошагового поиска и анализа.</p>
  <div class="suggestions">
    <button class="chip">Сравни Claude и GPT для кода</button>
    <button class="chip">Сделай обзор рынка AI-агентов</button>
    <button class="chip">Исследуй тему квантовых компьютеров</button>
  </div>
</section>
```

### 7.3 Список сообщений

Каждое сообщение должно включать:

- роль (`user` / `assistant` / `system`, если нужно);
- временную метку;
- markdown-контент;
- действия: copy, regenerate, delete, pin;
- состояние генерации;
- опционально — блок источников.

Структура:

```html
<div class="message message-assistant">
  <div class="message-meta">
    <span class="message-role">Assistant</span>
    <span class="message-time">20:41</span>
  </div>
  <div class="message-body markdown-body"></div>
  <div class="message-actions">
    <button>Copy</button>
    <button>Regenerate</button>
  </div>
</div>
```

### 7.4 Почему нужны rich in-chat элементы

Современные AI-интерфейсы становятся сильнее, когда встраивают таблицы, код, источники и структурированные блоки прямо в диалог, а не уводят пользователя в отдельные страницы [web:23][web:26]. Поэтому фронтенд должен хорошо рендерить markdown-таблицы, code fences, цитаты, списки, блоки предупреждений и expandable citations.

## 8. Composer — поле ввода

Composer — это главный элемент всего приложения, и он должен быть визуально самым аккуратным.

### 8.1 Что должно быть в composer

- textarea с auto-resize;
- кнопка отправки;
- кнопка остановки стрима;
- текущая модель;
- текущий режим;
- кнопка вложений (на будущее);
- кнопка меню дополнительных режимов.

У Perplexity в 2026 input bar был упрощён и дополнен меню `+`, через которое доступны модели, режимы и вложения [web:20][web:21]. В твоём проекте можно начать проще: отдельный model selector в sidebar + компактный badge режима внутри composer.

### 8.2 HTML composer

```html
<div class="composer">
  <div class="composer-toolbar">
    <button class="toolbar-btn" id="attachBtn">+</button>
    <div class="composer-mode-badge" id="modeBadge">Chat</div>
    <div class="composer-model-badge" id="modelBadge">GPT-4o</div>
  </div>

  <div class="composer-main">
    <textarea id="chatInput" placeholder="Спросите что угодно..."></textarea>
    <button id="stopBtn" class="hidden">Stop</button>
    <button id="sendBtn">Send</button>
  </div>
</div>
```

### 8.3 UX-правила composer

- `Enter` — отправить;
- `Shift+Enter` — новая строка;
- при стриминге `send` превращается в `stop`;
- textarea растёт по высоте до лимита 180–220px;
- при пустом поле кнопка отправки неактивна;
- при фокусе composer подсвечивается рамкой.

## 9. Research View — отдельный UX-поток

Deep Research нельзя рисовать как обычный чат с длинным ответом. Пользователь должен видеть, что система делает многошаговую работу.

### 9.1 Состав экрана исследования

- textarea запроса;
- кнопка старта;
- блок прогресса;
- таймлайн шагов;
- промежуточные статусы;
- финальный отчёт;
- список источников;
- кнопки `copy`, `export md`, `new research`.

### 9.2 Логика отображения

Состояния:

- `idle`
- `planning`
- `searching`
- `analyzing`
- `writing`
- `done`
- `error`

UI для этого лучше рисовать как вертикальный progress timeline, потому что он даёт понятную последовательность длительного процесса. В агентных и research-интерфейсах пользователю важно видеть ход выполнения, а не только финальный результат [web:24][web:26].

### 9.3 Пример разметки progress timeline

```html
<div class="research-progress" id="researchProgress">
  <div class="progress-step is-active" data-step="planning">
    <div class="dot"></div>
    <div class="content">
      <div class="title">Планирование</div>
      <div class="desc">Формируются поисковые запросы</div>
    </div>
  </div>

  <div class="progress-step" data-step="searching">
    <div class="dot"></div>
    <div class="content">
      <div class="title">Поиск</div>
      <div class="desc">Собираются внешние источники</div>
    </div>
  </div>
</div>
```

### 9.4 Блок результата

Отчёт должен рендериться как документ:

- крупный заголовок;
- markdown body;
- footnotes/источники;
- отдельный список ссылок;
- action bar сверху.

Для research-режима не делай message bubbles — они только мешают. Лучше использовать layout, похожий на документ/статью.

## 10. Выбор модели

Model switcher — одна из ключевых функций. Важно, чтобы он был не просто длинным выпадающим списком.

### 10.1 Что хранить у модели

```javascript
{
  id: 'claude-sonnet-4',
  label: 'Claude Sonnet 4',
  provider: 'Anthropic',
  tier: 'balanced',
  badge: 'Good for writing',
  supportsResearch: true,
  supportsStreaming: true,
  contextWindow: 200000
}
```

### 10.2 Как отображать

Лучше группировать по provider:

- OpenAI
- Anthropic
- Google
- DeepSeek
- xAI
- Meta

Внутри пункта полезно показывать:

- название;
- provider icon или text badge;
- short use-case;
- tier: `fast`, `balanced`, `premium`, `reasoning`.

У современных AI-интерфейсов model switcher всё чаще находится прямо около поля ввода и помогает быстро различать модели по логотипам и режимам [web:20][web:21]. Даже если в первой версии логотипов не будет, минимум стоит добавить provider badge и brief purpose.

## 11. Рендеринг markdown

Фронтенд должен поддерживать:

- заголовки;
- списки;
- ссылки;
- таблицы;
- code blocks;
- inline code;
- blockquotes;
- горизонтальные линии.

### 11.1 Библиотеки

- `marked` — парсер markdown;
- `highlight.js` — подсветка кода;
- `DOMPurify` — санитаризация HTML перед вставкой.

### 11.2 Безопасный рендер

```html
<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js"></script>
```

```javascript
function renderMarkdown(markdown) {
  const raw = marked.parse(markdown);
  return DOMPurify.sanitize(raw);
}
```

Это обязательно, потому что LLM может вернуть опасный HTML или инъекцию через markdown-ссылки. Никогда не вставляй результат `marked.parse()` напрямую без санитации.

## 12. SSE и потоковый рендер на фронтенде

Для обычного чата можно использовать `EventSource`, если бэкенд открывает GET SSE endpoint. Это нативный браузерный паттерн для событий от сервера [web:22][web:28][web:31]. Для POST-запросов, как в Deep Research, удобнее читать `fetch().body.getReader()` и вручную разбирать SSE-чанки [web:25].

### 12.1 Когда использовать EventSource

Используй `EventSource`, если:

- endpoint — GET;
- не нужны кастомные POST-body без дополнительных обходных решений;
- нужен простой поток токенов для чата.

Пример:

```javascript
const source = new EventSource(`/api/stream?model=${model}&message=${encodeURIComponent(message)}`);
source.onmessage = (event) => {
  const data = JSON.parse(event.data);
};
```

### 12.2 Когда использовать fetch reader

Используй `fetch + ReadableStream`, если:

- нужен POST;
- нужно отправить JSON body;
- нужно больше контроля над прогрессом;
- нужно вручную закрывать/обрывать стрим через `AbortController`.

Пример:

```javascript
const controller = new AbortController();
const response = await fetch('/api/research', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query, model }),
  signal: controller.signal,
});
```

### 12.3 Буферизация токенов

Не обновляй DOM на каждый символ. Лучше буферизовать токены и делать batched render каждые 16–50ms через `requestAnimationFrame` или небольшой debounce. Это уменьшает layout thrashing и делает стрим визуально плавнее.

```javascript
let buffered = '';
let scheduled = false;

function appendToken(token) {
  buffered += token;
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    assistantMarkdown += buffered;
    buffered = '';
    messageEl.innerHTML = renderMarkdown(assistantMarkdown);
    scheduled = false;
  });
}
```

## 13. Управление состоянием

Даже без фреймворка фронтенду нужен нормальный store.

### 13.1 Глобальное состояние

```javascript
const state = {
  mode: 'chat',
  selectedModel: 'gpt-4o',
  sessions: [],
  activeSessionId: null,
  messages: [],
  isStreaming: false,
  streamAbortController: null,
  research: {
    status: 'idle',
    steps: [],
    report: '',
    sources: [],
  },
  ui: {
    sidebarOpen: false,
    settingsOpen: false,
    theme: 'dark',
  },
};
```

### 13.2 Что хранить в session

```javascript
{
  id: 'sess_01',
  title: 'Сравнение Claude и GPT',
  mode: 'chat',
  model: 'claude-sonnet-4',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  messages: [
    { id: 'm1', role: 'user', content: '...', createdAt: Date.now() },
    { id: 'm2', role: 'assistant', content: '...', createdAt: Date.now() }
  ]
}
```

### 13.3 Подход к обновлению состояния

Подход должен быть однонаправленным:

1. действие пользователя;
2. обновление store;
3. перерендер нужной части UI.

Не делай хаотичные прямые изменения DOM в десяти местах — это быстро превращается в неуправляемый код.

## 14. История чатов и сессий

Для личного проекта имеет смысл хранить историю на фронтенде в `localStorage`, если сайт не запускается в sandboxed iframe. Но если архитектурно ты хочешь максимальную совместимость и контроль, лучше хранить историю на бэкенде или в памяти с последующим сохранением через API.

### 14.1 Минимальный вариант

- сохранять список сессий в `localStorage`;
- при старте загружать их;
- при каждом изменении session — сериализовать обратно.

```javascript
function saveSessions() {
  localStorage.setItem('ai_sessions', JSON.stringify(state.sessions));
}

function loadSessions() {
  const raw = localStorage.getItem('ai_sessions');
  state.sessions = raw ? JSON.parse(raw) : [];
}
```

### 14.2 Что показать в sidebar history

- title сессии;
- последнюю дату;
- модель;
- иконку режима;
- контекстное меню: rename / duplicate / delete.

## 15. Состояния интерфейса

Ниже обязательные состояния, которые надо продумать заранее.

### 15.1 Chat states

- empty;
- typing;
- streaming;
- done;
- error;
- aborted.

### 15.2 Research states

- empty;
- started;
- planning;
- searching;
- analyzing;
- writing;
- complete;
- failed;
- cancelled.

### 15.3 Model states

- loading list;
- loaded;
- selected;
- unsupported for current mode;
- temporarily unavailable.

Чем лучше проработаны состояния, тем более «живым» и профессиональным выглядит AI-продукт. Для conversational UI важны видимые индикаторы работы системы, а не молчаливые задержки [web:26][web:29].

## 16. Ошибки и fallback UX

### 16.1 Какие ошибки надо показывать пользователю

- модель недоступна;
- превышен rate limit;
- невалидный API-ответ;
- разрыв SSE-соединения;
- таймаут Deep Research;
- пустой список моделей;
- ошибка markdown-рендера;
- ошибка сохранения истории.

### 16.2 Как показывать ошибки

- inline error в нужном блоке;
- toast для кратких уведомлений;
- retry button;
- подробности по клику `Подробнее`.

Пример:

```html
<div class="inline-error">
  <strong>Не удалось получить ответ.</strong>
  <p>Соединение было прервано во время стриминга.</p>
  <button>Повторить</button>
</div>
```

## 17. Мобильная адаптация

Мобильная версия здесь критична, потому что AI-чаты часто используют с телефона как быстрый инструмент.

### 17.1 Что должно измениться на мобильном

- sidebar уходит в drawer;
- topbar становится компактнее;
- composer занимает всю ширину снизу;
- action buttons в сообщениях скрываются в overflow menu;
- research timeline становится одноколоночным;
- таблицы в markdown получают horizontal scroll.

### 17.2 Breakpoints

```css
@media (max-width: 1024px) { }
@media (max-width: 768px)  { }
@media (max-width: 480px)  { }
```

### 17.3 Важные мобильные правила

- minimum tap target 44x44px;
- textarea минимум 16px шрифт;
- sticky composer не должен перекрывать контент;
- bottom padding у message list должен учитывать высоту composer;
- drawer sidebar должен закрываться по overlay click.

## 18. Визуальные паттерны для доверия

AI-интерфейс должен создавать ощущение контроля и надёжности.

### 18.1 Что повышает доверие

- видимый выбранный режим;
- видимая модель;
- индикатор генерации;
- отображение источников;
- понятные состояния ошибок;
- возможность остановить генерацию;
- аккуратная типографика;
- предсказуемые действия после клика.

### 18.2 Что снижает доверие

- длинная тишина без прогресса;
- резкие скачки layout во время стрима;
- слишком декоративный интерфейс;
- сложный выбор моделей без пояснений;
- кнопка отправки, которая иногда ничего не делает визуально.

В AI UX интерфейс должен помогать разговору и не перегружать его лишним декором [web:29]. Также полезны in-chat structured elements и открытое отображение research/progress-сигналов [web:23][web:26].

## 19. Производительность фронтенда

### 19.1 Основные правила

- лениво подключать тяжёлые библиотеки, если они не нужны сразу;
- не делать полный re-render всей ленты при каждом токене;
- использовать `DocumentFragment` для массовой вставки сообщений;
- мемоизировать частые DOM-селекторы;
- ограничивать частоту scroll-to-bottom;
- подсвечивать код только после завершения сообщения или батчами.

### 19.2 Автоскролл

Автоскролл должен работать только если пользователь находится близко к низу. Если он прокрутил выше и читает старое сообщение, нельзя насильно возвращать его вниз.

```javascript
function isNearBottom(container, threshold = 80) {
  return container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
}
```

## 20. Доступность

### 20.1 Обязательно сделать

- aria-label для иконок;
- логичный tab order;
- focus states;
- контраст текста минимум AA;
- semantic headings;
- labels у form controls;
- screen-reader friendly статусы генерации.

### 20.2 Live regions

Для стриминга полезно использовать `aria-live="polite"` в технических статусах, но не надо помещать в live-region весь поток токенов, иначе screen reader будет перегружен.

Пример:

```html
<div class="sr-only" aria-live="polite" id="assistiveStatus"></div>
```

```javascript
function announceStatus(text) {
  document.getElementById('assistiveStatus').textContent = text;
}
```

## 21. Рекомендуемый CSS-скелет

```css
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: Inter, sans-serif;
}

.app-shell {
  display: grid;
  grid-template-columns: var(--sidebar-width) 1fr;
  min-height: 100vh;
}

.sidebar {
  border-right: 1px solid var(--border);
  background: var(--surface);
  padding: 20px;
}

.main-content {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.messages {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.messages-inner {
  max-width: var(--content-max);
  margin: 0 auto;
}

.composer-wrap {
  position: sticky;
  bottom: 0;
  padding: 16px 24px 24px;
  background: linear-gradient(to top, rgba(11,13,18,0.95), rgba(11,13,18,0.7), transparent);
  backdrop-filter: blur(10px);
}

.composer {
  max-width: var(--content-max);
  margin: 0 auto;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 24px;
  padding: 12px;
  box-shadow: var(--shadow-md);
}
```

## 22. Рекомендуемый JS-модуль API

```javascript
export async function fetchModels() {
  const res = await fetch('/api/chat/models');
  if (!res.ok) throw new Error('Failed to load models');
  return res.json();
}

export function streamChat({ model, message, history, onToken, onDone, onError }) {
  const params = new URLSearchParams({
    model,
    message,
    history: btoa(JSON.stringify(history || [])),
  });

  const es = new EventSource(`/api/stream?${params.toString()}`);

  es.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'token') onToken?.(data.content);
    if (data.type === 'done') {
      onDone?.();
      es.close();
    }
    if (data.type === 'error') {
      onError?.(data.message);
      es.close();
    }
  };

  es.onerror = () => {
    onError?.('SSE connection failed');
    es.close();
  };

  return () => es.close();
}
```

## 23. Рекомендуемый план разработки фронтенда

### Этап 1. Базовый shell

Сделать:

- layout;
- sidebar;
- chat view;
- composer;
- адаптивность.

### Этап 2. Обычный чат

Сделать:

- список моделей;
- отправку сообщений;
- SSE streaming;
- markdown rendering;
- историю сообщений.

### Этап 3. Deep Research

Сделать:

- отдельный экран research;
- progress timeline;
- приём SSE/streamed progress;
- финальный отчёт;
- список источников.

### Этап 4. Сессии и настройки

Сделать:

- сохранение истории;
- rename/delete session;
- настройку темы;
- настройку длины ответа;
- настройку дефолтной модели.

### Этап 5. Полировка

Сделать:

- skeleton loaders;
- stop generation;
- copy buttons;
- retry states;
- mobile drawer;
- a11y fixes;
- DOMPurify.

## 24. Что лучше добавить во второй версии

- drag-and-drop файлов;
- предпросмотр изображений и PDF;
- citations popover по клику;
- pinned messages;
- comparison mode для нескольких моделей;
- сохранённые research reports;
- экспорт в `.md` и `.pdf`;
- персональные пресеты промптов;
- search within conversation.

Многомодельность и встроенные режимы становятся всё более важной частью AI-интерфейсов, особенно когда model switcher и режимы доступны из одной и той же точки взаимодействия [web:20][web:21]. Также для продвинутых сценариев полезны rich in-chat components, а не только текстовые пузырьки [web:23][web:26].

## 25. Итоговая рекомендация по фронтенду

Лучший практический вариант для первой версии — это **vanilla JS SPA** с хорошей модульной структурой, SSE-стримингом, markdown-рендером, отдельным Research View и понятным model switcher. Такой стек остаётся простым для Railway-деплоя и не требует сложного frontend build pipeline, но при этом позволяет сделать интерфейс визуально и UX-функционально очень близким к современным AI answer engines [web:20][web:21][web:31].

Ключ к хорошему результату — не копировать внешний вид Perplexity буквально, а воспроизвести сильные паттерны: ясный composer, видимый режим, прозрачный progress у deep research, аккуратные rich content blocks и надёжное потоковое поведение [web:24][web:26][web:29].
