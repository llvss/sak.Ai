// Vercel serverless function. GET /api/sms -> { enabled }. POST /api/sms { to, message } -> { ok }.
import { sendSms, provider } from '../server/sms.js';

export default async function handler(req, res) {
  if (req.method === 'GET') { res.status(200).json({ enabled: !!provider() }); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'GET or POST only' }); return; }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const r = await sendSms(body);
    res.status(r.status).json(r.error ? { error: r.error } : { ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
