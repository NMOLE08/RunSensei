/** Shared Vertex transport; secrets are supplied by the server process only. */
export async function generateVertex(system, input, signal, env = process.env) {
  const model = env.VERTEX_CHAT_MODEL;
  const key = env.VERTEX_API_KEY;
  if (!key || !model || !/^[a-zA-Z0-9._-]+$/.test(model)) throw new Error('Vertex chat is not configured.');
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(`https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.any([signal, timeout]),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 3000, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', required: ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'], properties: { paragraphs: { type: 'ARRAY', items: { type: 'STRING' } }, factIds: { type: 'ARRAY', items: { type: 'STRING' } }, sourceIds: { type: 'ARRAY', items: { type: 'STRING' } }, suggestedQuestions: { type: 'ARRAY', items: { type: 'STRING' } } } } } }),
  });
  if (!response.ok) throw new Error(`Vertex request failed (${response.status}).`);
  const body = await response.json();
  const candidate = body.candidates?.[0];
  if (candidate?.finishReason !== 'STOP') throw new Error('Vertex response incomplete.');
  const text = candidate.content?.parts?.filter(p => !p.thought).map(p => p.text ?? '').join('');
  if (!text || text.length > 20000) throw new Error('Vertex response is unreadable.');
  return JSON.parse(text);
}
