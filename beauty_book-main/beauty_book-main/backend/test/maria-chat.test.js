import test from 'node:test';
import assert from 'node:assert/strict';
import chat from '../../netlify/functions/deepseek-chat.js';
import xaiChat from '../../api/xai-chat.js';
import { requestMariaChat, mariaChatErrorMessage } from '../../src/lib/mariaChatTransport.js';
import { deepseekModel } from '../../shared/deepseek.js';

function env(t, values) {
  for (const key of ['DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL', 'XAI_API_KEY', 'GROK_API_KEY']) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    if (values[key] === undefined) delete process.env[key]; else process.env[key] = values[key];
  }
}
const request = () => new Request('https://app.test/.netlify/functions/deepseek-chat', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Bonjour' }] }),
});
function nodeResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('Netlify uses the current DeepSeek model without spending the answer budget on thinking', async t => {
  env(t, { DEEPSEEK_API_KEY: 'test-secret', DEEPSEEK_MODEL: 'deepseek-chat' });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'deepseek-flash');
    assert.deepEqual(payload.thinking, { type: 'disabled' });
    return Response.json({ choices: [{ message: { content: 'Bonjour !' } }] });
  });
  const response = await chat(request());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).content, 'Bonjour !');
  assert.equal(deepseekModel('deepseek-v4-pro'), 'deepseek-v4-pro');
});

test('the legacy xai-chat rewrite also normalizes the DeepSeek model', async t => {
  env(t, { DEEPSEEK_API_KEY: 'test-secret', DEEPSEEK_MODEL: 'deepseek-chat' });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'deepseek-flash');
    assert.deepEqual(payload.thinking, { type: 'disabled' });
    return Response.json({ choices: [{ message: { content: 'Bonjour !' } }] });
  });
  const res = nodeResponse();
  await xaiChat({ method: 'POST', body: { messages: [{ role: 'user', content: 'Bonjour' }] }, headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.content, 'Bonjour !');
});

test('missing server configuration is explicit and does not invoke a provider', async t => {
  env(t, {});
  t.mock.method(globalThis, 'fetch', () => assert.fail('No key configured'));
  const response = await chat(request());
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'AI_NOT_CONFIGURED');
});

test('provider authentication failure is sanitized and never presented as a customer logout', async t => {
  env(t, { DEEPSEEK_API_KEY: 'test-secret' });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: { message: 'invalid test-secret' } }, { status: 401 }));
  const response = await chat(request());
  const data = await response.json();
  assert.equal(response.status, 502);
  assert.equal(data.code, 'AI_PROVIDER_AUTH');
  assert.equal(JSON.stringify(data).includes('test-secret'), false);
  assert.doesNotMatch(mariaChatErrorMessage(data), /session.*expir|reconnectez/i);
});

test('empty answer tries the configured fallback without exposing reasoning content', async t => {
  env(t, { DEEPSEEK_API_KEY: 'test-deepseek', XAI_API_KEY: 'test-xai' });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    ++calls;
    if (calls === 1) return Response.json({ choices: [{ message: { content: '', reasoning_content: 'not-an-answer' } }] });
    assert.equal(url, 'https://api.x.ai/v1/chat/completions');
    assert.equal(JSON.parse(options.body).thinking, undefined);
    return Response.json({ choices: [{ message: { content: 'Réponse de secours' } }] });
  });
  const response = await chat(request());
  assert.equal((await response.json()).content, 'Réponse de secours');
  assert.equal(calls, 2);
});

test('frontend retries only missing rewrites, not an actual provider failure', async () => {
  const endpoints = [];
  const data = await requestMariaChat({}, async url => {
    endpoints.push(url);
    if (endpoints.length === 1) return new Response('<html>SPA</html>');
    if (endpoints.length === 2) return Response.json({}, { status: 404 });
    return Response.json({ content: 'ok' });
  });
  assert.equal(data.content, 'ok');
  assert.equal(endpoints.at(-1), '/.netlify/functions/deepseek-chat');
  let calls = 0;
  await assert.rejects(requestMariaChat({}, async () => {
    ++calls;
    return Response.json({ error: 'Unavailable', code: 'AI_PROVIDER_QUOTA' }, { status: 502 });
  }), error => error.code === 'AI_PROVIDER_QUOTA');
  assert.equal(calls, 1);
});
