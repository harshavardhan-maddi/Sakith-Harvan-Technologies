import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Send, Mic, MicOff, X, Volume2, VolumeX, ScanEye, ArrowRight, Mail, MessageCircle, Sparkles } from 'lucide-react';
import { answerQuestion, ORBIT_CONTACTS, SUGGESTIONS, whatsappLink, gmailLink, scrollToSection } from './orbitKnowledge';

const SpeechRecognitionAPI =
  typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

const toSpeech = (msg) =>
  [msg.text, ...(msg.steps || []).map((s, i) => `Step ${i + 1}. ${s}`)]
    .join('. ')
    .replace(/₹\s?([\d,]+)/g, '$1 rupees')
    .replace(/[•·—]/g, ',')
    .replace(/\n+/g, '. ')
    .replace(/"/g, '');

const OrbitAvatar = ({ size = 'w-9 h-9' }) => (
  <div className={`${size} relative shrink-0 rounded-full bg-gradient-to-br from-blue-600 to-sky-500 flex items-center justify-center shadow-md`}>
    <div className="absolute inset-1 rounded-full border border-white/40" />
    <div className="w-2.5 h-2.5 rounded-full bg-slate-900" />
    <div className="absolute w-1.5 h-1.5 rounded-full bg-sky-200 top-0.5 right-1.5" />
  </div>
);

const ContactCards = ({ query }) => (
  <div className="mt-3 space-y-2">
    {ORBIT_CONTACTS.map((c) => (
      <div key={c.id} className="rounded-xl border border-white/10 bg-slate-950 p-3">
        <p className="text-xs font-bold text-white">{c.name}</p>
        <p className="text-[11px] text-slate-400 mb-2">{c.role}</p>
        <div className="flex flex-col gap-1.5">
          <a
            href={whatsappLink(c.phoneClean, query)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg bg-green-500/10 border border-green-500/30 px-2.5 py-1.5 text-xs font-semibold text-green-300 hover:bg-green-500/20"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{c.phone}</span>
            <span className="ml-auto text-[10px] font-medium text-green-400">WhatsApp</span>
          </a>
          <a
            href={gmailLink(c.email, query)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/30 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 min-w-0"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{c.email}</span>
            <span className="ml-auto text-[10px] font-medium text-red-400 shrink-0">Gmail</span>
          </a>
        </div>
      </div>
    ))}
  </div>
);

export const OrbitAssistant = ({ openModal, hidden }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState(() => [
    {
      role: 'bot',
      text: "Hi, I'm Orbit! Ask me anything about Sakith Harvan Technologies — by typing or tapping the mic. I can also look at the page you're on and guide you step by step.",
    },
  ]);
  const [listening, setListening] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const recognitionRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const ctxRef = useRef({ openModal });
  ctxRef.current = { openModal };

  useEffect(() => {
    // Scroll to the latest question so the start of a long answer stays in view.
    const box = scrollRef.current;
    if (!box) return;
    const lastUser = [...box.querySelectorAll('[data-msg="user"]')].pop();
    box.scrollTo({ top: lastUser ? lastUser.offsetTop - 12 : box.scrollHeight, behavior: 'smooth' });
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 150);
    else {
      recognitionRef.current?.abort();
      if (canSpeak) window.speechSynthesis.cancel();
    }
  }, [isOpen]);

  const speak = useCallback((msg) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(toSpeech(msg));
    u.lang = 'en-IN';
    u.rate = 1.02;
    const voice = window.speechSynthesis.getVoices().find((v) => /en[-_]IN/i.test(v.lang)) ||
      window.speechSynthesis.getVoices().find((v) => /^en/i.test(v.lang));
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  }, []);

  const ask = useCallback(
    (question, { fromVoice = false } = {}) => {
      const q = question.trim();
      if (!q) return;
      const reply = { role: 'bot', ...answerQuestion(q, ctxRef.current) };
      setMessages((m) => [...m, { role: 'user', text: q }, reply]);
      setInput('');
      if (fromVoice || voiceReplies) speak(reply);
      if (reply.autoNavigate && reply.navigateTo) scrollToSection(reply.navigateTo);
    },
    [speak, voiceReplies]
  );

  const toggleListening = () => {
    if (!SpeechRecognitionAPI) {
      setMessages((m) => [
        ...m,
        { role: 'bot', text: "Voice input isn't supported in this browser. Please try Chrome, Edge or Safari, or type your question." },
      ]);
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    if (canSpeak) window.speechSynthesis.cancel();
    const rec = new SpeechRecognitionAPI();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      setInput(finalText + interim);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setMessages((m) => [...m, { role: 'bot', text: 'Microphone access was blocked. Please allow the microphone for this site and try again.' }]);
      }
    };
    rec.onend = () => {
      setListening(false);
      if (finalText.trim()) {
        setVoiceReplies(true);
        ask(finalText, { fromVoice: true });
      }
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const goTo = (section) => scrollToSection(section);

  if (hidden) return null;

  return (
    <>
      {/* Floating launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Orbit assistant"
          className="fixed bottom-24 right-4 sm:right-6 z-[60] group flex items-center gap-2 rounded-full bg-slate-900 border border-blue-500/40 shadow-xl shadow-blue-600/20 pl-1.5 pr-4 py-1.5 hover:shadow-blue-600/40 transition-shadow"
        >
          <span className="relative">
            <span className="absolute inset-0 rounded-full bg-blue-500/40 animate-ping" />
            <OrbitAvatar />
          </span>
          <span className="text-xs font-bold text-white">Ask Orbit</span>
        </button>
      )}

      {/* Chat panel */}
      {isOpen && (
        <section
          aria-label="Orbit assistant"
          className="fixed z-[60] right-2 sm:right-6 bottom-4 sm:bottom-6 w-[calc(100vw-1rem)] sm:w-[380px] h-[min(620px,calc(100vh-2rem))] flex flex-col rounded-2xl bg-slate-900 border border-white/10 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <header className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-blue-600 to-sky-500 text-white">
            <OrbitAvatar />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-tight">Orbit</p>
              <p className="text-[11px] text-blue-50 leading-tight">
                {listening ? 'Listening…' : 'Sakith Harvan assistant · text & voice'}
              </p>
            </div>
            {canSpeak && (
              <button
                type="button"
                onClick={() => {
                  if (voiceReplies) window.speechSynthesis.cancel();
                  setVoiceReplies((v) => !v);
                }}
                className="p-1.5 rounded-lg hover:bg-white/20"
                aria-label={voiceReplies ? 'Turn off spoken replies' : 'Turn on spoken replies'}
                title={voiceReplies ? 'Spoken replies on' : 'Spoken replies off'}
              >
                {voiceReplies ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            )}
            <button type="button" onClick={() => setIsOpen(false)} className="p-1.5 rounded-lg hover:bg-white/20" aria-label="Close Orbit">
              <X className="w-4 h-4" />
            </button>
          </header>

          {/* Messages */}
          <div ref={scrollRef} className="relative flex-1 overflow-y-auto px-3 py-4 space-y-3 bg-slate-950" aria-live="polite">
            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} data-msg="user" className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2 text-sm text-white whitespace-pre-wrap">{m.text}</p>
                </div>
              ) : (
                <div key={i} className="flex gap-2 items-start">
                  <OrbitAvatar size="w-7 h-7" />
                  <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-slate-900 border border-white/10 px-3.5 py-2.5 text-sm text-slate-100">
                    <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                    {m.steps?.length > 0 && (
                      <ol className="mt-2 space-y-1.5">
                        {m.steps.map((s, j) => (
                          <li key={j} className="flex gap-2 text-[13px] text-slate-200">
                            <span className="shrink-0 w-5 h-5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-bold flex items-center justify-center">
                              {j + 1}
                            </span>
                            <span className="pt-0.5">{s}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {m.contacts && <ContactCards query={m.unanswered || ''} />}
                    {m.navigateTo && (
                      <button
                        type="button"
                        onClick={() => goTo(m.navigateTo)}
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:underline"
                      >
                        Go to {m.navigateLabel || 'section'} <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {m.related?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.related.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => ask(r)}
                            className="text-[11px] rounded-full border border-white/10 bg-slate-950 px-2.5 py-1 text-slate-300 hover:border-blue-300 hover:text-blue-300 text-left"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                    {canSpeak && i > 0 && (
                      <button
                        type="button"
                        onClick={() => speak(m)}
                        className="mt-2 flex items-center gap-1 text-[11px] text-slate-400 hover:text-blue-600"
                        aria-label="Read this reply aloud"
                      >
                        <Volume2 className="w-3 h-3" /> Listen
                      </button>
                    )}
                  </div>
                </div>
              )
            )}

            {messages.length === 1 && (
              <div className="flex flex-wrap gap-1.5 pl-9">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="text-xs rounded-full border border-blue-500/40 bg-slate-900 px-3 py-1.5 text-blue-300 hover:bg-blue-500/10"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="border-t border-white/10 bg-slate-900 p-2.5 space-y-2"
          >
            <button
              type="button"
              onClick={() => ask("What's on my screen? Guide me with steps")}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-white/10 py-1.5 text-xs font-semibold text-slate-300 hover:border-blue-300 hover:text-blue-300"
            >
              <ScanEye className="w-3.5 h-3.5" /> Guide me through this screen
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleListening}
                aria-label={listening ? 'Stop listening' : 'Speak your question'}
                className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center border transition-colors ${
                  listening ? 'bg-red-500 border-red-500 text-white animate-pulse' : 'bg-slate-900 border-white/10 text-slate-300 hover:text-blue-300 hover:border-blue-300'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={listening ? 'Listening…' : 'Ask Orbit anything…'}
                className="flex-1 min-w-0 h-10 rounded-full border border-white/10 bg-slate-950 px-4 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
                aria-label="Your question"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send"
                className="shrink-0 w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center disabled:opacity-40 hover:bg-blue-700"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
              <Sparkles className="w-3 h-3" /> Answers come from this website
            </p>
          </form>
        </section>
      )}
    </>
  );
};
