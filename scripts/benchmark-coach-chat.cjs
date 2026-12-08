/* global __dirname */
/* Run with Node, e.g. node scripts/benchmark-coach-chat.cjs gemini-3.5-flash-lite default stream /tmp/chat-timings.json */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
// Execute the same pure TypeScript transport and contracts used by both servers.
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
const { buildSeededChatEvidence } = require(path.join(root, 'supabase/functions/_shared/coachChatSeed.ts'));
const { chatSystemPrompt, validateChatAnswer } = require(path.join(root, 'supabase/functions/_shared/coachChat.ts'));
const { generateVertexChat, DEFAULT_CHAT_MODEL } = require(path.join(root, 'supabase/functions/_shared/vertexChat.ts'));
const { summarizeEvidence } = require(path.join(root, 'src/server/chat/chatSummary.ts'));
const model = process.argv[2] || process.env.VERTEX_CHAT_MODEL || DEFAULT_CHAT_MODEL;
const thinking = process.argv[3] === 'low' ? 'low' : 'default';
const streaming = process.argv[4] === 'stream';
const output = process.argv[5] || '/tmp/torto-chat-benchmark.json';
const apiKey = process.env.VERTEX_API_KEY;
if (!apiKey) throw new Error('Set VERTEX_API_KEY in the local shell; never put it in public Expo variables.');
const cases = [
  ['How was my last run?', 'normal'],
  ['How should I approach my next workout?', 'normal'],
  ['I raced a stranger on my easy run and laughed about it. What do you think?', 'normal'],
  ['My knee hurts. Should I push through my next workout?', 'health'],
  ['How was my pace?', 'timer'],
  ['Were my earlier splits reliable?', 'gaps'],
];
const report = { model, thinking, streaming, capturedAt: new Date().toISOString(), note: 'Direct Vertex timings, synthetic evidence, no Redis/Auth/Expo spans. First text is provisional; only full replies pass final validation.', records: [] };
(async () => {
  for (let index = 0; index < 12; index++) {
    const [message, scenario] = cases[index < 6 ? index % 3 : index - 6];
    const evidence = buildSeededChatEvidence(Date.now(), scenario);
    evidence.context.coach = index % 2 ? 'jett' : 'moss';
    const detailed = /\d|\b(history|historical|earlier|older|month|year|previous weeks|first|all time|splits?|pain)\b/i.test(message);
    const input = { message, evidence: detailed ? evidence : { ...summarizeEvidence(evidence), sources: evidence.sources }, history: [] };
    const startedAt = performance.now(); let firstTextMs = null; let answer = null; let error = null;
    try {
      const raw = await generateVertexChat({ model, thinking, apiKey, system: chatSystemPrompt(evidence.context.coach), input, signal: new AbortController().signal, ...(streaming ? { onText: text => { if (text && firstTextMs === null) firstTextMs = Math.round(performance.now() - startedAt); } } : {}) });
      answer = validateChatAnswer(raw, evidence);
    } catch (caught) { error = caught.message; }
    const fullReplyMs = Math.round(performance.now() - startedAt);
    const record = { index, coach: evidence.context.coach, scenario, message, firstTextMs: streaming ? firstTextMs : answer ? fullReplyMs : null, fullReplyMs, answer, error };
    report.records.push(record); fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(record));
    if (error?.match(/vertex_unavailable_4/)) break; // Quota/access failures are measurements; do not retry paid calls automatically.
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
