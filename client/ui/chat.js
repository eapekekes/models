import { state } from '../state.js';
import { buildStreamUrl } from '../api.js';
import { renderMarkdown } from '../utils/markdown.js';
import { $ } from '../utils/dom.js';

let rafScheduled = false;

export function initChat() {
  const input = $('#promptInput');
  const messagesEl = $('#messages');
  const emptyState = $('#emptyState');

  let streamingListener = () => {};

  function autoResizeInput() {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 200)}px`;
  }

  function notifyStreaming(streaming) {
    state.isStreaming = streaming;
    streamingListener(streaming);
  }

  function hideEmpty() {
    emptyState?.classList.add('hidden');
  }

  function appendMessage(role, contentHtml) {
    hideEmpty();
    const wrap = document.createElement('div');
    wrap.className = `message message-${role}`;
    wrap.innerHTML = `
      <div class="message-meta">
        <span class="message-role">${role === 'user' ? 'Вы' : 'Ассистент'}</span>
      </div>
      <div class="message-body markdown-body"></div>
    `;
    const body = wrap.querySelector('.message-body');
    if (contentHtml) body.innerHTML = contentHtml;
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return body;
  }

  function flushTokens(bodyEl, fullMd) {
    bodyEl.innerHTML = renderMarkdown(fullMd);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    if (window.hljs) hljs.highlightAll();
  }

  function scheduleRender(bodyEl, getMarkdown) {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      flushTokens(bodyEl, getMarkdown());
    });
  }

  function stopStream() {
    if (state.eventSource) {
      state.eventSource.close();
      state.eventSource = null;
    }
    notifyStreaming(false);
  }

  function sendMessage(text) {
    if (!text || state.isStreaming) return;

    if (input) {
      input.value = '';
      autoResizeInput();
    }

    state.chatMessages.push({ role: 'user', content: text });
    appendMessage('user', renderMarkdown(text));

    state.chatMessages.push({ role: 'assistant', content: '' });
    const bodyEl = appendMessage('assistant', '');

    let fullContent = '';

    if (state.eventSource) state.eventSource.close();

    const url = buildStreamUrl({
      model: state.selectedModel,
      message: text,
      history: state.chatMessages,
    });

    const es = new EventSource(url);
    state.eventSource = es;
    notifyStreaming(true);

    es.onmessage = (e) => {
      let data;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }
      if (data.type === 'token' && typeof data.content === 'string') {
        fullContent += data.content;
        scheduleRender(bodyEl, () => fullContent);
      } else if (data.type === 'done') {
        es.close();
        state.eventSource = null;
        notifyStreaming(false);
        flushTokens(bodyEl, fullContent);
        state.chatMessages[state.chatMessages.length - 1].content = fullContent;
      } else if (data.type === 'error') {
        es.close();
        state.eventSource = null;
        notifyStreaming(false);
        const errText = `Ошибка: ${data.message || 'неизвестно'}`;
        bodyEl.innerHTML = renderMarkdown(errText);
        state.chatMessages.pop();
      }
    };

    es.onerror = () => {
      es.close();
      state.eventSource = null;
      notifyStreaming(false);
      if (!fullContent) {
        bodyEl.innerHTML = renderMarkdown(
          '_Соединение прервано. Попробуйте снова._',
        );
        state.chatMessages.pop();
      }
    };
  }

  return {
    sendMessage,
    stopStream,
    resetChat() {
      stopStream();
      state.chatMessages = [];
      if (messagesEl) messagesEl.innerHTML = '';
      emptyState?.classList.remove('hidden');
    },
    onStreamingChange(fn) {
      streamingListener = typeof fn === 'function' ? fn : () => {};
    },
  };
}
