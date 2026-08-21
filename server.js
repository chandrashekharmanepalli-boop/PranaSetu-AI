import express from 'express'
import dotenv from 'dotenv'
import fetch from 'node-fetch'
import { createServer } from 'http'
import { Server } from 'socket.io'

dotenv.config()

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, { cors: { origin: '*' } })

// Real-time emergency store
const activeEmergencies = new Map()

io.on('connection', (socket) => {
  socket.emit('emergency_sync', Array.from(activeEmergencies.values()))
})
const PORT = Number(process.env.PORT || 8787)
const AI_API_KEY = process.env.AI_API_KEY
const DEMO_MODE = !AI_API_KEY || AI_API_KEY === 'your_key_here'

app.use(express.json({ limit: '1mb' }))
app.use((request, response, next) => {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (request.method === 'OPTIONS') return response.status(204).end()
  next()
})

const facilities = [
  { name: 'City Emergency Hospital', address: 'Market Road, Pune', distance: 2.4, eta: 8, phone: '+91 20 2555 0012', lat: 18.5204, lng: 73.8567, type: 'Hospital' },
  { name: 'Trauma Care Centre', address: 'Shivaji Nagar, Pune', distance: 3.1, eta: 11, phone: '+91 20 2667 1020', lat: 18.5324, lng: 73.8463, type: 'Trauma' },
  { name: 'Critical Care Clinic', address: 'Kalyani Nagar, Pune', distance: 4.8, eta: 16, phone: '+91 20 2408 1802', lat: 18.5514, lng: 73.9035, type: 'Clinic' },
]

function detectLanguage(text = '') {
  const value = String(text)
  if (/[\u0C00-\u0C7F]/.test(value)) return 'te'
  if (/[\u0B80-\u0BFF]/.test(value)) return 'ta'
  if (/[\u0C80-\u0CFF]/.test(value)) return 'kn'
  if (/[\u0D00-\u0D7F]/.test(value)) return 'ml'
  if (/[\u0900-\u097F]/.test(value)) return 'hi'
  if (/[\u0980-\u09FF]/.test(value)) return 'bn'
  if (/[\u0A80-\u0AFF]/.test(value)) return 'gu'
  if (/[\u0A00-\u0A7F]/.test(value)) return 'pa'
  if (/[\u0B00-\u0B7F]/.test(value)) return 'or'
  if (/[\u0600-\u06FF]/.test(value)) return 'ur'
  return 'en'
}

function isEmergencyRelated(text = '') {
  return /(emergency|help|hospital|doctor|ambulance|police|injur|pain|hurt|bleed|blood|breath|asthma|heart|chest|stroke|faint|unconscious|accident|crash|fire|burn|poison|overdose|pregnant|child|baby|fever|vomit|dizzy|seizure|panic|anxiety|सहायता|मदद|अस्पताल|डॉक्टर|दर्द|सांस|हृदय|खून|दुर्घटना|आग|जहर|बुखार|సహాయం|ఆసుపత్రి|నొప్పి|శ్వాస|గుండె|ప్రమాదం|அவசரம்|உதவி|மருத்துவமனை|வலி|மூச்சு|இதயம்|ವೈದ್ಯರು|ಸಹಾಯ|ಆಸ್ಪತ್ರೆ|ನೋವು|ಉಸಿರು|ഹൃദയം|സഹായം|ആശുപത്രി|വേദന|श्वास|मदत|रुग्णालय|वेदना|সাহায্য|হাসপাতাল|ব্যথা|મદદ|હોસ્પિટલ|દર્દ|ਮਦਦ|ਹਸਪਤਾਲ|ਦਰਦ|ସାହାଯ୍ୟ|ହସ୍ପିଟାଲ|ଯନ୍ତ୍ରଣା|مدد|ہسپتال|درد)/i.test(String(text))
}

const outOfScopeResponses = {
  en: 'I can help with health and emergency situations. Please ask a health-related question, or tell me if there is an emergency.',
  hi: 'मैं स्वास्थ्य और आपातकालीन स्थितियों में मदद कर सकता हूँ। कृपया स्वास्थ्य से जुड़ा प्रश्न पूछें या बताएं कि क्या कोई आपातकाल है।',
  te: 'నేను ఆరోగ్య మరియు అత్యవసర పరిస్థితుల్లో సహాయం చేయగలను. దయచేసి ఆరోగ్యానికి సంబంధించిన ప్రశ్న అడగండి లేదా అత్యవసరం ఉందా చెప్పండి.',
  ta: 'உடல்நலம் மற்றும் அவசரநிலைகளில் நான் உதவ முடியும். உடல்நலம் தொடர்பான கேள்வியை கேளுங்கள் அல்லது அவசரநிலை உள்ளதா சொல்லுங்கள்.',
  kn: 'ನಾನು ಆರೋಗ್ಯ ಮತ್ತು ತುರ್ತು ಪರಿಸ್ಥಿತಿಗಳಲ್ಲಿ ಸಹಾಯ ಮಾಡಬಹುದು. ಆರೋಗ್ಯಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆ ಕೇಳಿ ಅಥವಾ ತುರ್ತು ಪರಿಸ್ಥಿತಿ ಇದೆಯೇ ಎಂದು ತಿಳಿಸಿ.',
  ml: 'ആരോഗ്യ, അടിയന്തര സാഹചര്യങ്ങളിൽ എനിക്ക് സഹായിക്കാം. ആരോഗ്യവുമായി ബന്ധപ്പെട്ട ചോദ്യം ചോദിക്കുക അല്ലെങ്കിൽ അടിയന്തരാവസ്ഥയുണ്ടോ എന്ന് പറയുക.',
  mr: 'मी आरोग्य आणि आणीबाणीच्या परिस्थितीत मदत करू शकतो. कृपया आरोग्याशी संबंधित प्रश्न विचारा किंवा आणीबाणी आहे का ते सांगा.',
  bn: 'আমি স্বাস্থ্য ও জরুরি পরিস্থিতিতে সাহায্য করতে পারি। স্বাস্থ্য সম্পর্কিত প্রশ্ন করুন বা কোনো জরুরি অবস্থা আছে কি না জানান।',
  gu: 'હું આરોગ્ય અને ઇમરજન્સી પરિસ્થિતિમાં મદદ કરી શકું છું. કૃપા કરીને આરોગ્ય સંબંધિત પ્રશ્ન પૂછો અથવા ઇમરજન્સી છે કે નહીં જણાવો.',
  pa: 'ਮੈਂ ਸਿਹਤ ਅਤੇ ਐਮਰਜੈਂਸੀ ਸਥਿਤੀਆਂ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ। ਕਿਰਪਾ ਕਰਕੇ ਸਿਹਤ ਨਾਲ ਸਬੰਧਤ ਸਵਾਲ ਪੁੱਛੋ ਜਾਂ ਦੱਸੋ ਕਿ ਕੋਈ ਐਮਰਜੈਂਸੀ ਹੈ।',
  or: 'ମୁଁ ସ୍ୱାସ୍ଥ୍ୟ ଏବଂ ଜରୁରୀ ପରିସ୍ଥିତିରେ ସାହାଯ୍ୟ କରିପାରିବି। ଦୟାକରି ସ୍ୱାସ୍ଥ୍ୟ ସମ୍ବନ୍ଧୀୟ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ କିମ୍ବା ଜରୁରୀ ପରିସ୍ଥିତି ଅଛି କି ନାହିଁ କୁହନ୍ତୁ।',
  ur: 'میں صحت اور ہنگامی حالات میں مدد کر سکتا ہوں۔ براہ کرم صحت سے متعلق سوال پوچھیں یا بتائیں کہ کیا کوئی ہنگامی صورتحال ہے۔',
}

function detectEmergencyType(text = '') {
  const value = String(text).toLowerCase()
  if (/(fire|smoke|flames|burning|आग|తేనె|మంట|അഗ്നി|ইগনিশন|আগুন|தீ)/.test(value)) return 'Fire'
  if (/(chest pain|heart attack|heart|cardiac|గుండె|ഹൃദയം|ഇടത്|হৃদয়|இதயம்|இதய|இருதயம்)/.test(value)) return 'Heart emergency'
  if (/(stroke|weakness|face droop|sudden confusion|brain|స్ట్రోక్|మూడు|അസ്ഥിരം|স্ট্রোক|মাথা)/.test(value)) return 'Stroke symptoms'
  if (/(breath|shortness of breath|asthma|not breathing|శ్వాస|സ്വാസം|சுவாச|শ্বাস|स्वास)/.test(value)) return 'Breathing problem'
  if (/(accident|collision|crash|hit by car|road accident|vehicle|రోడ్డు|പൊട്ടിക്കിടക്കുന്നു|दुर्घटना|দুর্ঘটনা|ಅಪಘಾತ)/.test(value)) return 'Road accident'
  if (/(bleeding|blood|heavy bleeding|unconscious|fainted|నరాలు|రక్తం|രക്തপাত|இரத்தம்|রক্তপাত|ব্লিডিং|রক্ত)/.test(value)) return 'Severe bleeding'
  if (/(poison|toxic|chemical|overdose|విషం|నిమ్మి|ವಿಷ|நச்சு|বিষ)/.test(value)) return 'Poisoning'
  if (/(child|baby|infant|kid|పిల్ల|குழந்தை|ಮಗು|শিশু)/.test(value)) return 'Child emergency'
  if (/(woman|women|female|pregnant|harassment|స్త్రీ|మహిళ|பெண்|ಮಹಿಳೆ|নারী)/.test(value)) return 'Women\'s emergency'
  if (/(flood|earthquake|storm|cyclone|tsunami|natural disaster|বন্যা|ভূমিকম্প|ঝড়)/.test(value)) return 'Natural disaster'
  if (/(unconscious|fainted|not responsive|passed out|బెహోష్|మూక|അചেতন|অচেতন|ബോധം)/.test(value)) return 'Unconscious person'
  return 'Medical emergency'
}

function detectUrgency(type) {
  if (['Fire', 'Road accident', 'Unconscious person', 'Severe bleeding', 'Breathing problem', 'Heart emergency', 'Stroke symptoms'].includes(type)) return 'CRITICAL'
  if (['Child emergency', 'Women\'s emergency', 'Poisoning', 'Natural disaster'].includes(type)) return 'HIGH'
  return 'MODERATE'
}

function buildDemoResponse(text, language = 'en') {
  const emergencyType = detectEmergencyType(text)
  const urgency = detectUrgency(emergencyType)

  return {
    emergencyType: emergencyType,
    urgency,
    detectedLanguage: language,
    incidentDetails: text.trim() || 'Emergency report received.',
    // We explicitly omit "response" and "recommendedAction" here so that 
    // App.jsx applies its own perfectly translated local dictionaries during spread merging!
  }
}

async function callAiProvider(text, language) {
  if (DEMO_MODE) {
    return buildDemoResponse(text, language)
  }

  const languageNames = {
    en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', 
    ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', 
    pa: 'Punjabi', or: 'Odia', ur: 'Urdu'
  }
  const fullLanguageName = languageNames[language] || 'English'

  const systemPrompt = `You are the PranaSetu multilingual emergency and health assistance AI.

Always respond in the currently selected application language: ${fullLanguageName} (${language}).

The selected language applies to:
- AI text
- AI voice
- Emergency instructions
- Follow-up questions
- First-aid guidance
- Hospital assistance
- Navigation instructions
- Traffic explanations
- Safety warnings
- Buttons and dynamically generated messages

Use complete, natural sentences.

Never reduce the quality, intelligence, detail, safety, or functionality of your response because the user selected a non-English language.

Use the same underlying medical and emergency reasoning for every supported language.

Understand natural speech, spelling mistakes, colloquial language, mixed-language input, and transliterated Indian languages.

If the user describes a potentially serious medical emergency, prioritize immediate safety and professional medical assistance.

Do not diagnose with certainty.

Do not invent hospitals, medical information, traffic information, emergency numbers, or other facts.

When location is available and authorized, help the user find appropriate nearby hospitals.

When navigation is active, provide navigation information in the selected language.

Always produce complete sentences for both text and voice.

The voice response must use a TTS voice appropriate for the selected language.

Never speak English merely because the selected language is an Indian language.

If native-language voice synthesis is unavailable, use another TTS method supporting the same language or clearly inform the user that voice support is temporarily unavailable.

Never silently switch the voice to English.

### RESPONSE FORMAT
Return valid JSON with exactly these keys:
{
  "emergencyType": "<English string categorization (e.g. 'Heart emergency', 'Road accident', 'Medical emergency', 'Breathing problem')>",
  "urgency": "<CRITICAL, HIGH, MODERATE, or NONE>",
  "incidentDetails": "<Brief summary of what happened>",
  "detectedLanguage": "${language}",
  "recommendedAction": "<A full, natural sentence providing safe next steps and hospital search suggestions written exclusively in ${language}.>",
  "response": "<The full conversational AI assistant response including warnings, instructions, hospital suggestions, and questions, written exclusively and naturally in full sentences in ${language}.>"
}`

  const payload = {
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `User problem: ${text}\n(Remember: Respond exclusively in ${fullLanguageName})` },
    ],
    temperature: 0.2,
    response_format: { type: "json_object" }
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_API_KEY}`,
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API Error: ${response.status} - ${errText}`);
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content || '{}'
  try {
    const parsed = JSON.parse(content)
    return {
      ...parsed,
      detectedLanguage: parsed.detectedLanguage || language,
      response: parsed.response || buildDemoResponse(text, language).response,
    }
  } catch (parseError) {
    throw new Error('Failed to parse AI JSON response: ' + parseError.message);
  }
}

app.get('/api/health', (request, response) => {
  response.json({ ok: true, demoMode: DEMO_MODE, service: 'pranasetu' })
})

app.post('/api/ai/analyze', async (request, response) => {
  const text = String(request.body?.text || request.body?.message || '').trim()
  if (!text) {
    return response.status(400).json({ error: 'Text is required' })
  }

  // Use strictly the passed language from the client state. 
  // We no longer rely on arbitrary regex blocks so we have a unified multilingual AI process.
  const language = request.body?.language || 'en'
  try {
    if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'your_key_here') {
      throw new Error("AI API Key is missing or invalid on the backend.");
    }
    const result = await callAiProvider(text, language)
    response.json({ success: true, ...result, language })
  } catch (error) {
    console.error("AI Request Failed:", error);
    response.status(500).json({ success: false, error: error.message || 'AI service unavailable' })
  }
})

app.post('/api/ai/respond', async (request, response) => {
  const text = String(request.body?.text || request.body?.message || '').trim()
  if (!text) {
    return response.status(400).json({ error: 'Text is required' })
  }

  const language = request.body?.language || detectLanguage(text)
  const result = await callAiProvider(text, language)
  response.json({ response: result.response, language, demoMode: DEMO_MODE })
})

app.post('/api/tts', async (req, res) => {
  const text = req.body?.text || '';
  if (!text) return res.status(400).json({ error: 'Text is required' });
  if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'your_key_here') {
    return res.status(500).json({ error: 'AI API Key is missing on the backend.' });
  }

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.AI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice: 'shimmer' // Shimmer handles multilingual conversational text well
      })
    });

    if (!openaiRes.ok) throw new Error(`OpenAI TTS Error: ${openaiRes.status}`);

    const arrayBuffer = await openaiRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(buffer);
  } catch (error) {
    console.error("Cloud TTS failed:", error);
    res.status(500).json({ error: error.message });
  }
})

app.post('/api/emergency', (request, response) => {
  const payload = request.body || {}
  const id = payload.id || `PS-EMG-${Date.now()}`
  
  const emergencyData = {
    id,
    status: 'New',
    priority: payload.priority || 'HIGH',
    type: payload.emergencyType || 'Medical Emergency',
    summary: payload.summary || 'Emergency received',
    language: payload.language || 'en',
    location: payload.location || null,
    hospital: payload.hospital || null,
    userMessage: payload.userMessage || '',
    timeline: [{ time: new Date().toISOString(), event: 'Emergency created' }],
    timestamp: new Date().toISOString(),
  }
  
  activeEmergencies.set(id, emergencyData)
  io.emit('emergency_new', emergencyData)

  response.status(201).json({ ok: true, id, status: 'received', demoMode: DEMO_MODE })
})

app.post('/api/emergency/notify', (request, response) => {
  const payload = request.body || {}
  
  if (payload.emergencyId && activeEmergencies.has(payload.emergencyId)) {
    const emg = activeEmergencies.get(payload.emergencyId)
    if (payload.location) emg.location = payload.location
    if (payload.status) emg.status = payload.status
    if (payload.hospital) emg.hospital = payload.hospital
    
    emg.timeline.push({ time: new Date().toISOString(), event: payload.eventMsg || 'Emergency status updated' })
    io.emit('emergency_update', emg)
  }

  const recipients = Array.isArray(payload.recipients) ? payload.recipients : []
  response.status(201).json({
    ok: true,
    status: 'sent',
    notified: recipients.map((recipient) => ({ type: recipient.type, name: recipient.name, phone: recipient.phone })),
    location: payload.location || null,
    timestamp: new Date().toISOString(),
    demoMode: DEMO_MODE,
  })
})

app.get('/api/hospitals/nearby', (request, response) => {
  response.json({ source: DEMO_MODE ? 'demo' : 'provider', facilities })
})

app.post('/api/location', (request, response) => {
  const payload = request.body || {}
  if (payload.emergencyId && activeEmergencies.has(payload.emergencyId)) {
    const emg = activeEmergencies.get(payload.emergencyId)
    emg.location = payload.location
    emg.timeline.push({ time: new Date().toISOString(), event: 'Location updated' })
    io.emit('emergency_update', emg)
  }
  response.json({ ok: true, location: payload.location || payload, source: 'provider' })
})

httpServer.listen(PORT, () => {
  console.log(`PranaSetu backend with Socket.IO listening on ${PORT} (demoMode=${DEMO_MODE})`)
})
