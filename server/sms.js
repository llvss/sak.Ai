// server/sms.js: sends an SMS to the emergency contact through an SMS gateway, so alerts go out
// automatically (a web page cannot send SMS by itself). Runs only on the server: the gateway
// key never reaches the browser.
//   Semaphore (Philippine gateway, semaphore.co): SEMAPHORE_API_KEY, optional SEMAPHORE_SENDER
//   Twilio (twilio.com):  TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM
const MAX_CHARS = 320;

export function provider(env = process.env) {
  if (env.SEMAPHORE_API_KEY) return 'semaphore';
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM) return 'twilio';
  return null;
}

/** 0917 123 4567, 639171234567, +63 917... -> +639171234567. Philippine mobiles only. */
export function phMobile(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('09') && d.length === 11) d = '63' + d.slice(1);
  if (d.startsWith('9') && d.length === 10) d = '63' + d;
  return /^639\d{9}$/.test(d) ? '+' + d : null;
}

export async function sendSms({ to, message }, env = process.env) {
  const p = provider(env);
  if (!p) return { status: 503, error: 'SMS is not set up on the server.' };
  const number = phMobile(to);
  if (!number) return { status: 400, error: 'Not a Philippine mobile number.' };
  const text = String(message || '').trim().slice(0, MAX_CHARS);
  if (!text.startsWith('SakAi')) return { status: 400, error: 'Only SakAi alerts can be sent.' };

  let res;
  if (p === 'semaphore') {
    const body = new URLSearchParams({ apikey: env.SEMAPHORE_API_KEY, number: number.slice(1), message: text });
    if (env.SEMAPHORE_SENDER) body.set('sendername', env.SEMAPHORE_SENDER);
    res = await fetch('https://api.semaphore.co/api/v4/messages', { method: 'POST', body });
  } else {
    const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}` },
      body: new URLSearchParams({ To: number, From: env.TWILIO_FROM, Body: text }),
    });
  }
  if (!res.ok) return { status: 502, error: `${p} error ${res.status}: ${(await res.text()).slice(0, 200)}` };
  return { status: 200, ok: true, provider: p };
}
