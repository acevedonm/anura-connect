import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const anura = 'https://chatwoot-dev-4c64.up.railway.app/api/v1/accounts/1';
const sessions = 'https://api.openai.com/v1/agents/sessions';
const webhook = 'https://ia-prueba-dev.up.railway.app/webhook';
const inbox = 4;
const maxAgeSeconds = 300;
const maxBody = 512 * 1024;
const maxPending = 10;

function signed(headers, body, secret) {
  const time = headers['x-chatwoot-timestamp'];
  const signature = headers['x-chatwoot-signature'];
  if (!/^\d{10}$/.test(time) || !/^sha256=[a-f0-9]{64}$/.test(signature))
    return false;
  if (Math.abs(Date.now() / 1000 - Number(time)) > maxAgeSeconds) return false;
  const mac = createHmac('sha256', secret)
    .update(time + '.')
    .update(body)
    .digest();
  return timingSafeEqual(mac, Buffer.from(signature.slice(7), 'hex'));
}

function eligible(event) {
  return (
    event?.event === 'message_created' &&
    event.account?.id === 1 &&
    event.inbox?.id === inbox &&
    event.message_type === 'incoming' &&
    event.private === false &&
    event.conversation?.status === 'pending' &&
    Number.isSafeInteger(event.conversation.id) &&
    Number.isSafeInteger(event.id)
  );
}

async function request(url, headers, data) {
  const response = await fetch(url, {
    headers: { ...headers, 'Content-Type': 'application/json' },
    method: data ? 'POST' : 'GET',
    body: JSON.stringify(data),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    if (response.status === 403 && url === sessions && error?.message) {
      console.error('Session access:', error.message.replace(/[A-Za-z0-9_-]{15,}/g, '[redacted]').slice(0, 450));
    }
    const scopes = error?.message?.match(/(?:api|model)\.[a-z._-]+/gi) || [];
    const code = /^[\w-]{1,50}$/.test(error?.code || '') ? error.code : '';
    throw new Error(
      [
        new URL(url).host,
        data ? 'POST' : 'GET',
        response.status,
        code,
        ...scopes,
      ].join(' ')
    );
  }
  return response.json();
}

export async function answer(env, content) {
  const headers = {
    Authorization: 'Bearer ' + env.OPENAI_API_KEY,
    'OpenAI-Beta': 'agents=v1',
  };
  const session = await request(sessions, headers, {
    agent_id: env.AGENT_ID,
    environment: { type: 'none' },
    input: [{ role: 'user', content: [{ type: 'input_text', text: content }] }],
  });
  if (!session.id) throw new Error('Missing session ID');
  const url = sessions + '/' + encodeURIComponent(session.id);
  const deadline = Date.now() + 45000;
  let current = session;
  while (current.status !== 'idle' && Date.now() < deadline) {
    if (['failed', 'terminated', 'cancelled'].includes(current.status)) break;
    await delay(1500);
    current = await request(url, headers);
  }
  if (current.status !== 'idle') throw new Error('Session unfinished');
  const { data } = await request(url + '/items', headers);
  const reply = data.find(
    item =>
      item.type === 'message' &&
      item.role === 'assistant' &&
      item.status === 'completed' &&
      (!item.phase || item.phase === 'final_answer')
  );
  const text = reply?.content
    .filter(part => part.type === 'output_text')
    .map(part => part.text)
    .join(' ')
    .trim();
  if (!text || text.length > 4000) throw new Error('No usable answer');
  return text;
}

async function handle(env, event) {
  const url = anura + '/conversations/' + event.conversation.id;
  const auth = { api_access_token: env.BOT_TOKEN };
  async function stillAssigned() {
    const chat = await request(url, auth);
    return (
      chat.account_id === 1 &&
      chat.inbox_id === inbox &&
      chat.status === 'pending' &&
      chat.meta?.assignee_type === 'AgentBot' &&
      chat.meta.assignee?.outgoing_url === webhook &&
      chat.messages?.[0]?.id === event.id
    );
  }
  if (!(await stillAssigned())) return;
  const text = typeof event.content === 'string' ? event.content.trim() : '';
  let reply;
  if (
    text &&
    text.length <= 4000 &&
    !/\b(humano|operador|asesor|persona)\b/i.test(text)
  ) {
    try {
      reply = await answer(env, text);
    } catch (error) {
      console.error('Agent failed', error.message);
    }
  }
  if (!(await stillAssigned())) return;
  if (!reply) {
    await request(url + '/toggle_status', auth, { status: 'open' });
    console.log('Handed off');
    return;
  }
  await request(url + '/messages', auth, {
    message_type: 'outgoing',
    private: false,
    content: reply,
  });
  console.log('Reply accepted');
}

export function server(env) {
  const seen = new Set();
  let pending = 0;
  const ready = [
    'AGENT_ID',
    'OPENAI_API_KEY',
    'BOT_TOKEN',
    'WEBHOOK_SECRET',
  ].every(name => env[name]);
  return createServer(async (req, res) => {
    function end(code) {
      res.writeHead(code);
      res.end();
    }
    if (req.url === '/health') return end(200);
    if (req.url === '/ready') return end(ready ? 200 : 503);
    if (req.method !== 'POST' || req.url !== '/webhook') return end(404);
    if (!ready) return end(503);
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBody) return end(413);
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      if (!signed(req.headers, body, env.WEBHOOK_SECRET)) return end(401);
      const event = JSON.parse(body);
      if (!eligible(event) || seen.has(event.id)) return end(204);
      if (pending >= maxPending) return end(429);
      seen.add(event.id);
      setTimeout(() => seen.delete(event.id), 600000).unref();
      pending += 1;
      end(202);
      try {
        await handle(env, event);
      } catch (error) {
        console.error('Anura request failed', error.message);
      } finally {
        pending -= 1;
      }
    } catch {
      if (!res.headersSent) end(400);
    }
  });
}

if (import.meta.main) {
  server(process.env).listen(Number(process.env.PORT || 8080), '0.0.0.0');
  import('./smoke.mjs').catch(error =>
    console.error('Smoke failed', error.message)
  );
}
