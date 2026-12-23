'use strict';
// Text chat with other AI providers (Anthropic, OpenAI and OpenAI-compatible servers, Ollama on this computer).
// Gemini keeps its own code in main.js because the assistant uses its tool calling to click buttons; the others answer in text.
const DEFAULTS = {
  anthropic: { label: 'Anthropic (Claude)', model: 'claude-haiku-5-5', base: 'https://api.anthropic.com', needsKey: true, keyUrl: 'https://console.anthropic.com/settings/keys' },
  openai: { label: 'OpenAI or compatible', model: 'gpt-4o-mini', base: 'https://api.openai.com/v1', needsKey: true, keyUrl: 'https://platform.openai.com/api-keys' },
  ollama: { label: 'Ollama (on this computer)', model: 'llama3.2', base: 'http://127.0.0.1:11434', needsKey: false, keyUrl: '' }
};
const trimSlash = (s) => String(s || '').replace(/\/+$/, '');

// messages: [{ role: 'user' | 'assistant', text }]
function buildRequest(provider, { key, model, base, system, messages, maxTokens = 1500 }) {
  const d = DEFAULTS[provider];
  if (!d) throw new Error('Unknown AI provider.');
  const m = model || d.model, b = trimSlash(base || d.base);
  if (d.needsKey && !key) throw new Error(`Add your ${d.label} API key in Settings.`);
  if (provider === 'anthropic') return {
    url: `${b}/v1/messages`,
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: { model: m, max_tokens: maxTokens, system, messages: messages.map((x) => ({ role: x.role, content: x.text })) }
  };
  if (provider === 'openai') return {
    url: `${b}/chat/completions`,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: { model: m, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages.map((x) => ({ role: x.role, content: x.text }))] }
  };
  return {   // ollama
    url: `${b}/api/chat`,
    headers: { 'content-type': 'application/json' },
    body: { model: m, stream: false, messages: [{ role: 'system', content: system }, ...messages.map((x) => ({ role: x.role, content: x.text }))] }
  };
}
function parseResponse(provider, j) {
  if (provider === 'anthropic') return (j.content || []).filter((p) => p.type === 'text').map((p) => p.text).join('\n').trim();
  if (provider === 'openai') return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim();
  return String((j.message && j.message.content) || '').trim();
}
// fetchFn: net.fetch (or fetch)
async function chat(fetchFn, provider, opts) {
  const rq = buildRequest(provider, opts);
  let r;
  try { r = await fetchFn(rq.url, { method: 'POST', headers: rq.headers, body: JSON.stringify(rq.body) }); }
  catch { throw new Error(provider === 'ollama' ? 'Could not reach Ollama. Is it running on this computer?' : 'Could not reach the AI service. Check your internet connection.'); }
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    const msg = (j && ((j.error && (j.error.message || j.error)) || j.message)) || '';
    if (r.status === 401 || r.status === 403) throw new Error(`The API key was rejected (${r.status}). Check it in Settings.`);
    if (r.status === 429 || r.status === 503 || r.status === 529) throw Object.assign(new Error('The AI service is busy right now. Try again in a moment.'), { busy: true });
    throw new Error(String(msg) || `The AI service answered with status ${r.status}.`);
  }
  const text = parseResponse(provider, await r.json());
  if (!text) throw new Error('The model returned no text.');
  return text;
}
// The model is asked for {"groups":[{"name":"...","tabs":[1,2]}]}. Models add words around it and make mistakes, so this is strict:
// only real tab numbers, each tab at most once, at least two tabs per group, at most six groups, short clean names.
function parseTabGroups(text, tabCount) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return [];
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return []; }
  if (!j || !Array.isArray(j.groups)) return [];
  const used = new Set(), out = [];
  for (const g of j.groups) {
    if (!g || !Array.isArray(g.tabs)) continue;
    const idx = [...new Set(g.tabs.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= tabCount && !used.has(n)))];
    if (idx.length < 2) continue;
    const name = String(g.name || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 24) || 'Group';
    idx.forEach((n) => used.add(n));
    out.push({ name, idx });
    if (out.length >= 6) break;
  }
  return out;
}
module.exports = { DEFAULTS, buildRequest, parseResponse, chat, parseTabGroups };
