const VERSION = 1;
const MAX_MESSAGES = 60;
const MAX_PROPERTIES = 4;

const keyFor = (userId) => `propertyhub.ai.chat.${userId || 'guest'}`;

export function defaultAssistantMessages(name = '') {
  const firstName = String(name || '').trim().split(' ')[0];
  return [
    {
      role: 'assistant',
      content: `Hi${firstName ? ` ${firstName}` : ''}! I'm ProHub AI Assistant. Ask me about listings, PG rooms, rent, agreements, payments or maintenance — or describe the home you want and I'll search the marketplace.`,
    },
  ];
}

export function loadChatHistory(userId) {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== VERSION || !Array.isArray(parsed.messages)) return null;
    const messages = parsed.messages
      .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
      .slice(-MAX_MESSAGES);
    if (!messages.length) return null;
    return {
      messages,
      meta: parsed.meta || null,
      properties: Array.isArray(parsed.properties) ? parsed.properties.slice(0, MAX_PROPERTIES) : [],
      savedAt: parsed.savedAt || null,
    };
  } catch {
    return null;
  }
}

export function saveChatHistory(userId, { messages = [], meta = null, properties = [] } = {}) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(keyFor(userId), JSON.stringify({
      version: VERSION,
      messages: messages.slice(-MAX_MESSAGES),
      meta,
      properties: properties.slice(0, MAX_PROPERTIES),
      savedAt: Date.now(),
    }));
  } catch {
    // Storage can be full or blocked; chat still works for this session.
  }
}

export function clearChatHistory(userId) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(keyFor(userId));
  } catch {
    // Nothing else to do when storage is unavailable.
  }
}
