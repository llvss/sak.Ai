// server/tts.js: turns text into speech with ElevenLabs. Runs only on the server
// (the Vercel function in api/tts.js, and the Vite dev server), so the API key never
// reaches the browser.
const MAX_CHARS = 400;   // SakAi's sentences are short; this also limits what a stranger could spend

export async function synthesize({ text, lang }, env = process.env) {
  const key = env.ELEVENLABS_API_KEY;
  if (!key) return { status: 503, error: 'ElevenLabs is not set up (no ELEVENLABS_API_KEY).' };
  text = String(text || '').trim();
  if (!text) return { status: 400, error: 'No text.' };
  if (text.length > MAX_CHARS) return { status: 413, error: 'Text too long.' };

  const voice = env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb';
  const model = env.ELEVENLABS_MODEL || 'eleven_flash_v2_5';   // fast, cheap, speaks Filipino
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: model,
        ...(model.includes('v2_5') ? { language_code: lang === 'fil' ? 'fil' : 'en' } : {}),
        voice_settings: { stability: 0.55, similarity_boost: 0.75 },
      }),
    },
  );
  if (!res.ok) return { status: res.status === 401 ? 502 : res.status, error: `ElevenLabs error ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { status: 200, audio: Buffer.from(await res.arrayBuffer()) };
}
