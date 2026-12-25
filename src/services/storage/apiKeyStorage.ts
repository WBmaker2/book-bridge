const API_KEY_STORAGE = 'book_bridge_gemini_api_key';

/** Gemini API 키는 창을 닫으면 지워지는 sessionStorage에만 보관한다. */
export function loadGeminiApiKey(): string {
  try {
    const sessionKey = sessionStorage.getItem(API_KEY_STORAGE);
    const legacyKey = localStorage.getItem(API_KEY_STORAGE);
    if (legacyKey !== null) {
      // 예전 버전이 계속 남겨 둔 키는 현재 창으로 옮기고 지운다.
      if (!sessionKey) sessionStorage.setItem(API_KEY_STORAGE, legacyKey);
      localStorage.removeItem(API_KEY_STORAGE);
    }
    return sessionKey || legacyKey || '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    localStorage.removeItem(API_KEY_STORAGE);
    if (trimmed) {
      sessionStorage.setItem(API_KEY_STORAGE, trimmed);
    } else {
      sessionStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // 저장소 접근이 막힌 브라우저에서는 메모리에만 유지한다.
  }
}
