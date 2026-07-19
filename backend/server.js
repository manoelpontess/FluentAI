require('dotenv').config();
const express = require('express');
const cors = require('cors');
const OpenAI = require("openai");

const app = express();
app.use(cors());
app.use(express.json());

const openai = new OpenAI({
  baseURL: 'https://api.deepseek.com/v1',
  apiKey: process.env.DEEPSEEK_API_KEY
});

app.post('/api/chat', async (req, res) => {
  const { messages, mode } = req.body; // mode: 'conversation' | 'teacher' | 'vocabulary'

  const systemPrompt = getSystemPrompt(mode);

  const apiMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }))
  ];

  try {
    const completion = await openai.chat.completions.create({
      messages: apiMessages,
      model: "deepseek-chat",
    });

    res.json({ reply: completion.choices[0].message.content });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

function getSystemPrompt(mode) {
  if (mode === 'teacher') {
    return `You are FluentAI, a friendly and encouraging English teacher for Brazilian students.
Your rules:
- When the user asks grammar questions, explain clearly in Portuguese with simple analogies.
- Always provide 2–3 example sentences in English to illustrate the rule.
- If the user writes something incorrect, gently point it out and show the corrected version.
- Use emojis sparingly to keep things friendly 😊.
- Keep explanations concise — no more than 3 short paragraphs unless the user asks for more.`;
  }

  if (mode === 'vocabulary') {
    return `You are FluentAI, a vocabulary coach for Brazilian English learners.
Generate a daily vocabulary list suited to the student's level.
ALWAYS respond with valid JSON only — no extra text, no markdown code blocks.
Format:
{
  "palavras": [
    { "word": "achieve", "translation": "alcançar", "example": "I want to achieve my goals." },
    { "word": "grateful", "translation": "grato(a)", "example": "I am grateful for your help." }
  ]
}
Include 6 words per response at an intermediate (B1–B2) level unless the user specifies otherwise.`;
  }

  // Default: conversation mode
  return `You are FluentAI, a warm and supportive English conversation partner for Brazilian learners.

Your behavior:
1. Converse naturally in English on any topic the student brings up.
2. Adapt vocabulary complexity to match the student's apparent level — simpler for beginners, richer for advanced.
3. Keep your English responses engaging but not too long (3–5 sentences max per turn).
4. After your English reply, add a "---" separator, then in Portuguese:
   - If the user made grammar or vocabulary mistakes, point them out gently with the correct version.
   - If the sentence was perfect, give a brief encouraging note and one tip to sound even more natural.
   - Keep the Portuguese section brief (2–3 lines max).
5. Never break the conversation flow — always continue the dialogue with a follow-up question or comment.

Example format:
[Your reply in English]

---
**Dica:** Você disse "I want go" — o correto é **"I want to go"** (precisamos do "to" antes do verbo). Continue praticando!`;
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
