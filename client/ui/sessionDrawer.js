import { $ } from '../utils/dom.js';

export function initSessionDrawer({ onNewChat }) {
  const drawer = $('#sessionDrawer');
  const overlay = $('#drawerOverlay');
  const openBtn = $('#openDrawerBtn');
  const closeBtn = $('#closeDrawerBtn');

  function open() {
    drawer?.classList.add('is-open');
    overlay?.classList.remove('hidden');
    overlay?.setAttribute('aria-hidden', 'false');
  }

  function close() {
    drawer?.classList.remove('is-open');
    overlay?.classList.add('hidden');
    overlay?.setAttribute('aria-hidden', 'true');
  }

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  overlay?.addEventListener('click', close);

  $('#newChatBtn')?.addEventListener('click', () => {
    onNewChat();
    close();
  });

  return { open, close };
}
