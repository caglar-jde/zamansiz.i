export type OnlineMusicCategory =
  | 'all'
  | 'piano'
  | 'cinematic'
  | 'synth'
  | 'lofi'
  | 'noir'
  | 'ambient';

export interface OnlineMusicTrack {
  id: string;
  title: string;
  subtitle: string;
  artist: string;
  filename: string;
  proxyUrl: string;
  durationLabel: string;
  category: Exclude<OnlineMusicCategory, 'all'>;
  moodTags: string;
  instruments: string;
  license: string;
  popular?: boolean;
}

export interface RawIncompetechPiece {
  title?: string;
  filename?: string;
  length?: string;
  instruments?: string;
  feel?: string;
  description?: string;
  bpm?: string;
}

export const ONLINE_MUSIC_CATEGORIES: Array<{
  id: OnlineMusicCategory;
  label: string;
}> = [
  {id: 'all', label: 'Popüler Seçki'},
  {id: 'piano', label: 'Viral Piyano'},
  {id: 'cinematic', label: 'Sinematik & Derin'},
  {id: 'synth', label: 'Darkwave & Synth'},
  {id: 'lofi', label: 'Lo-Fi & Akustik'},
  {id: 'noir', label: 'Gece Caz & Noir'},
  {id: 'ambient', label: 'Doğu & Ambient'},
];

/**
 * Curated popular royalty-free (CC-BY 4.0) studio recordings frequently used in
 * viral philosophy, psychology, and reflective Reels/Shorts.
 * All filenames are verified directly against incompetech.com/music/royalty-free/pieces.json.
 */
export const CURATED_POPULAR_ONLINE_TRACKS: OnlineMusicTrack[] = [
  {
    id: 'inc-heartbreaking',
    title: 'Heartbreaking',
    subtitle: 'Viral Hüzünlü Solo Piyano',
    artist: 'Kevin MacLeod',
    filename: 'Heartbreaking.mp3',
    proxyUrl: '/api/audio-proxy?file=Heartbreaking.mp3',
    durationLabel: '01:36',
    category: 'piano',
    moodTags: 'Melankolik, Duygusal, Sakin',
    instruments: 'Solo Piyano',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-bittersweet',
    title: 'Bittersweet',
    subtitle: 'Çello, Piyano & Koro (Derin Felsefe)',
    artist: 'Kevin MacLeod',
    filename: 'Bittersweet.mp3',
    proxyUrl: '/api/audio-proxy?file=Bittersweet.mp3',
    durationLabel: '03:22',
    category: 'cinematic',
    moodTags: 'Hüzünlü, Sinematik, Derin',
    instruments: 'Çello, Piyano, Koro',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-chill-wave',
    title: 'Chill Wave',
    subtitle: 'Retro Synthwave & Nostaljik Bas',
    artist: 'Kevin MacLeod',
    filename: 'Chill Wave.mp3',
    proxyUrl: '/api/audio-proxy?file=Chill%20Wave.mp3',
    durationLabel: '04:00',
    category: 'synth',
    moodTags: 'Nostaljik, Retro, Gece',
    instruments: 'Analog Synth, Bas, Davul, Gitar',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-dark-fog',
    title: 'Dark Fog',
    subtitle: 'Karanlık Darkwave & Derin Perküsyon',
    artist: 'Kevin MacLeod',
    filename: 'Dark Fog.mp3',
    proxyUrl: '/api/audio-proxy?file=Dark%20Fog.mp3',
    durationLabel: '03:59',
    category: 'synth',
    moodTags: 'Karanlık, Yoğun, Kasvetli',
    instruments: 'Synth, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-rains-will-fall',
    title: 'Rains Will Fall',
    subtitle: 'Dramatik Piyano & Yaylı Yükselişi',
    artist: 'Kevin MacLeod',
    filename: 'Rains Will Fall.mp3',
    proxyUrl: '/api/audio-proxy?file=Rains%20Will%20Fall.mp3',
    durationLabel: '03:42',
    category: 'cinematic',
    moodTags: 'Outro Yükselişi, Duygusal',
    instruments: 'Piyano, Yaylılar, Davul',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-past-sadness',
    title: 'Past Sadness',
    subtitle: 'Lo-Fi Elektrik Piyano & Yumuşak Ritim',
    artist: 'Kevin MacLeod',
    filename: 'Past Sadness.mp3',
    proxyUrl: '/api/audio-proxy?file=Past%20Sadness.mp3',
    durationLabel: '03:33',
    category: 'lofi',
    moodTags: 'Lo-Fi, Sakin, Düşündürücü',
    instruments: 'Elektrik Piyano, Bas, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-night-docks-sax',
    title: 'Night on the Docks',
    subtitle: 'Gece Cazı, Saksafon & Elektrik Piyano',
    artist: 'Kevin MacLeod',
    filename: 'Night on the Docks - Sax.mp3',
    proxyUrl: '/api/audio-proxy?file=Night%20on%20the%20Docks%20-%20Sax.mp3',
    durationLabel: '02:54',
    category: 'noir',
    moodTags: 'Noir, Şehir Gecesi, Hüzünlü',
    instruments: 'Tenor Saksafon, Elektrik Piyano',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-floating-cities',
    title: 'Floating Cities',
    subtitle: 'Interstellar Esintili Uzay & Ambient',
    artist: 'Kevin MacLeod',
    filename: 'Floating Cities.mp3',
    proxyUrl: '/api/audio-proxy?file=Floating%20Cities.mp3',
    durationLabel: '03:04',
    category: 'ambient',
    moodTags: 'Mistik, Uzay, Derin Düşünce',
    instruments: 'Ambient Synth, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-eastern-thought',
    title: 'Eastern Thought',
    subtitle: 'Doğu Bilgeliği & Mistik Yaylılar',
    artist: 'Kevin MacLeod',
    filename: 'Eastern Thought.mp3',
    proxyUrl: '/api/audio-proxy?file=Eastern%20Thought.mp3',
    durationLabel: '04:22',
    category: 'ambient',
    moodTags: 'Doğu, Zen, Meditatif',
    instruments: 'Yaylılar, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-neon-laser-horizon',
    title: 'Neon Laser Horizon',
    subtitle: '80’ler Retro Synthwave & Analog Akış',
    artist: 'Kevin MacLeod',
    filename: 'Neon Laser Horizon.mp3',
    proxyUrl: '/api/audio-proxy?file=Neon%20Laser%20Horizon.mp3',
    durationLabel: '02:59',
    category: 'synth',
    moodTags: '80’ler, Synthwave, Ritmik',
    instruments: 'Analog Synth',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-sovereign-quarter',
    title: 'Sovereign Quarter',
    subtitle: 'Karanlık & Ağırbaşlı Solo Piyano',
    artist: 'Kevin MacLeod',
    filename: 'Sovereign Quarter.mp3',
    proxyUrl: '/api/audio-proxy?file=Sovereign%20Quarter.mp3',
    durationLabel: '04:51',
    category: 'piano',
    moodTags: 'Stoacı, Karanlık, Sakin',
    instruments: 'Solo Piyano',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-midnight-tale',
    title: 'Midnight Tale',
    subtitle: 'Gece Yarısı Akustik Gitar & Hikâye',
    artist: 'Kevin MacLeod',
    filename: 'Midnight Tale.mp3',
    proxyUrl: '/api/audio-proxy?file=Midnight%20Tale.mp3',
    durationLabel: '02:42',
    category: 'lofi',
    moodTags: 'Samimi, Akustik, Sıcak',
    instruments: 'Gitar, Lavta',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
];

/**
 * Validates that a requested audio filename is strictly a safe single MP3 filename
 * with no path traversal, slashes, query chars, or control characters.
 */
export function isValidOnlineMusicFilename(filename: string): boolean {
  if (!filename || filename.length > 140) return false;
  if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return false;
  }
  if (/[\x00-\x1f\x7f?#%<>]/.test(filename)) return false;
  return /^[A-Za-z0-9 _.,'()&+-]+\.mp3$/i.test(filename);
}

export function classifyPieceCategory(
  piece: RawIncompetechPiece,
): Exclude<OnlineMusicCategory, 'all'> {
  const hay = `${piece.title ?? ''} ${piece.feel ?? ''} ${piece.instruments ?? ''} ${piece.description ?? ''}`.toLowerCase();
  if (/(sax|jazz|noir|bossa|bass walker|midnight|lounge)/.test(hay)) return 'noir';
  if (/(synth|electronic|retro|neon|cyber|techno|wave|laser)/.test(hay)) return 'synth';
  if (/(cello|violin|orchestra|choir|epic|dramatic|cinematic|strings)/.test(hay)) {
    return 'cinematic';
  }
  if (/(eastern|zen|ambient|mystic|drone|meditat|flute|space|ether)/.test(hay)) {
    return 'ambient';
  }
  if (/(guitar|lute|acoustic|groove|relaxed|chill|lo-fi|lofi)/.test(hay)) {
    return 'lofi';
  }
  return 'piano';
}

export function formatShortDuration(rawLength?: string): string {
  const clean = String(rawLength ?? '').trim();
  const match = clean.match(/^00:(\d{2}:\d{2})$/);
  if (match) return match[1];
  return clean || '03:00';
}

export function searchOnlineMusicCatalog(params: {
  rawPieces: RawIncompetechPiece[];
  query?: string;
  category?: OnlineMusicCategory;
  limit?: number;
}): OnlineMusicTrack[] {
  const q = (params.query ?? '').trim().toLowerCase();
  const cat = params.category ?? 'all';
  const limit = Math.max(1, Math.min(24, params.limit ?? 12));

  // If no search query, prioritize curated viral tracks first
  if (!q) {
    const curatedMatches =
      cat === 'all'
        ? CURATED_POPULAR_ONLINE_TRACKS
        : CURATED_POPULAR_ONLINE_TRACKS.filter((t) => t.category === cat);
    if (curatedMatches.length >= limit || params.rawPieces.length === 0) {
      return curatedMatches.slice(0, limit);
    }

    const usedFilenames = new Set(curatedMatches.map((t) => t.filename.toLowerCase()));
    const extra: OnlineMusicTrack[] = [];
    for (const piece of params.rawPieces) {
      const fn = String(piece.filename ?? '').trim();
      if (!isValidOnlineMusicFilename(fn)) continue;
      if (usedFilenames.has(fn.toLowerCase())) continue;
      const pieceCat = classifyPieceCategory(piece);
      if (cat !== 'all' && pieceCat !== cat) continue;
      // Avoid ultra-long 30min ambient loops in quick Reels picks
      if ((piece.length ?? '').startsWith('00:3') || (piece.length ?? '').startsWith('00:4')) {
        continue;
      }
      usedFilenames.add(fn.toLowerCase());
      extra.push({
        id: `inc-${fn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: String(piece.title ?? fn.replace(/\.mp3$/i, '')).trim(),
        subtitle: String(piece.feel || piece.instruments || 'Telifsiz Stüdyo Kaydı').trim(),
        artist: 'Kevin MacLeod',
        filename: fn,
        proxyUrl: `/api/audio-proxy?file=${encodeURIComponent(fn)}`,
        durationLabel: formatShortDuration(piece.length),
        category: pieceCat,
        moodTags: String(piece.feel ?? 'Atmosferik').trim(),
        instruments: String(piece.instruments ?? 'Enstrümantal').trim(),
        license: 'CC-BY 4.0 (Telifsiz)',
      });
      if (curatedMatches.length + extra.length >= limit) break;
    }
    return [...curatedMatches, ...extra].slice(0, limit);
  }

  // With a search query, match curated first then the full 1,400+ online library
  const tokens = q.split(/\s+/).filter(Boolean);
  const trSynonyms: Record<string, string[]> = {
    piyano: ['piano'],
    hüzün: ['sad', 'somber', 'heartbreaking', 'melanchol'],
    hüzünlü: ['sad', 'somber', 'heartbreaking'],
    karanlık: ['dark', 'fog', 'eerie', 'somber'],
    sinematik: ['cinematic', 'strings', 'cello', 'epic', 'dramatic'],
    yağmur: ['rain', 'calm', 'piano'],
    caz: ['jazz', 'sax', 'noir', 'docks'],
    gitar: ['guitar', 'acoustic'],
    doğu: ['eastern', 'zen', 'mystic'],
    gece: ['night', 'midnight', 'dark', 'noir'],
    sakin: ['calming', 'relaxed', 'quiet'],
    çello: ['cello', 'strings'],
  };

  const expandedGroups = tokens.map((tok) => [tok, ...(trSynonyms[tok] ?? [])]);

  const matchesText = (hay: string) =>
    expandedGroups.every((group) => group.some((word) => hay.includes(word)));

  const results: OnlineMusicTrack[] = [];
  const seen = new Set<string>();

  for (const t of CURATED_POPULAR_ONLINE_TRACKS) {
    if (cat !== 'all' && t.category !== cat) continue;
    const hay = `${t.title} ${t.subtitle} ${t.moodTags} ${t.instruments}`.toLowerCase();
    if (matchesText(hay)) {
      results.push(t);
      seen.add(t.filename.toLowerCase());
    }
  }

  for (const piece of params.rawPieces) {
    if (results.length >= limit) break;
    const fn = String(piece.filename ?? '').trim();
    if (!isValidOnlineMusicFilename(fn) || seen.has(fn.toLowerCase())) continue;
    const pieceCat = classifyPieceCategory(piece);
    if (cat !== 'all' && pieceCat !== cat) continue;
    const hay = `${piece.title ?? ''} ${piece.feel ?? ''} ${piece.instruments ?? ''} ${piece.description ?? ''}`.toLowerCase();
    if (matchesText(hay)) {
      seen.add(fn.toLowerCase());
      results.push({
        id: `inc-${fn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: String(piece.title ?? fn.replace(/\.mp3$/i, '')).trim(),
        subtitle: String(piece.feel || piece.instruments || 'Telifsiz Stüdyo Kaydı').trim(),
        artist: 'Kevin MacLeod',
        filename: fn,
        proxyUrl: `/api/audio-proxy?file=${encodeURIComponent(fn)}`,
        durationLabel: formatShortDuration(piece.length),
        category: pieceCat,
        moodTags: String(piece.feel ?? 'Atmosferik').trim(),
        instruments: String(piece.instruments ?? 'Enstrümantal').trim(),
        license: 'CC-BY 4.0 (Telifsiz)',
      });
    }
  }

  return results.slice(0, limit);
}
