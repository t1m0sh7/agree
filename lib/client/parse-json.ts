/** Ответ сервера. undefined: пришел не JSON, значит ответил не наш сервер, а nginx или хостинг. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
