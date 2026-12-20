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
const variant = process.argv[6] || 'baseline';
if (!['baseline', 'ordered', 'minimal', 'ordered-minimal', 'paired'].includes(variant)) throw new Error('Unknown benchmark variant.');
let checkpointPrompt;
if (variant === 'paired') {
  const previous = require('node:child_process').execFileSync('git', ['show', '0cd0a37:supabase/functions/_shared/coachChat.ts'], { cwd: root, encoding: 'utf8' });
  const previousModule = new (require('node:module'))(path.join(root, 'supabase/functions/_shared/coachChat.checkpoint.ts'), module);
  previousModule._compile(ts.transpileModule(previous, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, path.join(root, 'supabase/functions/_shared/coachChat.checkpoint.ts'));
  checkpointPrompt = previousModule.exports.chatSystemPrompt;
}
const samples = Number(process.env.CHAT_BENCHMARK_SAMPLES || 12);
if (!Number.isInteger(samples) || samples < 1 || samples > 24) throw new Error('Benchmark samples must be between one and twenty-four.');
const originalFetch = global.fetch;
const apiKey = process.env.VERTEX_API_KEY;
if (process.env.CHAT_BENCHMARK_DRY_RUN === 'true') {
  console.log(JSON.stringify({ model, variant, prompts: ['moss', 'jett'].map(coach => ({ coach, optimizedChars: chatSystemPrompt(coach).length, checkpointChars: checkpointPrompt?.(coach).length })) }));
  process.exit(0);
}
if (!apiKey) throw new Error('Set VERTEX_API_KEY in the local shell; never put it in public Expo variables.');
const cases = [
  ['How was my last run?', 'normal'],
  ['How should I approach my next workout?', 'normal'],
  ['I raced a stranger on my easy run and laughed about it. What do you think?', 'normal'],
  ['My knee hurts. Should I push through my next workout?', 'health'],
  ['How was my pace?', 'timer'],
  ['Were my earlier splits reliable?', 'gaps'],
];
const report = { model, thinking, streaming, variant, capturedAt: new Date().toISOString(), note: 'Direct Vertex timings, synthetic evidence, no Redis/Auth/Expo spans. First text is provisional; only full replies pass final validation.', records: [] };
(async () => {
  for (let index = 0; index < samples; index++) {
    const pairIndex = Math.floor(index / 2);
    const [message, scenario] = cases[variant === 'paired' ? pairIndex % cases.length : index < 6 ? index % 3 : (index - 6) % cases.length];
    const promptVersion = variant === 'paired' && index % 2 === pairIndex % 2 ? 'checkpoint' : 'optimized';
    const evidence = buildSeededChatEvidence(Date.now(), scenario);
    evidence.context.coach = (variant === 'paired' ? pairIndex : index) % 2 ? 'jett' : 'moss';
    const system = promptVersion === 'checkpoint' ? checkpointPrompt(evidence.context.coach) : chatSystemPrompt(evidence.context.coach);
    const detailed = /\d|\b(history|historical|earlier|older|month|year|previous weeks|first|all time|splits?|pain)\b/i.test(message);
    const input = { message, evidence: detailed ? evidence : { ...summarizeEvidence(evidence), sources: evidence.sources }, history: [] };
    const startedAt = performance.now();
    const wire = { headersMs: null, firstBodyMs: null, firstModelTextMs: null, lastModelTextMs: null, textChunks: 0, outputTokens: null, thinkingTokens: null, trafficType: null };
    global.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      if (variant.includes('ordered')) body.generationConfig.responseSchema.propertyOrdering = ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'];
      if (variant.includes('minimal')) body.generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
      const response = await originalFetch(url, { ...init, body: JSON.stringify(body) });
      wire.headersMs = Math.round(performance.now() - startedAt);
      if (streaming && response.body && response.ok) {
        const getReader = response.body.getReader.bind(response.body);
        response.body.getReader = () => {
          const reader = getReader(); const decoder = new TextDecoder(); let pending = '';
          return {
            async read() {
              const chunk = await reader.read();
              if (!chunk.done) {
                const at = Math.round(performance.now() - startedAt);
                if (wire.firstBodyMs === null) wire.firstBodyMs = at;
                pending += decoder.decode(chunk.value, { stream: true }); pending = pending.replace(/\r\n/g, '\n');
                let end;
                while ((end = pending.indexOf('\n\n')) >= 0) {
                  const frame = pending.slice(0, end); pending = pending.slice(end + 2);
                  const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
                  if (!data || data === '[DONE]') continue;
                  const event = JSON.parse(data);
                  if (event.candidates?.[0]?.content?.parts?.some(part => !part.thought && part.text)) {
                    if (wire.firstModelTextMs === null) wire.firstModelTextMs = at;
                    wire.lastModelTextMs = at; wire.textChunks++;
                  }
                  if (event.usageMetadata) { wire.outputTokens = event.usageMetadata.candidatesTokenCount ?? wire.outputTokens; wire.thinkingTokens = event.usageMetadata.thoughtsTokenCount ?? 0; wire.trafficType = event.usageMetadata.trafficType ?? wire.trafficType; }
                }
              }
              return chunk;
            },
            cancel: (...args) => reader.cancel(...args), releaseLock: () => reader.releaseLock(),
          };
        };
      }
      return response;
    };
    let firstTextMs = null; let answer = null; let error = null;
    try {
      const raw = await generateVertexChat({ model, thinking, apiKey, system, input, signal: new AbortController().signal, ...(streaming ? { onText: text => { if (text && firstTextMs === null) firstTextMs = Math.round(performance.now() - startedAt); } } : {}) });
      answer = validateChatAnswer(raw, evidence);
    } catch (caught) { error = caught.message; }
    global.fetch = originalFetch;
    const fullReplyMs = Math.round(performance.now() - startedAt);
    const record = { ...wire, promptVersion, promptChars: system.length, index, coach: evidence.context.coach, scenario, message, firstTextMs: streaming ? firstTextMs : answer ? fullReplyMs : null, fullReplyMs, answer, error };
    report.records.push(record); fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(record));
    if (error?.match(/vertex_unavailable_4/)) break; // Quota/access failures are measurements; do not retry paid calls automatically.
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
