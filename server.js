require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const client = new Anthropic();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/generate', async (req, res) => {
  const { goal, isContinuation, count } = req.body;

  if (!goal || !goal.trim()) {
    return res.status(400).json({ error: 'Objectif manquant.' });
  }

  const previousActions = req.body.previousActions || [];

  const userPrompt = isContinuation
    ? `Objectif de l'utilisateur : "${goal.trim()}"
Session n°${count || 2} — il a déjà complété ${previousActions.length} étape(s) sur cet objectif.

${previousActions.length > 0 ? `ÉTAPES DÉJÀ FAITES (dans l'ordre chronologique) :
${previousActions.map((a, i) => `${i + 1}. ${a}`).join('\n')}

La dernière chose qu'il a faite : "${previousActions[previousActions.length - 1]}"

RÈGLE ABSOLUE : tu ne peux proposer RIEN qui soit une variante, une répétition, ou une reformulation de l'une de ces étapes. Même concept = interdit. Si une idée te vient qui ressemble à une étape précédente, rejette-la et trouve autre chose.` : ''}

Raisonne ainsi : que fait-on LOGIQUEMENT après "${previousActions[previousActions.length - 1] || 'avoir commencé'}" sur l'objectif "${goal.trim()}" ?
Génère l'étape suivante dans la progression réelle — plus avancée, plus concrète, ou plus profonde.
Faisable en 30 secondes à 2 minutes. Commence par un verbe d'action.

JSON uniquement.`
    : `L'utilisateur veut : "${goal.trim()}"

Génère :
- action : une action concrète, minuscule, faisable en 30 secondes max. Si petite qu'il est impossible de la rater. Commence par un verbe d'action.
- engagement : une phrase courte, directe, percutante. Pas de blabla. Elle doit donner envie d'agir maintenant.

JSON uniquement.`;

  try {
    const response = await client.messages.create({
      model: 'claude-opus-4-6',
      max_tokens: 512,
      system: `Tu es un coach d'action radical. Tu réponds UNIQUEMENT en JSON valide, sans markdown, sans explication.
Format strict : {"action":"...","engagement":"...","confirm":"..."}
- action : micro-action concrète, commence par un verbe
- engagement : phrase courte et percutante pour agir maintenant
- confirm : reformulation de l'action en question humoristique et légèrement ironique — façon "Donc t'as vraiment [action] en moins de 2 minutes ?" avec un ton complice, pas condescendant`,
      messages: [
        {
          role: 'user',
          content: userPrompt,
        }
      ]
    });

    const raw = response.content.find(b => b.type === 'text')?.text ?? '';
    const data = JSON.parse(raw);

    if (!data.action || !data.engagement) {
      throw new Error('Réponse incomplète');
    }

    res.json({ action: data.action, engagement: data.engagement, confirm: data.confirm || '' });
  } catch (err) {
    console.error('Erreur /generate :', err.message);
    res.status(500).json({ error: 'La génération a échoué. Réessaie.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`2 minutes → http://localhost:${PORT}`);
});
