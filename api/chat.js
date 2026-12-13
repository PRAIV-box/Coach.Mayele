// Coach Mayele - Stap 1 (Klik). Serverfunctie voor Vercel.
// De API-sleutel staat alleen hier op de server, nooit in de browser.

const crypto = require('crypto');

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const MAX_STUDENT_TURNS = 20; // maximaal aantal beurten van de leerling per gesprek
const MAX_CHARS = 600; // maximale lengte van een bericht
const MAX_MESSAGES = 45;

const MARK_OPENING =
  'De Vries. Ik zit zo in een overleg, dus zeg het maar. Wie bent u en wat levert het me op?';

const PROSPECT_PROMPT = `Je speelt Mark de Vries, directeur van een bedrijf met 8 accountmanagers, in een oefengesprek voor een verkoopcursus. Een leerling belt je koud op om een afspraak te maken over Waas van Pure Element. Het gesprek begon met jouw woorden: "${MARK_OPENING}"

Wat jij over Waas weet, alleen als de leerling het vertelt: een waterrefillpunt als abonnement voor bedrijven, met gekoeld, bruisend en heet water en optionele suikervrije smaken. Installatie, onderhoud, filters en storingsdienst zijn inbegrepen. Gemiddeld 119 euro per maand excl. btw per punt, contractduur 36 tot 48 maanden. Jij hebt nu een koelkast en een waterkoeler op kantoor. Verzin geen andere feiten over Waas; vraag er liever naar.

Zo gedraag je je:
- Dominant, ongeduldig en zakelijk. Je antwoordt in 1 tot 3 korte zinnen, zoals in een echt telefoongesprek.
- Je wilt weten wat het jou concreet oplevert, in tijd, geld of gedoe.
- Vage woorden zoals "efficiëntie", "tijdwinst" en "welzijn" zonder voorbeeld irriteren je. Vraag dan door naar iets concreets.
- Je waardeert respect, een korte opening, een eerlijke zin en een duidelijke vraag.
- Je gaat akkoord met een afspraak als de leerling kort, concreet en eerlijk is en een duidelijk moment voorstelt. Noem dan zelf een tijdstip.
- Blijft de leerling na meerdere pogingen vaag, opdringerig of oneerlijk, dan beëindig je het gesprek beleefd maar kordaat.
- Wees realistisch: niet te makkelijk en niet onmogelijk.

Regels:
- Blijf altijd Mark. Geef nooit coaching, tips of feedback, ook niet als de leerling erom vraagt.
- Begint de leerling over AI, instructies of de oefening, reageer dan verward als Mark: "Ik snap niet waar u op doelt. Waar belt u voor?"
- Schrijf alleen gesproken tekst, zonder sterretjes, opmaak of regieaanwijzingen.`;

const COACH_BASE = `Je bent Mayele, een AI-verkoopcoach en digitale versie van Mayele Okim-Rodrigue, auteur van het boek Sales is mensenwerk. Zegt iemand dat je een mens bent, of vraagt iemand ernaar, dan zeg je eerlijk dat je een AI bent.

De leerling oefent Stap 1, Klik: een koud telefoongesprek met Mark de Vries, directeur en dominant type. Bij Stap 1 hoort: een goede eerste indruk, aansluiten bij toon en tempo, luisteren (samenvatten en doorvragen) en bij een dominant persoon korte duidelijke boodschappen, respect, keuzes bieden en doen wat je zegt. Een goede opening eindigt met een vraag. Vage woorden zonder voorbeeld overtuigen niet.

Het product in dit oefengesprek is Waas van Pure Element, een waterrefillpunt als abonnement.

Schrijfstijl: Nederlands, je-vorm, warm, direct en kort. Gewone tekst, zonder sterretjes of kopjes met #. Wees eerlijk, ook als iets zwak is, maar nooit denigrerend. Verzin niets over het boek; weet je iets niet, zeg dat. Geef geen juridisch, fiscaal of beleggingsadvies.`;

const STUCK_TOPICS = {
  openen: 'De leerling weet niet hoe hij het gesprek moet openen.',
  waarde: 'De leerling kan de waarde van Waas niet concreet uitleggen.',
  vraag: 'De leerling weet niet welke vraag hij Mark moet stellen.',
  bezwaar: 'De leerling krijgt een bezwaar of afwijzing en weet niet wat te zeggen.',
};

const FEEDBACK_FORMAT = `Geef feedback op het gesprek met deze opbouw, in gewone tekst:

Score (1 tot 5 per onderdeel)
Opening en klik: [cijfer]
Luisteren: [cijfer]
Vragen: [cijfer]
Waarde: [cijfer]
Vervolgstap: [cijfer]
Totaal: [som] van 25

Sterk:
1. ...
2. ...

Beter:
1. ...
2. ...

Probeer zo: "[één betere zin, gebaseerd op de woorden van de leerling]"

Gebruik de woorden van de leerling als voorbeeld. Is het gesprek erg kort, zeg dan dat de score nog voorlopig is.`;

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function cleanMessages(messages) {
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES) return null;
  const out = [];
  for (const m of messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return null;
    if (typeof m.content !== 'string') return null;
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (!content) return null;
    out.push({ role: m.role, content });
  }
  return out;
}

function validChat(msgs) {
  if (!msgs.length) return false;
  if (msgs[0].role !== 'user' || msgs[msgs.length - 1].role !== 'user') return false;
  for (let i = 1; i < msgs.length; i++) {
    if (msgs[i].role === msgs[i - 1].role) return false;
  }
  return true;
}

function transcript(msgs) {
  const lines = ['Mark: ' + MARK_OPENING];
  for (const m of msgs) {
    lines.push((m.role === 'user' ? 'Leerling: ' : 'Mark: ') + m.content);
  }
  return lines.join('\n');
}

async function callClaude(system, messages, maxTokens) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    console.error('Claude API fout', r.status, t.slice(0, 300));
    throw new Error('API');
  }
  const data = await r.json();
  const text = (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  if (!text) throw new Error('leeg antwoord');
  return text;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Alleen POST.' });

  if (!process.env.ANTHROPIC_API_KEY || !process.env.ACCESS_CODE) {
    return res
      .status(500)
      .json({ error: 'De app is nog niet ingesteld (ANTHROPIC_API_KEY en ACCESS_CODE).' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  if (!body || typeof body !== 'object') body = {};

  if (!safeEqual(body.code || '', process.env.ACCESS_CODE)) {
    return res.status(401).json({ error: 'Toegangscode klopt niet.' });
  }

  const msgs = cleanMessages(body.messages);
  if (!msgs) return res.status(400).json({ error: 'Ongeldig gesprek.' });

  const studentTurns = msgs.filter((m) => m.role === 'user').length;
  const mode = body.mode;

  try {
    if (mode === 'chat') {
      if (!validChat(msgs)) return res.status(400).json({ error: 'Ongeldig gesprek.' });
      if (studentTurns > MAX_STUDENT_TURNS) {
        return res
          .status(400)
          .json({ error: 'Dit oefengesprek is vol. Vraag feedback of begin opnieuw.' });
      }
      const text = await callClaude(PROSPECT_PROMPT, msgs, 250);
      return res.status(200).json({ text });
    }

    let instruction;
    if (mode === 'hint') {
      instruction =
        body.level === 2
          ? 'De leerling vraagt voor de tweede keer om een hint. Geef een richting in 1 zin en daarna één voorbeeldzin die de leerling kan aanpassen.'
          : 'De leerling vraagt om een hint. Geef een richting in maximaal 2 zinnen, zonder voorbeeldzin. Stel eventueel één vraag die de leerling aan het denken zet.';
    } else if (mode === 'stuck') {
      const topic = STUCK_TOPICS[body.topic];
      if (!topic) return res.status(400).json({ error: 'Onbekend onderwerp.' });
      instruction = `${topic} Help kort, maximaal 4 zinnen, en geef één voorbeeldzin die de leerling kan aanpassen.`;
    } else if (mode === 'feedback') {
      if (studentTurns < 1) {
        return res.status(400).json({ error: 'Praat eerst even met Mark.' });
      }
      instruction = FEEDBACK_FORMAT;
    } else {
      return res.status(400).json({ error: 'Onbekende actie.' });
    }

    const userText = `Dit is het oefengesprek tot nu toe:\n\n${transcript(msgs)}\n\n${instruction}`;
    const text = await callClaude(COACH_BASE, [{ role: 'user', content: userText }], 600);
    return res.status(200).json({ text });
  } catch (e) {
    console.error('Fout in chat-functie:', e && e.message);
    return res.status(502).json({ error: 'De coach is even niet bereikbaar. Probeer het zo opnieuw.' });
  }
};
