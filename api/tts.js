// Vercel serverless function: POST /api/tts { text, lang } -> audio/mpeg
import { synthesize } from '../server/tts.js';

export default async function handler(req, res) {
  if (req.method === 'GET') { res.status(200).json({ enabled: !!process.env.ELEVENLABS_API_KEY }); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const r = await synthesize(body);
    if (r.error) { res.status(r.status).json({ error: r.error }); return; }
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.status(200).send(r.audio);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
