export const state = {
  mode: 'chat',
  selectedModel: '',
  chatMessages: [],
  isStreaming: false,
  eventSource: null,
  research: {
    status: 'idle',
    abortController: null,
  },
  ui: {
    drawerOpen: false,
  },
};

export function setMode(mode) {
  state.mode = mode;
}

export function setSelectedModel(id) {
  state.selectedModel = id;
}
