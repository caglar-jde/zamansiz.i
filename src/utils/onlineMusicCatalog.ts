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
  {id: 'piano', label: 'Ritmik Piyano'},
  {id: 'cinematic', label: 'Sinematik Gerilim'},
  {id: 'synth', label: 'Darkwave & Synth'},
  {id: 'lofi', label: 'Hüzünlü Groove'},
  {id: 'noir', label: 'Gece Groove & Noir'},
  {id: 'ambient', label: 'Mistik Ritim'},
];

/**
 * Curated popular royalty-free (CC-BY 4.0) studio recordings for philosophy,
 * psychology and melancholic Reels: every pick has a steady beat (Jakuzi-style
 * drive), none are slow/sleepy ambient beds. Picked by measured beat strength.
 * All filenames are verified directly against incompetech.com/music/royalty-free/pieces.json.
 */
export const CURATED_POPULAR_ONLINE_TRACKS: OnlineMusicTrack[] = [
  {
    id: 'inc-chase-pulse',
    title: 'Chase Pulse',
    subtitle: 'Coldwave Nabız · Jakuzi Temposu · 135 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Chase Pulse.mp3',
    proxyUrl: '/api/audio-proxy?file=Chase%20Pulse.mp3',
    durationLabel: '01:57',
    category: 'synth',
    moodTags: 'Karanlık, Sürükleyici, Gerilimli',
    instruments: 'Synth Bas & Arpej',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-one-sly-move',
    title: 'One Sly Move',
    subtitle: 'Hüzünlü Groove · Elektrik Piyano & Davul · 95 BPM',
    artist: 'Kevin MacLeod',
    filename: 'One Sly Move.mp3',
    proxyUrl: '/api/audio-proxy?file=One%20Sly%20Move.mp3',
    durationLabel: '02:42',
    category: 'lofi',
    moodTags: 'Melankolik, Ritimli, Gizemli',
    instruments: 'Elektrik Piyano, Davul, Synth, Gitar',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-iron-horse',
    title: 'Iron Horse',
    subtitle: 'Durmayan Karanlık Piyano Vuruşu · 111 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Iron Horse.mp3',
    proxyUrl: '/api/audio-proxy?file=Iron%20Horse.mp3',
    durationLabel: '01:40',
    category: 'piano',
    moodTags: 'Karanlık, Sürükleyici, Yoğun',
    instruments: 'Ritmik Piyano',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-ethernight-club',
    title: 'Ethernight Club',
    subtitle: 'Gece Kulübü Darkwave · Marimba Nabzı · 117 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Ethernight Club.mp3',
    proxyUrl: '/api/audio-proxy?file=Ethernight%20Club.mp3',
    durationLabel: '05:06',
    category: 'synth',
    moodTags: 'Gizemli, Sürükleyici, Hipnotik',
    instruments: 'Synth, Marimba, Çan, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-thinking-out-loud',
    title: 'Thinking Out Loud',
    subtitle: 'Piyano Loop & Elektronik Beat · 124 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Thinking Out Loud.mp3',
    proxyUrl: '/api/audio-proxy?file=Thinking%20Out%20Loud.mp3',
    durationLabel: '04:45',
    category: 'synth',
    moodTags: 'Karanlık, Düşündürücü, Ritimli',
    instruments: 'Piyano Loop, Elektronik Davul',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-thats-a-wrap',
    title: 'That\'s a Wrap',
    subtitle: 'Synth Bas & Kuru Davul · 124 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Thats a Wrap.mp3',
    proxyUrl: '/api/audio-proxy?file=Thats%20a%20Wrap.mp3',
    durationLabel: '01:52',
    category: 'synth',
    moodTags: 'Karanlık, Groove, Minimal',
    instruments: 'Synth, Bas, Davul',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-rising-tide-faster-',
    title: 'Rising Tide (faster)',
    subtitle: 'Yükselen Gerilim · Synth & Perküsyon · 122 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Rising Tide (faster).mp3',
    proxyUrl: '/api/audio-proxy?file=Rising%20Tide%20(faster).mp3',
    durationLabel: '04:01',
    category: 'cinematic',
    moodTags: 'Gizemli, Yükselen, Sürükleyici',
    instruments: 'Synth, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-griphop',
    title: 'Griphop',
    subtitle: 'Ağır Hip-Hop Beat & Dev Yaylılar · 90 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Griphop.mp3',
    proxyUrl: '/api/audio-proxy?file=Griphop.mp3',
    durationLabel: '03:27',
    category: 'cinematic',
    moodTags: 'Karanlık, Sert, Dramatik',
    instruments: 'Davul, Synth, Yaylılar',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-dark-fog',
    title: 'Dark Fog',
    subtitle: 'Karanlık Darkwave & Derin Perküsyon · 71 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Dark Fog.mp3',
    proxyUrl: '/api/audio-proxy?file=Dark%20Fog.mp3',
    durationLabel: '03:59',
    category: 'synth',
    moodTags: 'Karanlık, Yoğun, Hüzünlü',
    instruments: 'Synth, Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-double-drift',
    title: 'Double Drift',
    subtitle: 'Yankılı Gitar & Konga Groove · 90 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Double Drift.mp3',
    proxyUrl: '/api/audio-proxy?file=Double%20Drift.mp3',
    durationLabel: '04:08',
    category: 'lofi',
    moodTags: 'Karanlık ama Sıcak, Melankolik',
    instruments: 'Gitar, Bas, Konga, Synth',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-on-the-ground',
    title: 'On the Ground',
    subtitle: 'Gece Groove · Bas & Elektrik Piyano · 106 BPM',
    artist: 'Kevin MacLeod',
    filename: 'On the Ground.mp3',
    proxyUrl: '/api/audio-proxy?file=On%20the%20Ground.mp3',
    durationLabel: '02:39',
    category: 'noir',
    moodTags: 'Gizemli, Ritimli, Noir',
    instruments: 'Bas, Elektrik Piyano, Davul',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-tikopia',
    title: 'Tikopia',
    subtitle: 'Kabile Davulları · Ritüel Nabız · 133 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Tikopia.mp3',
    proxyUrl: '/api/audio-proxy?file=Tikopia.mp3',
    durationLabel: '03:48',
    category: 'ambient',
    moodTags: 'Karanlık, Sürükleyici, İlkel',
    instruments: 'Perküsyon',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-artifact',
    title: 'Artifact',
    subtitle: 'Mistik Marimba, Kalimba & Koro · 116 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Artifact.mp3',
    proxyUrl: '/api/audio-proxy?file=Artifact.mp3',
    durationLabel: '03:31',
    category: 'ambient',
    moodTags: 'Gizemli, Mistik, Groove',
    instruments: 'Perküsyon, Marimba, Kalimba, Koro',
    license: 'CC-BY 4.0 (Telifsiz)',
    popular: true,
  },
  {
    id: 'inc-babylon',
    title: 'Babylon',
    subtitle: 'Dub Bas & Yankılı Davullar · 104 BPM',
    artist: 'Kevin MacLeod',
    filename: 'Babylon.mp3',
    proxyUrl: '/api/audio-proxy?file=Babylon.mp3',
    durationLabel: '04:15',
    category: 'noir',
    moodTags: 'Karanlık, Gizemli, Hipnotik',
    instruments: 'Bas, Davul, Yankı',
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

/**
 * True for pieces with a driving/grooving beat and a dark or reflective mood,
 * so default browsing never offers sleepy, comic or bright party tracks.
 */
export function isRhythmicMelancholicPiece(piece: RawIncompetechPiece): boolean {
  const feels = String(piece.feel ?? '')
    .split(',')
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  const has = (f: string) => feels.includes(f);
  if (!has('driving') && !has('grooving')) return false;
  // sleepy (calming/relaxed), comic/party, horror, and metal/trailer action are all off-tone
  const offTone = ['calming', 'relaxed', 'humorous', 'bright', 'bouncy', 'uplifting', 'eerie', 'unnerving', 'aggressive', 'action', 'epic'];
  if (offTone.some(has)) {
    return false;
  }
  return has('dark') || has('somber') || has('mysterious') || has('mystical') || has('intense');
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
  if (/(piano|rhodes)/.test(hay)) return 'piano';
  if (/(eastern|zen|ambient|mystic|drone|meditat|flute|space|ether|percussion|tribal|marimba|taiko|tongue drum)/.test(hay)) {
    return 'ambient';
  }
  if (/(guitar|lute|acoustic|groove|relaxed|chill|lo-fi|lofi)/.test(hay)) {
    return 'lofi';
  }
  return 'cinematic';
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

    // Skip every curated pick, so a track never shows up under two tabs
    const usedFilenames = new Set(
      CURATED_POPULAR_ONLINE_TRACKS.map((t) => t.filename.toLowerCase()),
    );
    const extra: OnlineMusicTrack[] = [];
    for (const piece of params.rawPieces) {
      const fn = String(piece.filename ?? '').trim();
      if (!isValidOnlineMusicFilename(fn)) continue;
      if (usedFilenames.has(fn.toLowerCase())) continue;
      if (!isRhythmicMelancholicPiece(piece)) continue;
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
    ritim: ['driving', 'grooving', 'beat', 'ritim', 'nabız'],
    ritimli: ['driving', 'grooving', 'beat', 'ritim'],
    darkwave: ['darkwave', 'coldwave', 'synth'],
    davul: ['drum', 'davul', 'percussion'],
    gerilim: ['suspense', 'gerilim', 'intense', 'tension'],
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
