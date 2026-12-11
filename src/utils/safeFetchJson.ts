export function isHtmlPayloadText(rawText: string): boolean {
  const trimmed = rawText.trim();
  return (
    /^<!doctype\b/i.test(trimmed) ||
    /^<html\b/i.test(trimmed) ||
    trimmed.startsWith('<')
  );
}

export async function parseApiJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackErrorMessage = 'Sunucudan geçerli yanıt alınamadı.',
): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`${fallbackErrorMessage} (HTTP ${res.status})`);
    }
    return {} as T;
  }

  if (isHtmlPayloadText(trimmed)) {
    if (
      res.status === 200 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504
    ) {
      throw new Error(
        `Sunucu geçici olarak yeniden başlatılıyor veya yoğunluk yaşıyor (HTTP ${res.status}). 2-3 saniye bekleyip tekrar deneyin.`,
      );
    }
    throw new Error(
      `Sunucu JSON yerine HTML yanıtı döndürdü (HTTP ${res.status}). Sayfayı yenileyip tekrar deneyin.`,
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (!res.ok) {
      throw new Error(`${fallbackErrorMessage} (HTTP ${res.status})`);
    }
    throw new Error(fallbackErrorMessage);
  }
}
