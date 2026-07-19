import { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';

// ─── Markdown renderer simples e seguro ────────────────────────────────────
function renderMarkdown(text) {
  if (!text) return '';
  return text
    // Negrito **texto**
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Itálico *texto* (sem ser **)
    .replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>')
    // Código inline `code`
    .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
    // Separador ---
    .replace(/^---$/gm, '<hr class="msg-divider"/>')
    // Quebras de linha
    .replace(/\n/g, '<br/>');
}

// ─── Welcome Screen ─────────────────────────────────────────────────────────
function WelcomeScreen({ onQuickStart }) {
  const suggestions = [
    { icon: '💬', text: "Let's have a conversation!", mode: 'conversation' },
    { icon: '📚', text: 'Teach me some grammar rules', mode: 'teacher' },
    { icon: '🔤', text: "Give me today's vocabulary list", mode: 'vocabulary' },
    { icon: '✈️', text: 'Talk about travel experiences', mode: 'conversation' },
  ];
  return (
    <div className="welcome-screen">
      <div className="welcome-logo">
        <span className="welcome-icon">🌐</span>
        <h2>Hello! I'm <span className="gradient-text">FluentAI</span></h2>
        <p>Your personal English tutor, powered by AI. Let's practice together!</p>
      </div>
      <div className="suggestions-grid">
        {suggestions.map((s, i) => (
          <button key={i} className="suggestion-card" onClick={() => onQuickStart(s.text, s.mode)}>
            <span className="suggestion-icon">{s.icon}</span>
            <span>{s.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Componente principal ────────────────────────────────────────────────────
export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('conversation');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [playingIndex, setPlayingIndex] = useState(null);
  const chatEndRef = useRef(null);
  const recognition = useRef(null);

  // ── SpeechRecognition setup ──
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    recognition.current = new SpeechRecognition();
    recognition.current.continuous = false;
    recognition.current.interimResults = false;
    recognition.current.lang = 'en-US';

    recognition.current.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(prev => prev + (prev ? ' ' : '') + transcript);
      setIsRecording(false);
    };
    recognition.current.onerror = () => setIsRecording(false);
    recognition.current.onend = () => setIsRecording(false);
  }, []);

  // ── Auto-scroll ──
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // ── Audio helpers ──
  const getEnglishText = (text) => {
    if (text.includes('---')) return text.split('---')[0];
    if (text.includes('**Dica')) return text.split('**Dica')[0];
    return text;
  };

  const playAudio = useCallback((text, index) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const englishText = getEnglishText(text);
    const utterance = new SpeechSynthesisUtterance(englishText.trim());

    const voices = window.speechSynthesis.getVoices();
    const englishVoice =
      voices.find(v => v.lang.includes('en-US') && v.name.includes('Google')) ||
      voices.find(v => v.lang.includes('en-GB') && v.name.includes('Google')) ||
      voices.find(v => v.lang.includes('en-US') && v.name.includes('Microsoft')) ||
      voices.find(v => v.lang.startsWith('en'));

    if (englishVoice) utterance.voice = englishVoice;
    utterance.lang = 'en-US';
    utterance.rate = 0.92;

    if (index !== undefined) setPlayingIndex(index);
    utterance.onend = () => setPlayingIndex(null);
    utterance.onerror = () => setPlayingIndex(null);

    window.speechSynthesis.speak(utterance);
  }, []);

  // ── Toggle mic ──
  const toggleRecording = () => {
    if (isRecording) {
      recognition.current?.stop();
      setIsRecording(false);
    } else if (recognition.current) {
      recognition.current.start();
      setIsRecording(true);
    } else {
      alert('Seu navegador não suporta ditado por voz. Use o Google Chrome.');
    }
  };

  // ── Send message ──
  const sendMessage = async (overrideInput, overrideMode) => {
    const text = overrideInput ?? input;
    const currentMode = overrideMode ?? mode;
    if (!text.trim()) return;

    if (overrideMode) setMode(overrideMode);

    const newMessages = [...messages, { role: 'user', content: text }];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const res = await axios.post('http://localhost:3001/api/chat', {
        messages: newMessages,
        mode: currentMode,
      });

      const reply = res.data.reply;
      const updatedMessages = [...newMessages, { role: 'assistant', content: reply }];
      setMessages(updatedMessages);

      if (autoPlay) {
        // Pequeno delay para as voices carregarem
        setTimeout(() => playAudio(reply, updatedMessages.length - 1), 300);
      }
    } catch (err) {
      console.error(err);
      setMessages([...newMessages, { role: 'assistant', content: 'Desculpe, ocorreu um erro de conexão. Tente novamente.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    if (messages.length === 0) return;
    if (window.confirm('Limpar toda a conversa?')) {
      window.speechSynthesis?.cancel();
      setMessages([]);
    }
  };

  // ── Render message content ──
  const renderMessageContent = (content, role, currentMode) => {
    if (role === 'assistant' && currentMode === 'vocabulary') {
      try {
        const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/) || content.match(/```\n([\s\S]*?)\n```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : content;
        const data = JSON.parse(jsonStr);
        if (data.palavras && Array.isArray(data.palavras)) {
          return (
            <div className="vocab-container">
              <div className="vocab-title">📖 Vocabulário Diário</div>
              {data.palavras.map((item, idx) => (
                <div key={idx} className="vocab-word">
                  <div className="vocab-word-header">
                    <strong>{item.word}</strong>
                    <span className="vocab-translation">{item.translation}</span>
                  </div>
                  <em className="vocab-example">"{item.example}"</em>
                </div>
              ))}
            </div>
          );
        }
      } catch (e) { /* fallback abaixo */ }
    }

    return (
      <span dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }} />
    );
  };

  const modeLabels = { conversation: '💬 Conversação', teacher: '🎓 Professor', vocabulary: '📖 Vocabulário' };

  return (
    <div className="app-container">
      {/* ── Header ── */}
      <header className="header">
        <h1>FluentAI</h1>
        <div className="header-controls">
          <div className="mode-tabs">
            {Object.entries(modeLabels).map(([val, label]) => (
              <button
                key={val}
                className={`mode-tab ${mode === val ? 'active' : ''}`}
                onClick={() => setMode(val)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className={`auto-play-btn ${autoPlay ? 'active' : ''}`}
            onClick={() => setAutoPlay(p => !p)}
            title={autoPlay ? 'Auto-play ligado' : 'Auto-play desligado'}
          >
            {autoPlay ? '🔊' : '🔇'}
          </button>
          <button className="clear-btn" onClick={clearChat} title="Limpar conversa" disabled={messages.length === 0}>
            🗑️
          </button>
        </div>
      </header>

      {/* ── Chat ── */}
      <main className="chat-container">
        {messages.length === 0 ? (
          <WelcomeScreen onQuickStart={sendMessage} />
        ) : (
          messages.map((m, i) => (
            <div key={i} className={`message-wrapper ${m.role}`}>
              <span className="role-label">{m.role === 'user' ? 'Você' : 'FluentAI'}</span>
              <div className="message">
                {renderMessageContent(m.content, m.role, mode)}
                {m.role === 'assistant' && (
                  <button
                    className={`play-audio-btn ${playingIndex === i ? 'playing' : ''}`}
                    onClick={() => playAudio(m.content, i)}
                    title="Ouvir em inglês"
                  >
                    {playingIndex === i ? '⏹ Parar' : '🔊 Ouvir'}
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="message-wrapper assistant">
            <span className="role-label">FluentAI</span>
            <div className="message" style={{ padding: '0.75rem 1.25rem' }}>
              <div className="loading-indicator">
                <div className="dot"></div>
                <div className="dot"></div>
                <div className="dot"></div>
              </div>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      {/* ── Input ── */}
      <footer className="input-container">
        <button
          className={`mic-btn ${isRecording ? 'recording' : ''}`}
          onClick={toggleRecording}
          title={isRecording ? 'Parar gravação' : 'Falar em inglês'}
        >
          {isRecording ? '⏺' : '🎤'}
        </button>
        <input
          className="input-box"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isRecording ? '🎤 Ouvindo... fale em inglês' : 'Digite ou fale em inglês ou português...'}
          disabled={isLoading}
        />
        <button
          className="send-btn"
          onClick={() => sendMessage()}
          disabled={isLoading || !input.trim()}
        >
          Enviar ↑
        </button>
      </footer>
    </div>
  );
}
