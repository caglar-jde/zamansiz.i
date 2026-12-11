const TURKISH_ASCII_MAP: Record<string, string> = {
  ç: 'c',
  Ç: 'c',
  ğ: 'g',
  Ğ: 'g',
  ı: 'i',
  İ: 'i',
  I: 'i',
  ö: 'o',
  Ö: 'o',
  ş: 's',
  Ş: 's',
  ü: 'u',
  Ü: 'u',
  â: 'a',
  Â: 'a',
  î: 'i',
  Î: 'i',
  û: 'u',
  Û: 'u',
};

/**
 * Converts any Turkish or accented topic title into a clean, pure English ASCII filename slug
 * (`[a-z0-9-]`), safe for macOS, Windows, Android, iOS, and cloud storage URLs.
 */
export function toEnglishAsciiSlug(
  rawTitle: string,
  fallback = 'zamansiz-video',
  maxLength = 64,
): string {
  const mapped = String(rawTitle ?? '')
    .trim()
    .split('')
    .map((ch) => TURKISH_ASCII_MAP[ch] ?? ch)
    .join('');

  const ascii = mapped
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLength)
    .replace(/-$/g, '');

  return ascii || fallback;
}
