import { fetchModels } from './api.js';
import { setMode } from './state.js';
import { initSessionDrawer } from './ui/sessionDrawer.js';
import { initPromptBar } from './ui/promptBar.js';
import { initChat } from './ui/chat.js';
import { initResearch } from './ui/research.js';
import { $ } from './utils/dom.js';

function switchView(mode) {
  setMode(mode);
  $('#chatView')?.classList.toggle('hidden', mode !== 'chat');
  $('#researchView')?.classList.toggle('hidden', mode !== 'research');
}

document.addEventListener('DOMContentLoaded', async () => {
  const chat = initChat();
  const research = initResearch();
  research.buildTimeline();

  const promptBar = initPromptBar({
    switchView,
    chat,
    research,
  });

  initSessionDrawer({
    onNewChat: () => chat.resetChat(),
  });

  switchView('chat');
  promptBar.syncModeTabs('chat');

  try {
    const { models } = await fetchModels();
    promptBar.fillModels(models);
  } catch (e) {
    console.error(e);
  }
});
