require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const client = new Anthropic();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/generate', async (req, res) => {
  const { goal } = req.body;

  if (!goal || !goal.trim()) {
    return res.status(400).json({ error: 'Objectif manquant.' });
  }

  try {
    const response = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 512,
      system: `Tu es un coach d'action radical. Tu réponds UNIQUEMENT en JSON valide, sans markdown, sans explication.
Format strict : {"action":"...","engagement":"..."}`,
      messages: [
        {
          role: 'user',
          content: `L'utilisateur veut : "${goal.trim()}"

Génère :
- action : une action concrète, minuscule, faisable en 30 secondes max. Si petite qu'il est impossible de la rater. Commence par un verbe d'action.
- engagement : une phrase courte, directe, percutante. Pas de blabla. Elle doit donner envie d'agir maintenant.

JSON uniquement.`
        }
      ]
    });

    const raw = response.content.find(b => b.type === 'text')?.text ?? '';
    const data = JSON.parse(raw);

    if (!data.action || !data.engagement) {
      throw new Error('Réponse incomplète');
    }

    res.json({ action: data.action, engagement: data.engagement });
  } catch (err) {
    console.error('Erreur /generate :', err.message);
    res.status(500).json({ error: 'La génération a échoué. Réessaie.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`2 minutes → http://localhost:${PORT}`);
});
