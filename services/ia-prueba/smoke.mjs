import { answer } from './server.mjs';
import { createHmac } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const env = process.env;
const url = 'https://chatwoot-dev-4c64.up.railway.app/api/v1/accounts/1/conversations/0';
const probe = await fetch(url, {
  headers: { api_access_token: env.BOT_TOKEN },
  signal: AbortSignal.timeout(10000),
  redirect: 'error',
});
console.log('Anura absent conversation probe', probe.status);
if (probe.status !== 404) throw new Error('Unexpected Anura response');
if (!env.WEBHOOK_SECRET || env.WEBHOOK_SECRET === env.BOT_TOKEN) {
  throw new Error('Check webhook credentials');
}
const body = JSON.stringify({ event: 'message_created', message_type: 'outgoing' });
const time = String(Math.floor(Date.now() / 1000));
const signature = createHmac('sha256', env.WEBHOOK_SECRET).update(time + '.' + body).digest('hex');
const result = await fetch('http://127.0.0.1:' + env.PORT + '/webhook', {
  method: 'POST',
  headers: { 'x-chatwoot-timestamp': time, 'x-chatwoot-signature': 'sha256=' + signature },
  body,
});
console.log('Signed outgoing event', result.status);
if (result.status !== 204) throw new Error('Unexpected webhook response');
for (let attempt = 0; attempt < 5; attempt += 1) {
  try {
    const reply = await answer(env, 'Hola, esto es una prueba técnica sin clientes. ¿Cómo te llamás?');
    console.log('Agent returned text', Boolean(reply), 'identified itself', /IA prueba/i.test(reply));
    break;
  } catch (error) {
    if (!error.message.includes('401 unauthorized api.responses.write') || attempt === 4) throw error;
    console.log('Waiting for permission propagation', attempt + 1);
    await delay(60000);
  }
}
