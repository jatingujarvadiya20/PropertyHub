import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles, Send, Bot, User, Search, Home, Wallet, Compass, WandSparkles,
  Info, TrendingUp, ArrowRight, Loader2, BadgeCheck, BarChart3, Trash2,
} from 'lucide-react';
import api from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import {
  PageHeader, Button, Input, Select, Card, CardHeader, Badge, Alert, Tabs,
  EmptyState, StatCard, Textarea,
} from '../../components/ui/Primitives';
import { PropertyCard } from '../../components/property/PropertyCard';
import { clearChatHistory, defaultAssistantMessages, loadChatHistory, saveChatHistory } from '../../lib/chatHistory';
import { AMENITIES, CITIES, PROPERTY_TYPES, FURNISHING_OPTIONS } from '../../lib/constants';
import { formatINR, titleCase, cn } from '../../lib/utils';

const SUGGESTIONS = [
  'Find a 2BHK apartment in Mumbai under ₹50,000',
  'How do I list my property?',
  'What documents do I need to rent a flat?',
  'How does maintenance work?',
  'Suggest a good family neighbourhood in Pune',
];

const stripMarkdown = (text = '') => String(text).replace(/\*\*/g, '').replace(/^\s*[-*]\s+/gm, '• ');

export default function AssistantPage() {
  const { user } = useAuth();
  const toast = useToast();
  const userId = user?._id || user?.email || 'guest';
  const savedChat = useMemo(() => loadChatHistory(userId), [userId]);
  const [tab, setTab] = useState('chat');
  const [messages, setMessages] = useState(() => savedChat?.messages || defaultAssistantMessages(user?.name));
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMeta, setChatMeta] = useState(() => savedChat?.meta || null);
  const [chatProperties, setChatProperties] = useState(() => savedChat?.properties || []);
  const [hydratedKey, setHydratedKey] = useState(userId);
  const messageListRef = useRef(null);

  useEffect(() => {
    if (hydratedKey === userId) return;
    setMessages(savedChat?.messages || defaultAssistantMessages(user?.name));
    setChatMeta(savedChat?.meta || null);
    setChatProperties(savedChat?.properties || []);
    setHydratedKey(userId);
  }, [hydratedKey, userId, savedChat, user]);

  useEffect(() => {
    if (hydratedKey !== userId) return;
    saveChatHistory(userId, { messages, meta: chatMeta, properties: chatProperties });
  }, [hydratedKey, userId, messages, chatMeta, chatProperties]);

  useEffect(() => {
    const list = messageListRef.current;
    if (!list || tab !== 'chat') return;
    list.scrollTo({ top: list.scrollHeight, behavior: 'auto' });
  }, [messages, chatBusy, chatProperties, tab, hydratedKey]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [searchBusy, setSearchBusy] = useState(false);

  const [budget, setBudget] = useState('');
  const [budgetCategory, setBudgetCategory] = useState('rent');
  const [budgetCity, setBudgetCity] = useState('');
  const [budgetResult, setBudgetResult] = useState(null);
  const [budgetBusy, setBudgetBusy] = useState(false);

  const [estimateForm, setEstimateForm] = useState({
    city: 'Mumbai', type: 'apartment', area: 1000, bedrooms: 2,
    furnishing: 'semi_furnished', amenities: ['24x7 Security'],
  });
  const [estimateResult, setEstimateResult] = useState(null);
  const [estimateBusy, setEstimateBusy] = useState(false);

  const [recommendations, setRecommendations] = useState(null);
  const [recBusy, setRecBusy] = useState(false);

  const startNewChat = () => {
    clearChatHistory(userId);
    setMessages(defaultAssistantMessages(user?.name));
    setChatMeta(null);
    setChatProperties([]);
    setChatInput('');
  };

  const sendChat = async (text) => {
    const message = (text || chatInput).trim();
    if (!message || chatBusy) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content })).slice(-20);
    setMessages((list) => [...list, { role: 'user', content: message }]);
    setChatInput('');
    setChatBusy(true);
    try {
      const res = await api.post('/ai/chat', { message, history });
      const data = res.data.data || {};
      setMessages((list) => [...list, { role: 'assistant', content: data.reply || 'I could not generate a reply. Please try again.' }]);
      setChatMeta({ provider: data.provider, suggestions: data.suggestions || [], aiEnabled: data.aiEnabled });
      setChatProperties(data.properties || []);
    } catch (err) {
      toast.error(err.message);
      setMessages((list) => [...list, { role: 'assistant', content: 'Sorry, something went wrong while answering. Please try again.' }]);
    } finally {
      setChatBusy(false);
    }
  };

  const runSearch = async (e) => {
    e?.preventDefault();
    if (searchQuery.trim().length < 2) {
      toast.warning('Describe what you are looking for');
      return;
    }
    setSearchBusy(true);
    try {
      const res = await api.post('/ai/search', { query: searchQuery.trim() });
      setSearchResult(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSearchBusy(false);
    }
  };

  const runBudget = async (e) => {
    e?.preventDefault();
    if (!Number(budget)) {
      toast.warning('Enter your maximum budget');
      return;
    }
    setBudgetBusy(true);
    try {
      const params = { budget: Number(budget), category: budgetCategory };
      if (budgetCity) params.city = budgetCity;
      const res = await api.get('/ai/budget', { params });
      setBudgetResult(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBudgetBusy(false);
    }
  };

  const runEstimate = async (e) => {
    e?.preventDefault();
    setEstimateBusy(true);
    try {
      const res = await api.post('/ai/estimate-rent', {
        city: estimateForm.city,
        type: estimateForm.type,
        area: Number(estimateForm.area),
        bedrooms: Number(estimateForm.bedrooms),
        furnishing: estimateForm.furnishing,
        amenities: estimateForm.amenities,
      });
      setEstimateResult(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setEstimateBusy(false);
    }
  };

  const runRecommendations = async () => {
    setRecBusy(true);
    try {
      const res = await api.get('/ai/recommendations');
      setRecommendations(res.data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRecBusy(false);
    }
  };

  const toggleAmenity = (a) => setEstimateForm((f) => ({
    ...f,
    amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a],
  }));

  return (
    <div>
      <PageHeader
        title="ProHub AI Assistant"
        description="Describe what you need in plain language, estimate fair rent, or get personalised listing recommendations."
        actions={<Badge tone={chatMeta?.aiEnabled ? 'emerald' : 'amber'} icon={Sparkles} dot>{chatMeta?.aiEnabled ? 'AI connected' : 'Local intelligence mode'}</Badge>}
        className="mb-4 [@media(max-height:700px)]:mb-3 [@media(max-height:700px)]:[&>div>p]:hidden"
      />

      <Alert tone="info" icon={Info} className="mb-5 [@media(max-height:700px)]:hidden" title={chatMeta?.aiEnabled ? 'Powered by your configured AI provider' : 'Working offline with a local engine'}>
        {chatMeta?.aiEnabled
          ? 'Answers are generated by the configured provider and grounded in PropertyHub data. Search results always come from live MongoDB listings.'
          : 'No AI key is configured, so the app uses a deterministic local parser and estimator. Everything still works — results are labelled with their source.'}
      </Alert>

      <div className="mb-5 [@media(max-height:700px)]:mb-3">
        <Tabs
          tabs={[
            { value: 'chat', label: 'Ask the assistant', icon: Bot },
            { value: 'search', label: 'Natural language search', icon: Search },
            { value: 'budget', label: 'Budget finder', icon: Wallet },
            { value: 'estimate', label: 'Rent estimator', icon: TrendingUp },
            { value: 'recommend', label: 'For you', icon: Compass },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'chat' && (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <Card className="flex h-[min(620px,calc(100dvh-13rem))] min-h-[180px] flex-col overflow-hidden">
            <CardHeader
              title="Chat with ProHub AI Assistant"
              subtitle="Ask anything about renting, buying or managing property"
              icon={Bot}
              action={(
                <button type="button" onClick={startNewChat} className="grid h-8 w-8 place-items-center rounded-lg text-navy-500 transition hover:bg-navy-50 hover:text-brand-700" aria-label="Clear chat history" title="Clear chat history">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            />
            <div ref={messageListRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-navy-50/30 p-4">
              {messages.map((m, i) => (
                <div key={i} className={cn('flex gap-2.5', m.role === 'user' && 'flex-row-reverse')}>
                  <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-xl', m.role === 'assistant' ? 'bg-brand-100 text-brand-700' : 'bg-navy-900 text-white')}>
                    {m.role === 'assistant' ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                  </span>
                  <div className={cn('max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm', m.role === 'assistant' ? 'rounded-tl-sm bg-white text-navy-700' : 'rounded-tr-sm bg-brand-600 text-white')}>
                    <p className="whitespace-pre-line">{stripMarkdown(m.content)}</p>
                  </div>
                </div>
              ))}
              {chatBusy && (
                <div className="flex items-center gap-2 text-xs text-navy-500"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</div>
              )}
            </div>
            {chatProperties.length > 0 && (
              <div className="border-t border-navy-100 px-4 py-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Matching listings</p>
                <div className="flex flex-wrap gap-2">
                  {chatProperties.slice(0, 4).map((p) => (
                    <Button key={p._id} to={p.type === 'pg' ? `/pg/${p.slug || p._id}` : `/properties/${p.slug || p._id}`} variant="soft" size="xs">{p.title.slice(0, 32)}…</Button>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); sendChat(); }} className="sticky bottom-0 z-10 flex shrink-0 items-center gap-2 border-t border-navy-100 bg-white p-3">
              <Input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask about homes, rent, agreements…" containerClassName="min-w-0 flex-1" />
              <Button type="submit" icon={Send} loading={chatBusy} disabled={!chatInput.trim()}>Send</Button>
            </form>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Try asking" subtitle="Click a prompt to get started" icon={WandSparkles} />
              <div className="space-y-1.5 p-3">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => sendChat(s)} disabled={chatBusy} className="flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-xs text-navy-700 transition hover:bg-brand-50 hover:text-brand-800 disabled:opacity-50">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" /> {s}
                  </button>
                ))}
              </div>
            </Card>
            {chatMeta?.suggestions?.length > 0 && (
              <Card>
                <CardHeader title="Follow-ups" icon={Compass} />
                <div className="space-y-1.5 p-3">
                  {chatMeta.suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => sendChat(s)} disabled={chatBusy} className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-navy-700 hover:bg-navy-50">{s}</button>
                  ))}
                </div>
              </Card>
            )}
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">Response source</p>
              <p className="mt-1 text-sm font-semibold text-navy-900">{titleCase(chatMeta?.provider || 'local-fallback')}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-navy-500">Listings shown in chat are always fetched from approved MongoDB listings, regardless of the answer provider.</p>
            </Card>
          </div>
        </div>
      )}

      {tab === 'search' && (
        <div>
          <Card className="mb-5 p-4">
            <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row">
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="e.g. fully furnished 2BHK in Pune under 35k with parking" icon={Search} containerClassName="w-full min-w-0 sm:flex-1" />
              <Button type="submit" icon={Sparkles} loading={searchBusy}>Find homes</Button>
            </form>
          </Card>
          {searchResult ? (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-3">
                <StatCard label="Matches" value={searchResult.count} icon={Home} tone="emerald" />
                <StatCard label="City" value={searchResult.filters?.city || 'Any'} icon={Compass} tone="violet" />
                <StatCard label="Parser" value={titleCase(searchResult.provider || 'local')} icon={BadgeCheck} tone="amber" />
              </div>
              <Alert tone="info" className="mb-4" title="How we understood your request">{searchResult.interpretation}</Alert>
              {searchResult.properties?.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {searchResult.properties.map((p) => <PropertyCard key={p._id} property={p} />)}
                </div>
              ) : (
                <Card><EmptyState icon={Home} title="No exact matches" description="Try a wider budget, a nearby city or fewer filters. The marketplace has hundreds of verified listings." /></Card>
              )}
            </>
          ) : (
            <Card><EmptyState icon={Search} title="Describe your ideal home" description="The assistant converts your sentence into filters for city, budget, bedrooms, furnishing and amenities, then searches live listings." /></Card>
          )}
        </div>
      )}

      {tab === 'budget' && (
        <div>
          <Card className="mb-5 p-4">
            <form onSubmit={runBudget} className="grid gap-3 sm:grid-cols-4">
              <Input label="Maximum monthly budget (₹)" type="number" min="1" required value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="50000" />
              <Select label="Category" options={[{ value: 'rent', label: 'Rent' }, { value: 'sale', label: 'Buy' }]} value={budgetCategory} onChange={(e) => setBudgetCategory(e.target.value)} />
              <Select label="City" options={[{ value: '', label: 'Any city' }, ...CITIES.map((c) => ({ value: c, label: c }))]} value={budgetCity} onChange={(e) => setBudgetCity(e.target.value)} />
              <div className="flex items-end"><Button type="submit" icon={Search} loading={budgetBusy} fullWidth>Find options</Button></div>
            </form>
          </Card>
          {budgetResult ? (
            <>
              <Alert tone="info" className="mb-4" title="Budget insight">{budgetResult.insight}</Alert>
              {budgetResult.suggestedCities?.length > 0 && (
                <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {budgetResult.suggestedCities.map((c) => (
                    <Card key={c.city} className="p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-navy-400">{c.city}</p>
                      <p className="mt-1 text-lg font-extrabold text-navy-900">{c.listings} homes</p>
                      <p className="text-[11px] text-navy-500">Avg {formatINR(c.average)}</p>
                    </Card>
                  ))}
                </div>
              )}
              {budgetResult.properties?.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {budgetResult.properties.map((p) => <PropertyCard key={p._id} property={p} />)}
                </div>
              ) : (
                <Card><EmptyState icon={Wallet} title="No homes in this budget yet" description="Try a slightly higher budget or choose another city. New listings are added every day." /></Card>
              )}
            </>
          ) : (
            <Card><EmptyState icon={Wallet} title="Find homes that fit your budget" description="Enter an amount and we will surface verified listings below it, plus cities with the best options." /></Card>
          )}
        </div>
      )}

      {tab === 'estimate' && (
        <div className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
          <Card>
            <CardHeader title="Estimate fair rent" subtitle="Based on local comparables and property attributes" icon={TrendingUp} />
            <form onSubmit={runEstimate} className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="City" options={CITIES.map((c) => ({ value: c, label: c }))} value={estimateForm.city} onChange={(e) => setEstimateForm((f) => ({ ...f, city: e.target.value }))} />
                <Select label="Property type" options={PROPERTY_TYPES} value={estimateForm.type} onChange={(e) => setEstimateForm((f) => ({ ...f, type: e.target.value }))} />
                <Input label="Carpet area (sqft)" type="number" min="100" value={estimateForm.area} onChange={(e) => setEstimateForm((f) => ({ ...f, area: e.target.value }))} />
                <Input label="Bedrooms" type="number" min="0" max="20" value={estimateForm.bedrooms} onChange={(e) => setEstimateForm((f) => ({ ...f, bedrooms: e.target.value }))} />
                <Select label="Furnishing" options={FURNISHING_OPTIONS} value={estimateForm.furnishing} onChange={(e) => setEstimateForm((f) => ({ ...f, furnishing: e.target.value }))} containerClassName="sm:col-span-2" />
              </div>
              <div>
                <p className="label-base">Premium amenities</p>
                <div className="flex flex-wrap gap-1.5">
                  {AMENITIES.slice(0, 12).map((a) => (
                    <button key={a} type="button" onClick={() => toggleAmenity(a)} className={cn('rounded-full border px-2 py-1 text-[10px] font-semibold transition', estimateForm.amenities.includes(a) ? 'border-brand-600 bg-brand-600 text-white' : 'border-navy-200 text-navy-600 hover:border-brand-300')}>{a}</button>
                  ))}
                </div>
              </div>
              <Button type="submit" icon={Sparkles} loading={estimateBusy} fullWidth>Estimate rent</Button>
            </form>
          </Card>

          <div className="space-y-4">
            {estimateResult ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label="Estimated rent" value={formatINR(estimateResult.estimate || estimateResult.monthly)} icon={Wallet} tone="emerald" hint="Per month" />
                  <StatCard label="Suggested deposit" value={formatINR(estimateResult.deposit)} icon={BadgeCheck} tone="violet" />
                  <StatCard label="Confidence" value={`${Math.round((estimateResult.confidence || 0.72) * 100)}%`} icon={BarChart3} tone="amber" />
                </div>
                <Card>
                  <CardHeader title="Expected range" subtitle={`${titleCase(estimateResult.provider || 'local engine')} · ${estimateResult.note || ''}`} icon={TrendingUp} />
                  <div className="p-4">
                    <div className="flex items-center justify-between rounded-xl bg-brand-50 px-4 py-3 text-sm font-bold text-brand-900">
                      <span>{formatINR(estimateResult.range?.low)}</span>
                      <ArrowRight className="h-4 w-4" />
                      <span>{formatINR(estimateResult.range?.high)}</span>
                    </div>
                    <div className="mt-4 space-y-2">
                      {(estimateResult.factors || []).map((f, i) => {
                        const label = typeof f === 'string' ? f : f?.label;
                        const impact = typeof f === 'string' ? '' : f?.impact;
                        return (
                          <div key={`${label || 'factor'}-${i}`} className="flex justify-between gap-3 text-xs">
                            <span className="text-navy-500">{label}</span>
                            {impact && <span className="text-right font-semibold text-navy-800">{impact}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </Card>
                {estimateResult.comparables?.length > 0 && (
                  <Card>
                    <CardHeader title="Live comparables" subtitle="Approved rentals in the same city and type" icon={Home} />
                    <div className="divide-y divide-navy-100">
                      {estimateResult.comparables.map((p) => (
                        <div key={p._id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                          <p className="truncate text-xs font-semibold text-navy-800">{p.title}</p>
                          <span className="shrink-0 text-xs font-bold text-brand-700">{formatINR(p.rent)}/mo</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            ) : (
              <Card><EmptyState icon={TrendingUp} title="Get a fair-rent estimate" description="Choose the city, size and features. The estimator compares live listings and explains every factor." /></Card>
            )}
          </div>
        </div>
      )}

      {tab === 'recommend' && (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-navy-900">Recommended for you</h2>
              <p className="text-xs text-navy-500">Based on your saved homes, current lease and popular verified listings.</p>
            </div>
            <Button size="sm" icon={Sparkles} onClick={runRecommendations} loading={recBusy}>Refresh picks</Button>
          </div>
          {recommendations ? (
            <>
              {recommendations.basis && (
                <Alert tone="info" className="mb-4" title="Why these?">
                  Cities: {recommendations.basis.cities?.join(', ') || 'all cities'} · Types: {recommendations.basis.types?.join(', ') || 'all types'} · Budget signal: {formatINR(recommendations.basis.avgBudget)}
                </Alert>
              )}
              {recommendations.recommendations?.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {recommendations.recommendations.map((p) => (
                    <div key={p._id}>
                      <PropertyCard property={p} />
                      <div className="mt-1.5 rounded-xl border border-brand-100 bg-brand-50/50 p-2.5">
                        <p className="text-[11px] font-bold text-brand-800">{p.matchScore}% match</p>
                        <p className="mt-0.5 text-[10px] text-brand-700">{p.matchReasons?.join(' · ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Card><EmptyState icon={Compass} title="No recommendations yet" description="Save a few properties or book a rental and we will learn your preferences." /></Card>
              )}
            </>
          ) : (
            <Card><EmptyState icon={Compass} title="Personalised picks are ready" description="We will analyse your saved homes, lease and browsing preferences to suggest the best verified listings." action={<Button icon={Sparkles} onClick={runRecommendations} loading={recBusy}>Show recommendations</Button>} /></Card>
          )}
        </div>
      )}
    </div>
  );
}
