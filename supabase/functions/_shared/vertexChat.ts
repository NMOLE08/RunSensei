import { partialChatParagraphs, readChatSse } from './chatStream.ts';
export { partialChatParagraphs } from './chatStream.ts';
export const DEFAULT_CHAT_MODEL = 'gemini-3.5-flash-lite';
export const resolveChatModel = (configured?: string) => configured?.trim() || DEFAULT_CHAT_MODEL;

/** Shared Vertex transport for Expo Preview and the Supabase adapter. */
export function chatGenerationConfig(model: string, thinking?: 'default' | 'low') {
  const stringList = { type: 'ARRAY', items: { type: 'STRING' } };
  return {
    temperature: 0.2, maxOutputTokens: 3000, responseMimeType: 'application/json',
    responseSchema: { type: 'OBJECT', propertyOrdering: ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'], required: ['paragraphs', 'factIds', 'sourceIds', 'suggestedQuestions'], properties: { paragraphs: stringList, factIds: stringList, sourceIds: stringList, suggestedQuestions: stringList } },
    ...(model === DEFAULT_CHAT_MODEL ? { thinkingConfig: { thinkingLevel: 'MINIMAL' } } : thinking === 'low' && model === 'gemini-3.8-flash' ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
  };
}

export type VertexUsage = { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number };
type VertexResult = { candidates?: { finishReason?: string; content?: { parts?: { thought?: boolean; text?: string }[] } }[]; usageMetadata?: VertexUsage };
export async function generateVertexChat(input: { model: string; apiKey: string; system: string; input: unknown; signal: AbortSignal; thinking?: 'default' | 'low'; onText?: (text: string) => void; onUsage?: (usage: VertexUsage) => void }): Promise<unknown> {
  if (!/^[a-zA-Z0-9._-]+$/.test(input.model)) throw new Error('invalid_model_configuration');
  const streaming = !!input.onText;
  const response = await fetch(`https://aiplatform.googleapis.com/v1/publishers/google/models/${input.model}:${streaming ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': input.apiKey },
    signal: AbortSignal.any([input.signal, AbortSignal.timeout(60000)]),
    body: JSON.stringify({ systemInstruction: { parts: [{ text: input.system }] }, contents: [{ role: 'user', parts: [{ text: JSON.stringify(input.input) }] }], generationConfig: chatGenerationConfig(input.model, input.thinking) }),
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`vertex_unavailable_${response.status}`); }
  let json = ''; let finish: string | undefined; let displayed = '';
  const collect = (result: VertexResult) => {
    if (result.usageMetadata) input.onUsage?.(result.usageMetadata);
    const candidate = result.candidates?.[0];
    if (candidate?.finishReason) finish = candidate.finishReason;
    json += candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('') ?? '';
    if (json.length > 50000) throw new Error('answer_too_large');
    if (streaming) {
      const text = partialChatParagraphs(json);
      if (text !== displayed) { displayed = text; input.onText?.(text); }
    }
  };
  if (streaming) await readChatSse(response, event => collect(event as VertexResult)); else collect(await response.json());
  if (finish !== 'STOP') throw new Error('incomplete_response');
  return JSON.parse(json);
}
