import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, X, Send, Sparkles, Loader2, ArrowUpRight, MessageCircleMore, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { clearChatHistory, defaultAssistantMessages, loadChatHistory, saveChatHistory } from '../../lib/chatHistory';
import { cn } from '../../lib/utils';

const PROMPTS = [
  'Find a 2BHK in Ahmedabad under ₹35,000',
  'Show me villas in Gujarat for sale',
  'Which PG is best for students in Surat?',
  'How do I list my property?',
];

const plain = (text = '') => String(text).replace(/\*\*/g, '').replace(/^\s*[-*]\s+/gm, '• ');

export default function FloatingAssistant() {
  const { user } = useAuth();
  const userId = user?._id || user?.email || 'guest';
  const savedChat = useMemo(() => loadChatHistory(userId), [userId]);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => savedChat?.messages || defaultAssistantMessages(user?.name));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [properties, setProperties] = useState(() => savedChat?.properties || []);
  const [meta, setMeta] = useState(() => savedChat?.meta || null);
  const [error, setError] = useState('');
  const [hydratedKey, setHydratedKey] = useState(userId);
  const messageListRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (hydratedKey === userId) return;
    setMessages(savedChat?.messages || defaultAssistantMessages(user?.name));
    setProperties(savedChat?.properties || []);
    setMeta(savedChat?.meta || null);
    setHydratedKey(userId);
  }, [hydratedKey, userId, savedChat, user]);

  useEffect(() => {
    if (hydratedKey !== userId) return;
    saveChatHistory(userId, { messages, meta, properties });
  }, [hydratedKey, userId, messages, meta, properties]);

  useEffect(() => {
    const list = messageListRef.current;
    if (open && list) list.scrollTo({ top: list.scrollHeight, behavior: 'auto' });
  }, [messages, busy, open, properties]);

  const startNewChat = () => {
    clearChatHistory(userId);
    setMessages(defaultAssistantMessages(user?.name));
    setProperties([]);
    setMeta(null);
    setInput('');
    setError('');
  };

  const send = async (text) => {
    const message = (text || input).trim();
    if (!message || busy) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content })).slice(-12);
    setMessages((list) => [...list, { role: 'user', content: message }]);
    setInput('');
    setBusy(true);
    setError('');
    setProperties([]);
    try {
      const res = await api.post('/ai/chat', { message, history });
      const data = res.data.data || {};
      setMessages((list) => [...list, { role: 'assistant', content: data.reply || 'I could not generate a reply. Please try again.' }]);
      setProperties(data.properties || []);
      setMeta({ provider: data.provider, aiEnabled: data.aiEnabled, suggestions: data.suggestions || [] });
    } catch (err) {
      const text = err?.message || 'Something went wrong. Please try again.';
      setError(text);
      setMessages((list) => [...list, { role: 'assistant', content: 'Sorry, I could not reach the assistant. Please try again in a moment.' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-4 right-4 z-[70] sm:bottom-6 sm:right-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close Ask AI assistant' : 'Open Ask AI assistant'}
          aria-expanded={open}
          className={cn(
            'relative inline-flex h-12 items-center gap-2 rounded-full bg-navy-900 px-4 text-sm font-bold text-white shadow-lift transition-all duration-200 hover:-translate-y-0.5 hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2',
            open && 'bg-brand-600 hover:bg-brand-700'
          )}
        >
          {open ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5 text-brand-300" />}
          <span>{open ? 'Close' : 'Ask AI'}</span>
          {!open && <span className="absolute -right-0.5 -top-0.5 grid h-4 w-4 place-items-center rounded-full bg-brand-500 text-[9px] text-white"><Sparkles className="h-2.5 w-2.5" /></span>}
        </button>
      </div>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="ProHub AI Assistant"
          className="animate-scale-in fixed bottom-20 left-3 right-3 z-[69] flex h-[min(70vh,560px)] max-h-[calc(100dvh-96px)] flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift sm:bottom-24 sm:left-auto sm:right-6 sm:h-[560px] sm:max-h-[calc(100dvh-140px)] sm:w-[380px]"
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-navy-100 bg-gradient-to-r from-navy-950 to-navy-800 px-4 py-3 text-white">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-brand-300"><Bot className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-bold">ProHub AI Assistant <Sparkles className="h-3.5 w-3.5 text-brand-300" /></p>
              <p className="truncate text-[10px] text-navy-300">
                {meta?.aiEnabled
                  ? `${meta.provider === 'gemini' ? 'Gemini' : meta.provider === 'openai' ? 'OpenAI' : 'AI'} connected · answers grounded in listings`
                  : meta?.aiEnabled === false
                    ? 'Using local PropertyHub fallback'
                    : 'Answers grounded in PropertyHub listings'}
              </p>
            </div>
            <button type="button" onClick={startNewChat} className="grid h-8 w-8 place-items-center rounded-lg text-navy-300 hover:bg-white/10 hover:text-white" aria-label="Clear chat history" title="Clear chat history">
              <Trash2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg text-navy-300 hover:bg-white/10 hover:text-white" aria-label="Close assistant">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={messageListRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-navy-50/40 p-3.5">
            {messages.map((m, i) => (
              <div key={`${m.role}-${i}`} className={cn('flex gap-2', m.role === 'user' && 'flex-row-reverse')}>
                <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-lg', m.role === 'assistant' ? 'bg-brand-100 text-brand-700' : 'bg-navy-900 text-white')}>
                  {m.role === 'assistant' ? <Bot className="h-3.5 w-3.5" /> : <MessageCircleMore className="h-3.5 w-3.5" />}
                </span>
                <div className={cn('max-w-[84%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed shadow-sm', m.role === 'assistant' ? 'rounded-tl-sm bg-white text-navy-700' : 'rounded-tr-sm bg-brand-600 text-white')}>
                  <p className="whitespace-pre-line">{plain(m.content)}</p>
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-[11px] text-navy-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…</div>
            )}
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700">{error}</p>}
            {properties.length > 0 && (
              <div className="rounded-xl border border-navy-100 bg-white p-2.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-navy-400">Matching listings</p>
                <div className="space-y-1">
                  {properties.slice(0, 4).map((p) => (
                    <Link
                      key={p._id}
                      to={p.type === 'pg' ? `/pg/${p.slug || p._id}` : `/properties/${p.slug || p._id}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium text-navy-700 hover:bg-brand-50 hover:text-brand-700"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                      <span className="min-w-0 flex-1 truncate">{p.title}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-navy-300" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {!busy && messages.length === 1 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-navy-400">Try asking</p>
                {PROMPTS.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => send(prompt)} className="block w-full rounded-lg border border-navy-100 bg-white px-2.5 py-2 text-left text-[11px] text-navy-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700">
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); send(); }}
            className="shrink-0 border-t border-navy-100 bg-white p-2.5"
          >
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about homes, PG, rent…"
                aria-label="Message ProHub AI Assistant"
                className="h-9 min-w-0 flex-1 rounded-xl border border-navy-200 bg-white px-3 text-[12px] text-navy-800 placeholder:text-navy-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy}
                aria-label="Send message"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:bg-brand-300"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-center text-[9px] text-navy-400">AI can make mistakes. Confirm prices and availability before booking.</p>
          </form>
        </div>
      )}
    </>
  );
}
