const API_KEY_STORAGE = 'book_bridge_gemini_api_key';
const PUBLIC_PC_STORAGE = 'book_bridge_public_pc';

/** 공용 PC를 체크하면 창을 닫을 때 키를 지우고, 아니면 이 브라우저에 계속 기억한다. */
export function loadPublicPcMode(): boolean {
  try {
    return localStorage.getItem(PUBLIC_PC_STORAGE) === 'true';
  } catch {
    return false;
  }
}

export function loadGeminiApiKey(): string {
  try {
    const sessionKey = sessionStorage.getItem(API_KEY_STORAGE);
    if (sessionKey) return sessionKey;
    return localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(apiKey: string, publicPc = loadPublicPcMode()): void {
  try {
    const trimmed = apiKey.trim();
    localStorage.setItem(PUBLIC_PC_STORAGE, publicPc ? 'true' : 'false');
    localStorage.removeItem(API_KEY_STORAGE);
    sessionStorage.removeItem(API_KEY_STORAGE);
    if (trimmed) (publicPc ? sessionStorage : localStorage).setItem(API_KEY_STORAGE, trimmed);
  } catch {
    // 저장소 접근이 막힌 브라우저에서는 메모리에만 유지한다.
  }
}
