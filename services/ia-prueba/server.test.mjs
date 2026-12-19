import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { server } from './server.mjs';

const env = {
  BOT_TOKEN: 'bot',
  WEBHOOK_SECRET: 'key',
  OPENAI_API_KEY: 'test',
  AGENT_ID: 'agent',
};
const event = {
  event: 'message_created',
  account: { id: 1 },
  inbox: { id: 4 },
  conversation: { id: 42, status: 'pending' },
  id: 123,
  private: false,
  message_type: 'incoming',
  content: 'Hola',
};
const webhook = 'https://ia-prueba-dev.up.railway.app/webhook';

async function setup(t, scenario) {
  const app = server(env).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  const send = globalThis.fetch;
  const calls = [];
  let reads = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.body && JSON.parse(options.body)]);
    if (url.endsWith('/agents/agent'))
      return Response.json({ model: 'fixture', instructions: 'Test' });
    if (url.endsWith('/responses')) {
      if (scenario === 'failure') return new Response(null, { status: 500 });
      return Response.json({
        output: [
          {
            type: 'message',
            role: 'assistant',
            status: 'completed',
            phase: 'final_answer',
            content: [{ type: 'output_text', text: 'Buen día' }],
          },
        ],
      });
    }
    reads += 1;
    return Response.json({
      account_id: 1,
      inbox_id: 4,
      messages: [{ id: Array.isArray(scenario) ? scenario[0] : 123 }],
      status: scenario === 'human' && reads > 1 ? 'open' : 'pending',
      meta: { assignee_type: 'AgentBot', assignee: { outgoing_url: webhook } },
    });
  });
  async function post(change = {}, secret = 'key', age = 0) {
    const body = JSON.stringify({ ...event, ...change });
    const time = Math.floor(Date.now() / 1000) - age;
    const mac = createHmac('sha256', secret)
      .update(time + '.' + body)
      .digest('hex');
    const res = await send(
      'http://127.0.0.1:' + app.address().port + '/webhook',
      {
        method: 'POST',
        body,
        headers: {
          'x-chatwoot-timestamp': String(time),
          'x-chatwoot-signature': 'sha256=' + mac,
        },
      }
    );
    return res.status;
  }
  return { post, calls };
}

test('rejects stale and invalid signatures and ignores unrelated events', async t => {
  const { post, calls } = await setup(t);
  assert.equal(await post({}, 'other'), 401);
  assert.equal(await post({}, 'key', 400), 401);
  for (const change of [
    { account: { id: 2 } },
    { inbox: { id: 2 } },
    { private: true },
    { event: 'message_updated' },
    { message_type: 'outgoing' },
  ]) {
    assert.equal(await post(change), 204);
  }
  assert.equal(calls.length, 0);
});

test('sends one public reply for two deliveries', async t => {
  const { post, calls } = await setup(t);
  assert.equal(await post(), 202);
  assert.equal(await post(), 204);
  assert.equal(calls[1][0], 'https://api.openai.com/v1/agents/agent');
  assert.deepEqual(calls[2][1], {
    model: 'fixture',
    instructions: 'Test',
    input: [{ role: 'user', content: 'Hola' }],
    store: false,
  });
  assert.equal(calls.length, 5);
  assert.match(calls[4][0], /42\/messages$/);
  assert.deepEqual(calls[4][1], {
    content: 'Buen día',
    private: false,
    message_type: 'outgoing',
  });
});

test('keeps context in one chat only and clears it on handoff', async t => {
  const latest = [123];
  const { post, calls } = await setup(t, latest);
  async function incoming(id, content, conversationId = 42) {
    latest[0] = id;
    await post({
      id,
      content,
      conversation: { id: conversationId, status: 'pending' },
    });
  }
  await incoming(123, 'Busco casa en Luján');
  await incoming(124, 'Con patio');
  await incoming(125, 'Hola', 43);
  await incoming(126, 'Quiero un operador');
  await incoming(127, 'Otra consulta');
  const inputs = calls
    .filter(([url]) => url.endsWith('/responses'))
    .map(([, body]) => body.input);
  assert.deepEqual(inputs[1], [
    { role: 'user', content: 'Busco casa en Luján' },
    { role: 'assistant', content: 'Buen día' },
    { role: 'user', content: 'Con patio' },
  ]);
  assert.deepEqual(inputs[2], [{ role: 'user', content: 'Hola' }]);
  assert.deepEqual(inputs[3], [{ role: 'user', content: 'Otra consulta' }]);
});

test('does not interrupt a human', async t => {
  const { post, calls } = await setup(t, 'human');
  await post();
  assert.equal(calls.length, 4);
  assert.equal(calls.at(-1)[1], undefined);
});

test('hands off after provider failure', async t => {
  const { post, calls } = await setup(t, 'failure');
  await post();
  assert.match(calls.at(-1)[0], /toggle_status$/);
  assert.deepEqual(calls.at(-1)[1], { status: 'open' });
});

test('opens a human request without calling the model', async t => {
  const { post, calls } = await setup(t);
  assert.equal(await post({ content: 'Quiero hablar con un operador' }), 202);
  assert.equal(calls.length, 3);
  assert.ok(
    calls.every(([url]) =>
      url.startsWith('https://chatwoot-dev-4c64.up.railway.app/')
    )
  );
  assert.deepEqual(calls.at(-1)[1], { status: 'open' });
});

test('ignores an event if a newer message is already present', async t => {
  const { post, calls } = await setup(t);
  assert.equal(await post({ id: 122 }), 202);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], undefined);
});
