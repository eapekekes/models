import { state } from '../state.js';
import { runResearch } from '../api.js';
import { renderMarkdown, appendSourcesMarkdown } from '../utils/markdown.js';
import { $, $all } from '../utils/dom.js';

const STEP_ORDER = ['planning', 'searching', 'analyzing', 'writing'];

const STEP_LABELS = {
  planning: 'Планирование',
  searching: 'Поиск',
  analyzing: 'Анализ',
  writing: 'Отчёт',
};

export function initResearch() {
  const input = $('#promptInput');
  const progressEl = $('#researchProgress');
  const resultEl = $('#researchResult');
  const timeline = $('#researchTimeline');

  let runningListener = () => {};

  function notifyRunning(running) {
    runningListener(running);
  }

  function setActiveStep(step) {
    $all('.progress-step', timeline).forEach((el) => {
      const s = el.dataset.step;
      const idx = STEP_ORDER.indexOf(s);
      const cur = STEP_ORDER.indexOf(step);
      el.classList.toggle('is-active', s === step);
      el.classList.toggle('is-done', idx >= 0 && cur >= 0 && idx < cur);
    });
  }

  function resetTimeline() {
    $all('.progress-step', timeline).forEach((el) => {
      el.classList.remove('is-active', 'is-done');
    });
  }

  function abort() {
    state.research.abortController?.abort();
  }

  async function startResearch(query) {
    if (!query || state.research.status === 'running') return;

    if (input) {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    state.research.status = 'running';
    state.research.abortController = new AbortController();
    notifyRunning(true);

    progressEl?.classList.remove('hidden');
    resultEl?.classList.add('hidden');
    if (resultEl) resultEl.innerHTML = '';
    resetTimeline();

    const logEl = $('#researchLog');
    if (logEl) logEl.innerHTML = '';

    const addLog = (text) => {
      if (!logEl) return;
      const row = document.createElement('div');
      row.className = 'research-log-line';
      row.textContent = text;
      logEl.appendChild(row);
    };

    try {
      await runResearch({
        query,
        model: state.selectedModel,
        signal: state.research.abortController.signal,
        onEvent: (data) => {
          if (data.type === 'progress') {
            if (data.step) setActiveStep(data.step);
            if (data.message) addLog(data.message);
          } else if (data.type === 'result') {
            const combined = appendSourcesMarkdown(data.report || '', data.sources);
            resultEl?.classList.remove('hidden');
            if (resultEl) resultEl.innerHTML = renderMarkdown(combined);
            if (window.hljs) hljs.highlightAll();
          } else if (data.type === 'error') {
            addLog(`Ошибка: ${data.message}`);
          }
        },
      });
    } catch (e) {
      if (e.name !== 'AbortError') {
        addLog(e.message || String(e));
      }
    } finally {
      state.research.status = 'idle';
      state.research.abortController = null;
      notifyRunning(false);
      setActiveStep('writing');
    }
  }

  $('#researchNewBtn')?.addEventListener('click', () => {
    if (input) {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    resultEl?.classList.add('hidden');
    progressEl?.classList.add('hidden');
    resetTimeline();
    const logEl = $('#researchLog');
    if (logEl) logEl.innerHTML = '';
  });

  return {
    buildTimeline() {
      if (!timeline) return;
      timeline.innerHTML = STEP_ORDER.map(
        (step) => `
        <div class="progress-step" data-step="${step}">
          <div class="dot"></div>
          <div class="content">
            <div class="title">${STEP_LABELS[step]}</div>
          </div>
        </div>`,
      ).join('');
    },
    startResearch,
    abort,
    onRunningChange(fn) {
      runningListener = typeof fn === 'function' ? fn : () => {};
    },
  };
}
