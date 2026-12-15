import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, MessageSquarePlus, Send, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface Conversation {
  id: number;
  title: string;
  updated_at: string;
}

interface Message {
  id: number;
  sender: 'USER' | 'ASSISTANT';
  content: string;
  created_at?: string;
}

const SUGGESTED_QUESTIONS = [
  'Analyze my current academic performance and explain my risk status.',
  'Which subject has my lowest attendance and how many classes do I need for 80%?',
  'Explain dynamic programming vs greedy algorithms with a clear Python example.',
  'Give me a step-by-step revision checklist for Operating Systems deadlocks.',
];

export function EduBuddyPage() {
  const { apiFetch } = useAuth();
  const [aiStatus, setAiStatus] = useState<{ configured: boolean; model: string } | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    const res = await apiFetch<{ conversations: Conversation[] }>('/api/ai/conversations');
    setConversations(res.conversations);
    if (!activeConvId && res.conversations[0]) {
      setActiveConvId(res.conversations[0].id);
    }
  }, [apiFetch, activeConvId]);

  useEffect(() => {
    apiFetch<{ configured: boolean; model: string }>('/api/ai/status').then(setAiStatus).catch(() => {});
    loadConversations();
  }, [apiFetch, loadConversations]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    apiFetch<{ messages: Message[] }>(`/api/ai/conversations/${activeConvId}/messages`)
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [apiFetch, activeConvId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = async () => {
    const res = await apiFetch<{ conversation: Conversation }>('/api/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: 'New EduBuddy Session' }),
    });
    setConversations((prev) => [res.conversation, ...prev]);
    setActiveConvId(res.conversation.id);
    setMessages([]);
    setError(null);
  };

  const handleDeleteConv = async (id: number) => {
    await apiFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeConvId === id) {
      setActiveConvId(next[0]?.id ?? null);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!textOverride) setInput('');
    setError(null);

    const optimisticUser: Message = { id: Date.now(), sender: 'USER', content: text };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await apiFetch<{
        conversationId: number;
        userMessage: Message;
        assistantMessage: Message;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ conversationId: activeConvId ?? undefined, message: text }),
      });

      if (!activeConvId) {
        setActiveConvId(res.conversationId);
        loadConversations();
      }
      setMessages((prev) => [...prev.slice(0, -1), res.userMessage, res.assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = (id: number, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="h-[calc(100vh-8.5rem)] min-h-[540px] bg-white rounded-xl border border-slate-200 flex overflow-hidden">
      {/* Left Conversation History */}
      <div className="w-64 border-r border-slate-200 bg-slate-50 flex flex-col shrink-0 hidden md:flex">
        <div className="p-3 border-b border-slate-200">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>New Conversation</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center justify-between px-3 py-2 rounded-lg text-xs cursor-pointer ${
                activeConvId === c.id ? 'bg-white border border-slate-200 text-slate-900 font-medium' : 'text-slate-600 hover:bg-slate-100'
              }`}
              onClick={() => setActiveConvId(c.id)}
            >
              <span className="truncate">{c.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteConv(c.id);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600"
                title="Clear conversation"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Main Chat Panel */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/edubuddy_avatar_1797339515437.jpg"
              alt="EduBuddy AI Assistant"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
            />
            <div>
              <h1 className="font-display font-bold text-base text-slate-900">EduBuddy — Personal Academic Assistant</h1>
              <p className="text-xs text-slate-500">
                Grounded in your verified marks, attendance, and academic risk records
              </p>
            </div>
          </div>
          <button
            onClick={handleNewChat}
            className="md:hidden px-3 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg"
          >
            New Chat
          </button>
        </div>

        {aiStatus && !aiStatus.configured && (
          <div className="mx-5 mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Gemini API key is not currently set on the server. Configure <code className="font-mono">GEMINI_API_KEY</code> in the environment Secrets panel to enable live EduBuddy responses. All analytics, ML, and import modules remain fully functional.
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
          {messages.length === 0 && (
            <div className="max-w-2xl mx-auto py-8 space-y-6">
              <div className="text-center space-y-2">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  How can EduBuddy help you succeed today?
                </h2>
                <p className="text-sm text-slate-500">
                  Ask about your academic records, attendance targets, programming concepts, or exam preparation.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="p-3.5 text-left text-xs text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30 rounded-xl transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.sender === 'USER' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.sender === 'USER'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                <div>{m.content}</div>
                {m.sender === 'ASSISTANT' && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                    <span>EduBuddy AI</span>
                    <button
                      onClick={() => handleCopy(m.id, m.content)}
                      className="inline-flex items-center gap-1 hover:text-slate-700"
                    >
                      {copiedId === m.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Sparkles className="w-4 h-4 animate-spin text-indigo-600" />
              <span>EduBuddy is thinking...</span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 bg-white border-t border-slate-200 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask EduBuddy anything about your studies, marks, or attendance..."
            className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl flex items-center gap-2 disabled:opacity-50"
          >
            <span>Send</span>
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
