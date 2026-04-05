import { state, setMode, setSelectedModel } from '../state.js';
import { $, $all } from '../utils/dom.js';

const PLACEHOLDERS = {
  chat: 'Спросите что угодно…',
  research: 'Тема или вопрос для исследования…',
};

export function initPromptBar({ switchView, chat, research }) {
  const input = $('#promptInput');
  const sendBtn = $('#sendBtn');
  const stopBtn = $('#stopBtn');
  const select = $('#modelSelect');
  const hintEl = $('#modelChangeHint');
  const statusEl = $('#streamStatus');

  let hintTimer = null;

  function setStatusMessage(text) {
    if (statusEl) statusEl.textContent = text || '';
  }

  function autoResize() {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 200)}px`;
  }

  input?.addEventListener('input', autoResize);

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });

  function updateComposerBusy() {
    const busy = state.isStreaming || state.research.status === 'running';
    if (sendBtn) {
      sendBtn.classList.toggle('hidden', busy);
      sendBtn.disabled = busy;
    }
    if (stopBtn) {
      stopBtn.classList.toggle('hidden', !busy);
    }
    if (input) input.disabled = busy;
  }

  function showModelHint(label) {
    if (!hintEl) return;
    hintEl.textContent = label ? `Модель: ${label}` : '';
    hintEl.classList.toggle('hidden', !label);
    clearTimeout(hintTimer);
    if (label) {
      hintTimer = setTimeout(() => {
        hintEl.classList.add('hidden');
        hintEl.textContent = '';
      }, 2200);
    }
  }

  function syncModeTabs(mode) {
    $all('.mode-btn').forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (input) {
      input.placeholder =
        PLACEHOLDERS[mode === 'research' ? 'research' : 'chat'];
    }
  }

  $all('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (!mode || state.isStreaming || state.research.status === 'running')
        return;
      setMode(mode);
      syncModeTabs(mode);
      switchView(mode);
    });
  });

  select?.addEventListener('change', (e) => {
    setSelectedModel(e.target.value);
    showModelHint(selectedLabel(select));
  });

  sendBtn?.addEventListener('click', () => submit());
  stopBtn?.addEventListener('click', () => {
    if (state.isStreaming) chat.stopStream();
    if (state.research.status === 'running') research.abort();
  });

  function submit() {
    const text = input?.value.trim();
    if (!text) return;
    if (state.isStreaming || state.research.status === 'running') return;

    if (state.mode === 'research') {
      research.startResearch(text);
    } else {
      chat.sendMessage(text);
    }
  }

  chat.onStreamingChange((streaming) => {
    updateComposerBusy();
    setStatusMessage(streaming ? 'Ассистент печатает ответ…' : '');
  });

  research.onRunningChange((running) => {
    updateComposerBusy();
    setStatusMessage(running ? 'Идёт исследование…' : '');
  });

  updateComposerBusy();

  return {
    fillModels(models) {
      if (!select) return;
      select.innerHTML = '';
      const byProvider = models.reduce((acc, m) => {
        (acc[m.provider] = acc[m.provider] || []).push(m);
        return acc;
      }, {});

      const order = ['OpenAI', 'Anthropic', 'Google'];
      const keys = [...new Set([...order, ...Object.keys(byProvider)])];

      keys.forEach((provider) => {
        const list = byProvider[provider];
        if (!list?.length) return;
        const group = document.createElement('optgroup');
        group.label = provider;
        list.forEach((m) => {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = `${m.label} (${m.tier})`;
          group.appendChild(opt);
        });
        select.appendChild(group);
      });

      const preferred =
        models.find((m) => m.id === 'claude-sonnet-4-6') || models[0];
      if (preferred) {
        select.value = preferred.id;
        setSelectedModel(preferred.id);
        showModelHint(preferred.label);
      }
    },
    syncModeTabs,
    updateComposerBusy,
    setStatusMessage,
  };
}

function selectedLabel(select) {
  const opt = select.selectedOptions[0];
  return opt ? opt.textContent.split(' (')[0] : '';
}
