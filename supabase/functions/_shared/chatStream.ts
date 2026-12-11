/** Only the paragraphs field is eligible for transient display; cards need final validation. */
export function partialChatParagraphs(json: string): string {
  const match = /"paragraphs"\s*:\s*\[/.exec(json);
  if (!match) return '';
  let cursor = match.index + match[0].length;
  const paragraphs: string[] = [];
  while (paragraphs.length < 8) {
    while (/\s|,/.test(json[cursor] ?? '') && cursor < json.length) cursor++;
    if (json[cursor] !== '"') break;
    cursor++; let value = '';
    while (cursor < json.length) {
      const char = json[cursor++];
      if (char === '"') break;
      if (char !== '\\') { value += char; continue; }
      if (cursor >= json.length) break;
      const escaped = json[cursor++];
      if (escaped === 'u') {
        const hex = json.slice(cursor, cursor + 4);
        if (!/^[0-9a-f]{4}$/i.test(hex)) break;
        value += String.fromCharCode(parseInt(hex, 16)); cursor += 4;
      } else {
        const decoded: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
        if (!(escaped in decoded)) return '';
        value += decoded[escaped];
      }
    }
    if (/[0-9]/.test(value) || value.length > 1200) return '';
    paragraphs.push(value);
  }
  return paragraphs.join('\n\n');
}

export async function readChatSse(response: Response, onEvent: (event: unknown) => void): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('stream_unavailable');
  const decoder = new TextDecoder(); let pending = ''; let size = 0;
  const flush = () => {
    let end: number;
    while ((end = pending.indexOf('\n\n')) >= 0) {
      const frame = pending.slice(0, end); pending = pending.slice(end + 2);
      const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
      if (data && data !== '[DONE]') onEvent(JSON.parse(data));
    }
  };
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength; if (size > 300000) throw new Error('stream_too_large');
      pending += decoder.decode(chunk.value, { stream: true }); pending = pending.replace(/\r\n/g, '\n'); flush();
    }
    pending += decoder.decode(); pending += '\n\n'; flush();
  } catch (error) { await reader.cancel().catch(() => undefined); throw error; }
  finally { reader.releaseLock(); }
}

