import { useState, useEffect, useRef, useCallback } from "react";
import client from "@/api/client";
import { MessageSquare, X, Send, Trash2, Loader, Bot, User } from "lucide-react";

const QUICK_PROMPTS = [
  "Which orders are delayed?",
  "What inventory is low on stock?",
  "Show pending approvals",
  "What is the WIP status?",
  "Which styles are at risk?",
  "Summarise today's production",
];

function Message({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isUser ? "bg-zinc-900" : "bg-emerald-600"}`}>
        {isUser ? <User size={13} className="text-white" /> : <Bot size={13} className="text-white" />}
      </div>
      <div className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${isUser ? "bg-zinc-900 text-white rounded-tr-sm" : "bg-white border border-zinc-200 text-zinc-800 rounded-tl-sm"}`}>
        <p className="whitespace-pre-wrap">{msg.content}</p>
        {msg.created_at && (
          <p className={`text-xs mt-1 ${isUser ? "text-zinc-400" : "text-zinc-400"}`}>
            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-2.5">
      <div className="w-7 h-7 rounded-full bg-emerald-600 flex items-center justify-center shrink-0">
        <Bot size={13} className="text-white" />
      </div>
      <div className="bg-white border border-zinc-200 rounded-xl rounded-tl-sm px-4 py-3">
        <div className="flex gap-1 items-center">
          {[0, 150, 300].map(d => (
            <div key={d} className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Focus input when opened
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 100);
  }, [open]);

  const initSession = useCallback(async () => {
    if (initialized) return;
    const newId = crypto.randomUUID();
    setSessionId(newId);
    setInitialized(true);
    // Welcome message
    setMessages([{
      role: "assistant",
      content: "Hi! I'm your Line Apparel ERP assistant. I have live access to your styles, orders, inventory, and WIP data.\n\nAsk me anything like:\n• \"Which orders are delayed?\"\n• \"What inventory is low?\"\n• \"Show pending approvals\"",
      created_at: new Date().toISOString(),
    }]);
  }, [initialized]);

  const sendMessage = async (text) => {
    const msg = text || input.trim();
    if (!msg || loading) return;
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: msg, created_at: new Date().toISOString() }]);
    setLoading(true);
    try {
      const res = await client.post("/ai/chat", { message: msg, session_id: sessionId });
      setSessionId(res.data.session_id);
      setMessages(prev => [...prev, { role: "assistant", content: res.data.reply, created_at: new Date().toISOString() }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: "assistant", content: `Sorry, I couldn't process that: ${err.userMessage || "Please try again."}`, created_at: new Date().toISOString() }]);
    }
    setLoading(false);
  };

  const clearChat = () => {
    setMessages([]);
    setSessionId(crypto.randomUUID());
    setInitialized(false);
    initSession();
  };

  const handleOpen = () => {
    setOpen(true);
    if (!initialized) initSession();
  };

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={handleOpen}
        className={`fixed bottom-5 right-5 w-12 h-12 bg-zinc-900 hover:bg-zinc-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all duration-200 z-[60] ${open ? "scale-0 opacity-0" : "scale-100 opacity-100"}`}
        data-testid="ai-chat-btn"
        title="AI Assistant"
      >
        <MessageSquare size={20} strokeWidth={1.5} />
      </button>

      {/* Chat panel */}
      <div className={`fixed bottom-5 right-5 w-96 bg-white border border-zinc-200 rounded-2xl shadow-2xl flex flex-col z-[60] transition-all duration-300 origin-bottom-right ${open ? "scale-100 opacity-100" : "scale-0 opacity-0 pointer-events-none"}`}
        style={{ height: "520px" }}
        data-testid="ai-chat-panel">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100 bg-zinc-900 rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-emerald-500 rounded-full flex items-center justify-center">
              <Bot size={14} className="text-white" />
            </div>
            <div>
              <p className="text-white text-sm font-semibold">ERP Assistant</p>
              <p className="text-zinc-400 text-xs">Live system data · GPT-4o</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={clearChat} className="text-zinc-500 hover:text-zinc-300 transition-colors" title="Clear chat" data-testid="clear-chat-btn">
              <Trash2 size={13} strokeWidth={1.5} />
            </button>
            <button onClick={() => setOpen(false)} className="text-zinc-500 hover:text-zinc-300 transition-colors" data-testid="close-chat-btn">
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-50">
          {messages.map((msg, i) => <Message key={i} msg={msg} />)}
          {loading && <TypingIndicator />}
          <div ref={bottomRef} />
        </div>

        {/* Quick prompts */}
        {messages.length <= 1 && !loading && (
          <div className="px-3 pb-2 flex gap-1.5 flex-wrap border-t border-zinc-100 pt-2 bg-white">
            {QUICK_PROMPTS.slice(0, 3).map(p => (
              <button key={p} onClick={() => sendMessage(p)}
                className="text-xs bg-zinc-100 hover:bg-zinc-200 text-zinc-700 px-2.5 py-1.5 rounded-lg transition-colors text-left"
                data-testid={`quick-prompt-${p.substring(0, 10)}`}>
                {p}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="px-3 pb-3 pt-2 bg-white rounded-b-2xl border-t border-zinc-100">
          <div className="flex gap-2 items-end">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder="Ask about orders, inventory, delays…"
              rows={2}
              className="flex-1 text-sm border border-zinc-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:border-zinc-500 transition-colors"
              data-testid="ai-message-input"
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              className="w-9 h-9 bg-zinc-900 hover:bg-zinc-700 text-white rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              data-testid="ai-send-btn"
            >
              {loading ? <Loader size={14} className="animate-spin" /> : <Send size={14} strokeWidth={2} />}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
