let hooksInstalled = false;

function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function renderMarkdown(markdown) {
  installHooks();
  const md = markdown || '';
  const raw = marked.parse(md, { breaks: true, gfm: true });
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
}

export function appendSourcesMarkdown(reportMd, sources) {
  if (!sources?.length) return reportMd;
  let extra = '\n\n## Источники\n\n';
  sources.forEach((s) => {
    const title = (s.title || 'Link').replace(/]/g, '\\]');
    extra += `- [${title}](${s.url})\n`;
  });
  return `${reportMd}${extra}`;
}
