const { chatCompletion } = require('./cometapi');
const { searchWeb } = require('./search');

async function deepResearch({ query, model, onProgress }) {
  const steps = {};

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
    const jsonMatch = searchQueriesRaw.match(/\[[\s\S]*\]/);
    steps.searchQueries = jsonMatch ? JSON.parse(jsonMatch[0]) : [query];
  } catch {
    steps.searchQueries = [query];
  }

  onProgress({
    step: 'searching',
    message: `Поиск по ${steps.searchQueries.length} запросам...`,
  });

  const searchResults = await Promise.allSettled(
    steps.searchQueries.map((q) => searchWeb(q, 4)),
  );

  const allResults = searchResults
    .filter((r) => r.status === 'fulfilled')
    .flatMap((r) => r.value);

  const unique = Array.from(new Map(allResults.map((r) => [r.url, r])).values());
  steps.sources = unique.slice(0, 15);

  onProgress({ step: 'analyzing', message: 'Анализ найденных материалов...' });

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
${sourcesText || '(Источники не найдены — ответь по общим знаниям и явно укажи ограничение.)'}`;

  onProgress({ step: 'writing', message: 'Написание финального отчёта...' });

  const report = await chatCompletion({
    model,
    messages: [{ role: 'user', content: synthesisPrompt }],
    temperature: 0.5,
    maxTokens: 8192,
  });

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
