import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare, Search, Plus, Send, Paperclip, RefreshCw, ArrowLeft,
  CheckCheck, Clock, User, Building2, Users, Wrench, ShieldCheck, Smile,
  Image as ImageIcon, Inbox,
} from 'lucide-react';
import api, { getErrorMessage, uploadFiles } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../context/NotificationContext';
import {
  PageHeader, Button, Input, Select, Badge, Card, EmptyState, Alert, Avatar, Spinner,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';
import { connectSocket, getSocket, emitTyping } from '../../lib/socket';
import { formatDateTime, timeAgo, titleCase } from '../../lib/utils';

export default function MessagesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const notifications = useNotifications();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState(searchParams.get('conversation') || '');
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [messagePage, setMessagePage] = useState(1);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [error, setError] = useState('');
  const [startOpen, setStartOpen] = useState(false);
  const [directory, setDirectory] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [startForm, setStartForm] = useState({ userId: '', subject: '', propertyId: '' });
  const [properties, setProperties] = useState([]);
  const scrollRef = useRef(null);
  const typingTimer = useRef(null);
  const inputRef = useRef(null);

  const loadConversations = useCallback(async () => {
    setLoadingConversations(true);
    try {
      const res = await api.get('/conversations');
      setConversations(res.data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const loadMessages = useCallback(async (id, page = 1) => {
    if (!id) return;
    setLoadingMessages(true);
    try {
      const res = await api.get(`/conversations/${id}/messages`, { params: { page, limit: 50 } });
      setMessages(res.data.data || []);
      setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
      await api.patch(`/conversations/${id}/read`).catch(() => {});
      setConversations((list) => list.map((c) => (c._id === id ? { ...c, unread: 0 } : c)));
      notifications.setUnreadMessages?.(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMessages(false);
    }
  }, [notifications]);

  useEffect(() => {
    if (!activeId) return;
    setMessagePage(1);
    loadMessages(activeId, 1);
    setSearchParams({ conversation: activeId }, { replace: true });
    const socket = getSocket() || connectSocket();
    if (socket) socket.emit('conversation:join', activeId);
  }, [activeId, loadMessages, setSearchParams]);

  useEffect(() => {
    const socket = getSocket() || connectSocket();
    if (!socket) return undefined;

    const onNew = ({ conversationId, message }) => {
      if (!message) return;
      if (conversationId === activeId) {
        setMessages((list) => (list.some((m) => m._id === message._id) ? list : [...list, message]));
        api.patch(`/conversations/${conversationId}/read`).catch(() => {});
      }
      setConversations((list) => list.map((c) => (
        c._id === conversationId
          ? { ...c, lastMessage: message, lastMessageAt: message.createdAt, lastSender: { name: user?.name }, unread: conversationId === activeId ? 0 : (c.unread || 0) + 1 }
          : c
      )));
    };
    const onTypingStart = ({ conversationId, user: typingUser }) => {
      if (conversationId === activeId && String(typingUser?.id) !== String(user?._id)) setTyping(true);
    };
    const onTypingStop = ({ conversationId }) => {
      if (conversationId === activeId) setTyping(false);
    };
    const onRead = ({ conversationId }) => {
      if (conversationId === activeId) setMessages((list) => list.map((m) => ({ ...m, read: true })));
    };

    socket.on('message:new', onNew);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('conversation:read', onRead);
    return () => {
      socket.off('message:new', onNew);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('conversation:read', onRead);
    };
  }, [activeId, user?._id]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  const active = conversations.find((c) => c._id === activeId);
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((c) => [c.otherUser?.name, c.subject, c.property?.title, c.lastMessage?.text]
      .some((v) => String(v || '').toLowerCase().includes(needle)));
  }, [conversations, search]);

  const recipientOptions = useMemo(
    () => [...directory, ...searchResults].filter((u, i, arr) => arr.findIndex((x) => x._id === u._id) === i),
    [directory, searchResults]
  );
  const visibleRecipients = useMemo(() => {
    const needle = directoryQuery.trim().toLowerCase();
    if (!needle) return recipientOptions;
    const digits = needle.replace(/\D/g, '');
    return recipientOptions.filter((u) => {
      const textMatch = [u.name, u.role, u.company]
        .some((v) => String(v || '').toLowerCase().includes(needle));
      const phoneMatch = digits && String(u.phone || '').replace(/\D/g, '').includes(digits);
      return textMatch || Boolean(phoneMatch);
    });
  }, [recipientOptions, directoryQuery]);

  const handleInput = (value) => {
    setText(value);
    if (activeId) {
      emitTyping(activeId, Boolean(value));
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => emitTyping(activeId, false), 1800);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body && attachments.length === 0) return;
    if (!activeId) return;
    setSending(true);
    try {
      const res = await api.post(`/conversations/${activeId}/messages`, {
        text: body || 'Shared an attachment',
        attachments,
      });
      setMessages((list) => [...list, res.data.data]);
      setText('');
      setAttachments([]);
      emitTyping(activeId, false);
      setConversations((list) => list.map((c) => (c._id === activeId
        ? { ...c, lastMessage: res.data.data, lastMessageAt: res.data.data.createdAt }
        : c)));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const attach = async (files) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files, { folder: 'chat' });
      setAttachments((a) => [...a, ...uploaded.map((u) => ({ url: u.url, name: u.name, type: u.mimeType }))]);
      toast.success(`${uploaded.length} attachment(s) ready`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const openStart = async () => {
    setStartOpen(true);
    setStartForm({ userId: '', subject: '', propertyId: '' });
    setDirectoryQuery('');
    setSearchResults([]);
    try {
      if (user?.role === 'superadmin') {
        // Super admins can message every active member, not just role-specific subsets.
        const res = await api.get('/users/directory/all', { params: { limit: 100 } });
        setDirectory(res.data.data || []);
        return;
      }
      const paths = user?.role === 'owner' ? ['/users/directory/agents', '/users/directory/staff']
        : user?.role === 'agent' ? ['/users/directory/owners'] : [];
      const results = await Promise.all(paths.map((p) => api.get(p).catch(() => ({ data: { data: [] } }))));
      setDirectory(results.flatMap((r) => r.data.data || []).filter((u, i, arr) => arr.findIndex((x) => x._id === u._id) === i));
      if (!paths.length) {
        const res = await api.get('/properties', { params: { limit: 50 } }).catch(() => ({ data: { data: [] } }));
        setProperties(res.data.data || []);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const searchDirectory = async () => {
    const query = directoryQuery.trim();
    if (query.replace(/\D/g, '').length < 4) {
      toast.warning('Enter at least 4 digits of a mobile number');
      return;
    }
    setDirectoryLoading(true);
    try {
      const res = await api.get('/users/directory/search', { params: { phone: query } });
      const found = res.data.data || [];
      setSearchResults(found);
      if (!found.length) toast.info('No member found with that mobile number');
      if (found.length === 1) setStartForm((f) => ({ ...f, userId: found[0]._id }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDirectoryLoading(false);
    }
  };

  const startConversation = async () => {
    if (!startForm.userId) { toast.warning('Choose a person to message'); return; }
    try {
      const res = await api.post('/conversations', {
        userId: startForm.userId,
        propertyId: startForm.propertyId || undefined,
        subject: startForm.subject.trim() || undefined,
      });
      toast.success(res.data.message || 'Conversation ready');
      setStartOpen(false);
      await loadConversations();
      setActiveId(res.data.data._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const roleIcon = (role) => role === 'staff' ? Wrench : role === 'owner' ? Building2 : role === 'agent' ? Users : User;

  return (
    <div>
      <PageHeader
        title="Messages"
        description="Chat in real time with owners, agents, customers and maintenance staff."
        actions={<><Button variant="outline" size="sm" icon={RefreshCw} onClick={loadConversations} loading={loadingConversations}>Refresh</Button><Button size="sm" icon={Plus} onClick={openStart}>New message</Button></>}
      />

      {error && <Alert tone="error" className="mb-4" title="Messaging unavailable">{error}</Alert>}

      <div className={`grid gap-4 lg:h-[calc(100dvh-10.5rem)] lg:min-h-[420px] lg:grid-cols-[330px_1fr] ${activeId ? 'h-[calc(100dvh-10.5rem)] min-h-[360px]' : ''}`}>
        {/* Conversation list */}
        <Card className={`flex min-h-0 flex-col overflow-hidden ${activeId ? 'hidden lg:flex' : 'flex max-h-[45vh] lg:max-h-none'}`}>
          <div className="border-b border-navy-100 p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations" className="input-base h-10 pl-9 text-sm" />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadingConversations ? (
              <div className="space-y-2 p-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={Inbox} className="py-16" title="No conversations" description={search ? 'No conversations match your search.' : 'Start a chat with an owner, agent or customer to see it here.'} action={!search && <Button size="sm" icon={Plus} onClick={openStart}>New message</Button>} />
            ) : filtered.map((c) => {
              const Icon = roleIcon(c.otherUser?.role);
              return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => setActiveId(c._id)}
                  className={`flex w-full items-start gap-3 border-b border-navy-100/70 px-4 py-3 text-left transition ${activeId === c._id ? 'bg-brand-50/70' : 'hover:bg-navy-50'}`}
                >
                  <div className="relative shrink-0">
                    <Avatar user={c.otherUser} size="md" />
                    {c.otherUser?.role && <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-white"><Icon className="h-3 w-3 text-brand-600" /></span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-navy-900">{c.otherUser?.name || 'Unknown user'}</p>
                      <span className="shrink-0 text-[10px] text-navy-400">{timeAgo(c.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-[11px] font-medium text-brand-700">{c.subject || c.property?.title || titleCase(c.otherUser?.role)}</p>
                    <p className="mt-0.5 truncate text-xs text-navy-500">{c.lastMessage?.text || 'No messages yet'}</p>
                  </div>
                  {c.unread > 0 && <span className="mt-1 grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">{c.unread}</span>}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Chat pane */}
        <Card className="flex min-h-0 flex-col overflow-hidden">
          {!active ? (
            <div className="grid flex-1 place-items-center p-6">
              <div className="max-w-sm text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-600"><MessageSquare className="h-7 w-7" /></div>
                <h2 className="mt-4 font-display text-lg font-bold text-navy-900">Select a conversation</h2>
                <p className="mt-1 text-sm text-navy-500">Choose a chat on the left, or start a new conversation with someone from your network.</p>
                <Button className="mt-5" icon={Plus} onClick={openStart}>New message</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-navy-100 px-4 py-3">
                <Button variant="ghost" size="sm" className="lg:hidden" icon={ArrowLeft} onClick={() => { setActiveId(''); setSearchParams({}); }} />
                <Avatar user={active.otherUser} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-navy-900">{active.otherUser?.name || 'Conversation'}</p>
                  <p className="flex items-center gap-1.5 text-[11px] text-navy-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {typing ? 'typing…' : titleCase(active.otherUser?.role || 'user')}
                    {active.otherUser?.phone && <span className="hidden truncate sm:inline">· {active.otherUser.phone}</span>}
                    {active.property?.title && <span className="truncate">· {active.property.title}</span>}
                  </p>
                </div>
                {active.subject && <Badge tone="slate" size="sm" className="hidden sm:inline-flex">{active.subject}</Badge>}
              </div>

              <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-navy-50/40 px-4 py-5">
                {meta.page > 1 && (
                  <div className="text-center">
                    <Button size="xs" variant="outline" onClick={() => { const next = messagePage - 1; setMessagePage(next); loadMessages(activeId, next); }}>Load earlier messages</Button>
                  </div>
                )}
                {loadingMessages ? <Spinner className="py-10" label="Loading messages…" /> : messages.length === 0 ? (
                  <div className="grid h-full place-items-center text-center text-sm text-navy-400">No messages yet. Say hello 👋</div>
                ) : messages.map((m) => {
                  const mine = String(m.sender?._id || m.sender) === String(user?._id);
                  return (
                    <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm sm:max-w-[70%] ${mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md border border-navy-100 bg-white text-navy-800'}`}>
                        {m.system ? (
                          <p className="text-xs italic opacity-80">{m.text}</p>
                        ) : (
                          <>
                            {!mine && <p className="mb-0.5 text-[10px] font-bold text-brand-600">{m.sender?.name || 'User'}</p>}
                            <p className="whitespace-pre-line break-words text-sm leading-relaxed">{m.text}</p>
                          </>
                        )}
                        {m.attachments?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {m.attachments.map((a, i) => (
                              <a key={i} href={a.url} target="_blank" rel="noreferrer" className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] underline ${mine ? 'bg-white/15' : 'bg-navy-50'}`}>
                                <Paperclip className="h-3 w-3" />{a.name || 'Attachment'}
                              </a>
                            ))}
                          </div>
                        )}
                        <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-white/70' : 'text-navy-400'}`}>
                          {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          {mine && <CheckCheck className="h-3 w-3" />}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {typing && (
                  <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md border border-navy-100 bg-white px-4 py-3"><span className="flex gap-1"><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-300" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-300 [animation-delay:150ms]" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-navy-300 [animation-delay:300ms]" /></span></div></div>
                )}
              </div>

              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t border-navy-100 px-4 py-2">
                  {attachments.map((a, i) => (
                    <span key={i} className="flex items-center gap-1 rounded-lg bg-navy-50 px-2 py-1 text-[11px] text-navy-600">
                      <Paperclip className="h-3 w-3" />{a.name || 'Attachment'}
                      <button type="button" onClick={() => setAttachments((list) => list.filter((_, idx) => idx !== i))} className="ml-1 text-rose-500">×</button>
                    </span>
                  ))}
                </div>
              )}

              <div className="sticky bottom-0 z-10 shrink-0 border-t border-navy-100 bg-white p-3 shadow-[0_-6px_18px_-12px_rgba(15,23,42,0.25)]">
                <div className="flex items-end gap-2">
                  <label className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl text-navy-500 hover:bg-navy-100" title="Attach an image">
                    <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => attach(e.target.files)} disabled={uploading} />
                    {uploading ? <Spinner className="w-10" /> : <Paperclip className="h-5 w-5" />}
                  </label>
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={text}
                    onChange={(e) => handleInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
                    }}
                    placeholder="Write a message…"
                    className="input-base max-h-32 min-h-10 w-full min-w-0 flex-1 resize-none py-2.5"
                  />
                  <Button onClick={send} loading={sending} disabled={!text.trim() && attachments.length === 0} title="Send message"><Send className="h-4 w-4" /><span className="hidden sm:inline">Send</span></Button>
                </div>
                <p className="mt-1.5 px-1 text-[10px] text-navy-400">Press Enter to send · Shift + Enter for a new line · Attachments are uploaded to your configured storage.</p>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Start a conversation */}
      <Modal
        open={startOpen}
        onClose={() => setStartOpen(false)}
        title="New conversation"
        description={user?.role === 'superadmin'
          ? 'All active members are available. Search by name or mobile number.'
          : 'Search any member by mobile number, or choose someone from your network.'}
        footer={<><Button variant="outline" onClick={() => setStartOpen(false)}>Cancel</Button><Button icon={Send} onClick={startConversation} disabled={!visibleRecipients.length || !startForm.userId}>Start chat</Button></>}
      >
        <div className="space-y-4">
          <div className="flex items-end gap-2">
            <Input
              label="Find member"
              icon={Search}
              className="h-10"
              value={directoryQuery}
              onChange={(e) => setDirectoryQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchDirectory(); } }}
              placeholder={user?.role === 'superadmin' ? 'Name or mobile number' : 'Mobile number, e.g. 9876543210'}
              hint={user?.role === 'superadmin' ? undefined : 'Enter at least 4 digits, then press Search.'}
            />
            <Button variant="outline" className="mb-0" icon={Search} loading={directoryLoading} onClick={searchDirectory}>Search</Button>
          </div>

          {visibleRecipients.length ? (
            <>
              <Select
                label="Recipient"
                required
                placeholder="Select a person"
                options={visibleRecipients.map((p) => ({
                  value: p._id,
                  label: `${p.name} · ${titleCase(p.role)}${p.phone ? ` · ${p.phone}` : ''}${p.company ? ` · ${p.company}` : ''}`,
                }))}
                value={startForm.userId}
                onChange={(e) => setStartForm((f) => ({ ...f, userId: e.target.value }))}
              />
              {startForm.userId && visibleRecipients.find((p) => p._id === startForm.userId) && (
                <div className="rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-2 text-xs text-navy-600">
                  <strong className="text-navy-900">{visibleRecipients.find((p) => p._id === startForm.userId).name}</strong>
                  {' · '}{titleCase(visibleRecipients.find((p) => p._id === startForm.userId).role)}
                  {visibleRecipients.find((p) => p._id === startForm.userId).phone && ` · ${visibleRecipients.find((p) => p._id === startForm.userId).phone}`}
                </div>
              )}
              <Select label="Related property (optional)" placeholder="No property" options={properties.map((p) => ({ value: p._id, label: p.title }))} value={startForm.propertyId} onChange={(e) => setStartForm((f) => ({ ...f, propertyId: e.target.value }))} hint={properties.length === 0 ? 'Available when you can browse listings.' : undefined} />
              <Input label="Subject" value={startForm.subject} onChange={(e) => setStartForm((f) => ({ ...f, subject: e.target.value }))} placeholder="e.g. Question about your listing" />
            </>
          ) : (
            <Alert tone="info" icon={ShieldCheck} title="No members found yet">
              {user?.role === 'superadmin'
                ? 'No active members match that search.'
                : 'Search a mobile number above, or open a property listing and click Message to reach its owner or agent.'}
            </Alert>
          )}
        </div>
      </Modal>
    </div>
  );
}
