# Guia: Criar um App de Inglês com IA (estilo BeConfident)

Guia passo a passo para construir, do zero, um app web local que funciona como um tutor de inglês com IA — conversação, correção automática, vocabulário diário e (opcional) áudio.

---

## 1. Visão geral do projeto

**Objetivo:** um chat onde você conversa em inglês com uma IA que:
- Conversa naturalmente sobre qualquer tema
- Corrige gramática, vocabulário e pronúncia ao final de cada troca
- Ensina palavras novas por dia (flashcards com repetição espaçada)
- Traduz trechos quando necessário
- (Opcional) aceita e responde em áudio

**Stack recomendada:**
| Camada | Tecnologia |
|---|---|
| Frontend | React (Vite) ou HTML/JS puro |
| Backend | Node.js + Express (ou Python + FastAPI) |
| IA | API do Google (Gemini) |
| Banco de dados | SQLite (simples) ou PostgreSQL |
| Áudio (opcional) | Web Speech API (grátis) ou Whisper/ElevenLabs |

---

## 2. Pré-requisitos

- Node.js instalado (v18+) — `node -v` para checar
- Uma conta no [Google AI Studio](https://aistudio.google.com/) para gerar uma API key
- Editor de código (VS Code, etc.)
- Conhecimento básico de JavaScript/React (você já tem)

---

## 3. Estrutura de pastas sugerida

```
english-tutor-app/
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── prompts/
│   │   ├── conversation.js
│   │   ├── teacher.js
│   │   └── vocabulary.js
│   ├── package.json
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── ChatWindow.jsx
│   │   │   ├── FeedbackCard.jsx
│   │   │   └── VocabDeck.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## 4. Passo 1 — Configurar a API key

1. Acesse [aistudio.google.com](https://aistudio.google.com/) e crie uma API key
2. No backend, crie um arquivo `.env`:

```
GEMINI_API_KEY=sua_chave_aqui
PORT=3001
```

3. **Nunca** exponha essa chave no frontend — todas as chamadas à IA devem passar pelo backend.

---

## 5. Passo 2 — Criar o backend

### 5.1 Inicializar o projeto

```bash
mkdir english-tutor-app && cd english-tutor-app
mkdir backend && cd backend
npm init -y
npm install express cors dotenv @google/generative-ai better-sqlite3
```

### 5.2 Servidor básico (`server.js`)

```javascript
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

app.post('/api/chat', async (req, res) => {
  const { messages, mode } = req.body; // mode: 'conversation' | 'teacher' | 'vocabulary'

  const systemPrompt = getSystemPrompt(mode);

  // Formata o histórico de mensagens para o Gemini
  const history = messages.slice(0, -1).map(m => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content }]
  }));
  const lastMessage = messages[messages.length - 1].content;

  try {
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.5-flash',
      systemInstruction: systemPrompt
    });

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage);

    res.json({ reply: result.response.text() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao chamar a IA' });
  }
});

function getSystemPrompt(mode) {
  if (mode === 'teacher') {
    return `Você é um professor de inglês. Tire dúvidas de gramática, explique regras
    de forma simples e dê exemplos. Responda em português quando explicar, e em inglês
    quando der exemplos.`;
  }
  if (mode === 'vocabulary') {
    return `Você gera listas diárias de vocabulário em inglês adequadas ao nível do
    aluno (A1-C2). Para cada palavra, dê: tradução, exemplo de frase e pronúncia
    aproximada. Responda SEMPRE em formato JSON.`;
  }
  // modo conversação (padrão)
  return `Você é um tutor de inglês para brasileiros. Converse naturalmente em inglês
  sobre o tema proposto pelo aluno, adaptando o vocabulário ao nível dele. Ao final de
  cada resposta do aluno, aponte (em português, de forma breve) erros de gramática,
  vocabulário e sugestões de melhoria, sem interromper o fluxo da conversa.`;
}

app.listen(process.env.PORT, () => console.log(`Servidor rodando na porta ${process.env.PORT}`));
```

---

## 6. Passo 3 — Banco de dados (histórico e vocabulário)

### 6.1 Configurar SQLite (`db.js`)

```javascript
const Database = require('better-sqlite3');
const db = new Database('tutor.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT,
    content TEXT,
    mode TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS vocabulary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT,
    translation TEXT,
    example TEXT,
    level TEXT,
    next_review DATETIME DEFAULT CURRENT_TIMESTAMP,
    interval_days INTEGER DEFAULT 1,
    ease_factor REAL DEFAULT 2.5
  );
`);

module.exports = db;
```

### 6.2 Repetição espaçada (algoritmo simples tipo SM-2)

Ideia: cada vez que o usuário revisa uma palavra e acerta, o intervalo até a próxima revisão aumenta (multiplicado pelo `ease_factor`); se errar, volta pra 1 dia.

```javascript
function scheduleReview(card, acertou) {
  if (acertou) {
    card.interval_days = Math.round(card.interval_days * card.ease_factor);
    card.ease_factor = Math.min(card.ease_factor + 0.1, 3.0);
  } else {
    card.interval_days = 1;
    card.ease_factor = Math.max(card.ease_factor - 0.2, 1.3);
  }
  card.next_review = new Date(Date.now() + card.interval_days * 86400000);
  return card;
}
```

---

## 7. Passo 4 — Criar o frontend

### 7.1 Inicializar

```bash
cd ..
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install axios
```

### 7.2 Componente de chat básico (`App.jsx`)

```jsx
import { useState } from 'react';
import axios from 'axios';

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('conversation');

  const sendMessage = async () => {
    const newMessages = [...messages, { role: 'user', content: input }];
    setMessages(newMessages);
    setInput('');

    const res = await axios.post('http://localhost:3001/api/chat', {
      messages: newMessages,
      mode,
    });

    setMessages([...newMessages, { role: 'assistant', content: res.data.reply }]);
  };

  return (
    <div>
      <select value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="conversation">Conversação</option>
        <option value="teacher">Professor</option>
        <option value="vocabulary">Vocabulário</option>
      </select>

      <div>
        {messages.map((m, i) => (
          <p key={i}><b>{m.role}:</b> {m.content}</p>
        ))}
      </div>

      <input value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={sendMessage}>Enviar</button>
    </div>
  );
}
```

> Esse é o esqueleto mínimo. Depois vale separar em componentes (`ChatWindow`, `FeedbackCard`, `VocabDeck`) e estilizar.

---

## 8. Passo 5 — Rodar o projeto localmente

Em dois terminais separados:

```bash
# Terminal 1 - backend
cd backend
node server.js

# Terminal 2 - frontend
cd frontend
npm run dev
```

Acesse `http://localhost:5173` (ou a porta que o Vite indicar).

---

## 9. Passo 6 — Adicionar áudio (opcional)

- **Fala → texto (STT):** use a [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) do navegador (grátis, funciona no Chrome) ou a API do Whisper para mais precisão.
- **Texto → fala (TTS):** `window.speechSynthesis` no navegador (grátis) ou ElevenLabs para vozes mais naturais.

Exemplo simples de TTS no navegador:

```javascript
function falar(texto) {
  const utter = new SpeechSynthesisUtterance(texto);
  utter.lang = 'en-US';
  window.speechSynthesis.speak(utter);
}
```

---

## 10. Passo 7 — Estruturar o feedback e o vocabulário diário

- Peça à IA para responder em **JSON estruturado** quando o modo for `vocabulary`, algo como:

```json
{
  "palavras": [
    { "word": "achieve", "translation": "alcançar", "example": "I want to achieve my goals." }
  ]
}
```

- No backend, faça o `parse` desse JSON e salve direto na tabela `vocabulary`.
- No frontend, crie um componente `VocabDeck` que mostra as palavras do dia como flashcards (frente: palavra em inglês, verso: tradução + exemplo).

---

## 11. Passo 8 — Migrar para o WhatsApp (fase futura, opcional)

Quando o app web estiver funcionando bem, dá pra levar pro WhatsApp usando:
- **Twilio WhatsApp API** (mais simples de configurar) ou
- **Meta WhatsApp Cloud API** (oficial, gratuita até certo volume)

Nesse caso, o backend passa a receber mensagens via **webhook** em vez de requisições do frontend, mas a lógica de chamar a IA e salvar no banco continua igual.

---

## 12. Checklist final

- [ ] API key do Google configurada no `.env`
- [ ] Backend rodando e respondendo em `/api/chat`
- [ ] Banco de dados criado (mensagens + vocabulário)
- [ ] Frontend conectado ao backend
- [ ] Modo conversação funcionando com feedback
- [ ] Modo professor funcionando
- [ ] Vocabulário diário com repetição espaçada
- [ ] (Opcional) Áudio funcionando
- [ ] (Opcional) Migração para WhatsApp

---

## 13. Próximos passos sugeridos

1. Rodar o protótipo mínimo (passos 1-5) só com o modo conversação
2. Testar prompts e ajustar o tom da IA
3. Adicionar o modo vocabulário com persistência
4. Refinar o design da interface (estilo chat)
5. Só depois considerar áudio e WhatsApp
