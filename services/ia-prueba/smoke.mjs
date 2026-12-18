import { answer } from './server.mjs';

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
const reply = await answer(env, 'Hola, esto es una prueba técnica sin clientes. ¿Cómo te llamás?');
console.log('Agent returned text', Boolean(reply), 'identified itself', /IA prueba/i.test(reply));
