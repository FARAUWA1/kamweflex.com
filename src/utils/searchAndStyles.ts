import { useEffect, useState } from 'react';
import { BRAND_LOGO_URL } from '../firebase';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { extractItemEpochMs } from '../context/PlatformContext';
import { Track, UserPublicProfile } from '../types';

/**
 * Generic React debounce hook for smooth real-time search suggestions & filtering.
 */
export function useDebouncedValue<T>(value: T, delayMs = 220): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    // Clear immediately when reset to empty string for instant UX
    if (typeof value === 'string' && value.trim() === '') {
      setDebounced(value);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Safely extracts the actual numeric rating score of a music track stored in the database:
 * - Checks `rating` or `averageRating` (numeric 0 - 5 or 0 - 10)
 * - If not explicitly set, safely uses the track's canonical chart ranking (`rank`),
 *   where rank #1 is the highest rating
 * - Handles missing/null/undefined ratings safely without errors (evaluating to 0)
 * - Does NOT use download counts, stream counts, or upload dates as substitutes for ratings
 */
export function getTrackRating(track: Track): number {
  if (!track) return 0;
  const t = track as Track & { rating?: unknown; averageRating?: unknown };

  // 1. Explicit rating / averageRating stored on the track document
  const rawRating = Number(t.rating ?? t.averageRating);
  if (Number.isFinite(rawRating) && rawRating > 0) {
    return rawRating;
  }

  // 2. Safe fallback when explicit rating is absent:
  // If rank is set (#1, #2, #3...), map to rating scale: Rank #1 = highest rating
  if (typeof track.rank === 'number' && Number.isFinite(track.rank) && track.rank > 0) {
    return Math.max(0.1, 100000 - track.rank);
  }

  return 0;
}

/**
 * Dedicated Rating Comparator:
 * Sorts music tracks by their actual rating from highest to lowest.
 * Ties are broken deterministically by ratingCount, featured status, rank, and unique track ID.
 */
export function compareTracksByRating(a: Track, b: Track): number {
  const ratingA = getTrackRating(a);
  const ratingB = getTrackRating(b);

  // 1. Sort by actual rating, from highest to lowest
  if (ratingB !== ratingA) {
    return ratingB - ratingA;
  }

  // 2. If ratings are identical and ratingCount exists, higher rating count wins
  const aRec = a as Track & { ratingCount?: unknown };
  const bRec = b as Track & { ratingCount?: unknown };
  const countA = Number(aRec.ratingCount) || 0;
  const countB = Number(bRec.ratingCount) || 0;
  if (countB !== countA) {
    return countB - countA;
  }

  // 3. Featured flag as positive editorial indicator
  if (Boolean(b.featured) !== Boolean(a.featured)) {
    return b.featured ? 1 : -1;
  }

  // 4. Rank ascending (#1 before #2)
  const rankA = typeof a.rank === 'number' && a.rank > 0 ? a.rank : 999999;
  const rankB = typeof b.rank === 'number' && b.rank > 0 ? b.rank : 999999;
  if (rankA !== rankB) {
    return rankA - rankB;
  }

  // 5. Deterministic unique track ID tie-breaker (never crashes, prevents arbitrary ordering)
  return a.id.localeCompare(b.id);
}

/**
 * Official Kamweflex Website Rating & Ranking Comparator for both Music & Video releases:
 * 1. Explicit numeric rating (`rating` / `averageRating` > 0) descending, if present on document
 * 2. Listener rating & engagement score (`streams + downloads * 3 + kmCoinsEarned * 2 + likes * 4`) descending
 * 3. Featured status (`featured === true`)
 * 4. Explicit chart rank (`rank > 0`) ascending (#1, #2, #3...)
 * 5. Real artist/creator uploads ahead of starter editorial catalog on equal engagement
 * 6. Upload recency descending, then deterministic title & ID tie-breaker
 */
export function compareByWebsiteRanking(a: Track, b: Track): number {
  const aRec = a as Track & {
    rating?: number;
    averageRating?: number;
    ratingCount?: number;
    likes?: number;
    favoritesCount?: number;
  };
  const bRec = b as Track & {
    rating?: number;
    averageRating?: number;
    ratingCount?: number;
    likes?: number;
    favoritesCount?: number;
  };

  const aRatingRaw = Number(aRec.averageRating ?? aRec.rating ?? 0);
  const bRatingRaw = Number(bRec.averageRating ?? bRec.rating ?? 0);
  const aRating = Number.isFinite(aRatingRaw) && aRatingRaw > 0 ? aRatingRaw : 0;
  const bRating = Number.isFinite(bRatingRaw) && bRatingRaw > 0 ? bRatingRaw : 0;
  if (bRating !== aRating) return bRating - aRating;

  const aRatingCount = Number(aRec.ratingCount ?? 0) || 0;
  const bRatingCount = Number(bRec.ratingCount ?? 0) || 0;
  if (aRating > 0 && bRatingCount !== aRatingCount) return bRatingCount - aRatingCount;

  const aLikes = Number(aRec.likes ?? aRec.favoritesCount ?? 0) || 0;
  const bLikes = Number(bRec.likes ?? bRec.favoritesCount ?? 0) || 0;
  const aScore =
    (a.streams || 0) + (a.downloads || 0) * 3 + (a.kmCoinsEarned || 0) * 2 + aLikes * 4;
  const bScore =
    (b.streams || 0) + (b.downloads || 0) * 3 + (b.kmCoinsEarned || 0) * 2 + bLikes * 4;
  if (bScore !== aScore) return bScore - aScore;

  if (Boolean(b.featured) !== Boolean(a.featured)) {
    return b.featured ? 1 : -1;
  }

  const aRank = typeof a.rank === 'number' && a.rank > 0 ? a.rank : Number.POSITIVE_INFINITY;
  const bRank = typeof b.rank === 'number' && b.rank > 0 ? b.rank : Number.POSITIVE_INFINITY;
  if (aRank !== bRank) return aRank - bRank;

  const aReal = a.id.startsWith('seed-') || (a.uploaderId || '').startsWith('editorial-') ? 0 : 1;
  const bReal = b.id.startsWith('seed-') || (b.uploaderId || '').startsWith('editorial-') ? 0 : 1;
  if (bReal !== aReal) return bReal - aReal;

  const epochDiff = extractItemEpochMs(b) - extractItemEpochMs(a);
  if (epochDiff !== 0) return epochDiff;

  const titleCmp = (a.title || '').localeCompare(b.title || '');
  if (titleCmp !== 0) return titleCmp;

  return a.id.localeCompare(b.id);
}

export function matchesMusicStyleSection(item: Track, styleId: string, styleLabel: string): boolean {
  const g = (item.genre || '').trim().toLowerCase();
  const sId = styleId.trim().toLowerCase();
  const sLabel = styleLabel.trim().toLowerCase();
  if (!g) return false;
  if (g === sId || g === sLabel) return true;
  if (sId.includes('michika')) return g.includes('michika');
  if (sId === 'traditional music' || sLabel === 'traditional music') {
    if (g.includes('traditional') || g.includes('cultural') || g.includes('folk')) return true;
    const traditionalSubgenres = MUSIC_STYLES_LIST
      .filter((style) => style.id.toLowerCase().includes('traditional') && style.id.toLowerCase() !== 'traditional music')
      .map((style) => style.id.toLowerCase().replace(/\\s+traditional(?:\\s+music)?$/, '').trim())
      .filter(Boolean);
    return traditionalSubgenres.some((subgenre) => g === subgenre || g.startsWith(subgenre + ' '));
  }
  if (sId.includes('hit music') || sId.includes('naija')) {
    return g.includes('hit music') || g.includes('naija') || g === 'hits';
  }
  if (sId.includes('afro-pop') || sId.includes('afropop')) {
    return g.includes('afro-pop') || g.includes('afropop');
  }
  if (sId.includes('afro-soul') || sId.includes('afrosoul')) {
    return g.includes('afro-soul') || g.includes('afrosoul');
  }
  if (sId.includes('afrobeats') && g.includes('afrobeat')) return true;
  if (sId.includes('amapiano') && g.includes('amapiano')) return true;
  if (sId.includes('gospel') && g.includes('gospel')) return true;
  if (sId.includes('highlife') && g.includes('highlife')) return true;
  if (sId.includes('fuji') && g.includes('fuji')) return true;
  if (sId.includes('juju') && g.includes('juju')) return true;
  if (sId.includes('apala') && g.includes('apala')) return true;
  if (sId.includes('drill') && g.includes('drill')) return true;
  if (sId.includes('trap') && g.includes('trap')) return true;
  if (sId.includes('reggae') || sId.includes('dancehall')) {
    return g.includes('reggae') || g.includes('dancehall');
  }
  if (sId.includes('jazz') && g.includes('jazz')) return true;
  if (sId.includes('acoustic') && g.includes('acoustic')) return true;
  if (sId.includes('electronic') || sId.includes('edm')) {
    return g.includes('electronic') || g.includes('edm');
  }
  if (sId.includes('spoken word') && (g.includes('spoken') || g.includes('poetry'))) return true;
  if (
    sId.includes('hip-hop') &&
    (g.includes('hip-hop') || g.includes('hip hop') || g.includes('rap'))
  ) {
    return true;
  }
  if (sId.includes('street') && g.includes('street')) return true;
  if ((sId.includes('r&b') || sId.includes('soul')) && (g.includes('r&b') || g.includes('soul'))) {
    return true;
  }
  if (sId.includes('mixtape') && (g.includes('mixtape') || g.includes('dj'))) return true;
  if (sId.includes('instrumental') && (g.includes('instrumental') || g.includes('beat'))) {
    return true;
  }
  return false;
}

export function getStyleIconForLabel(label: string): string {
  const found = MUSIC_STYLES_LIST.find(
    (s) => s.id.toLowerCase() === label.toLowerCase() || s.label.toLowerCase() === label.toLowerCase()
  );
  if (found) return found.icon;
  const lower = label.toLowerCase();
  if (lower.includes('gospel')) return '🙏';
  if (lower.includes('amapiano')) return '🇿🇦';
  if (lower.includes('afro-soul')) return '🌿';
  if (lower.includes('afro-pop') || lower.includes('afropop')) return '✨';
  if (lower.includes('afro')) return '🥁';
  if (lower.includes('drill')) return '🔊';
  if (lower.includes('trap')) return '🎧';
  if (lower.includes('hip') || lower.includes('rap')) return '🎤';
  if (lower.includes('beat') || lower.includes('instrumental')) return '🎹';
  if (lower.includes('electronic') || lower.includes('edm')) return '🎛️';
  if (lower.includes('dj') || lower.includes('mix')) return '🎧';
  if (lower.includes('r&b') || lower.includes('soul') || lower.includes('jazz')) return '🎷';
  if (lower.includes('acoustic') || lower.includes('juju') || lower.includes('apala')) return '🎸';
  if (lower.includes('highlife')) return '🎺';
  if (lower.includes('michika')) return '🏆';
  if (lower.includes('traditional') || lower.includes('folk') || lower.includes('fuji')) {
    return '🪕';
  }
  if (lower.includes('reggae') || lower.includes('dancehall')) return '🌴';
  if (lower.includes('spoken')) return '🎙️';
  return '🎵';
}

export interface PopulatedStyleSection {
  id: string;
  label: string;
  icon: string;
  items: Track[];
}

/**
 * Computes all style sections that ACTUALLY have published content (`items.length > 0`).
 * - Hides any predefined style that currently has 0 items.
 * - Automatically surfaces any custom/new style whose genre has content, even if it was not
 *   originally in `MUSIC_STYLES_LIST`.
 */
export function computePopulatedStyleSections(catalogTracks: Track[]): PopulatedStyleSection[] {
  const visible = catalogTracks.filter(
    (t) => t.status === 'approved' || t.status === 'suspended'
  );

  const assignedIds = new Set<string>();
  const builtInSections: PopulatedStyleSection[] = [];

  for (const style of MUSIC_STYLES_LIST) {
    if (style.id === 'All') continue;

    // "Hit Music" (renamed from Naija Hits) automatically surfaces trending platform tracks
    // without stealing tracks from their primary genre sections (Afrobeats, Amapiano, Gospel, etc.).
    if (style.id === 'Hit Music' || style.id === 'Naija Hits') {
      const trendingPool = [...visible]
        .filter((item) => item.status === 'approved' && (item.mediaType || 'audio') !== 'video')
        .sort(compareByWebsiteRanking);
      const legacyTagged = visible
        .filter((item) => matchesMusicStyleSection(item, style.id, style.label))
        .sort(compareByWebsiteRanking);

      const mergedHitMusic: Track[] = [];
      const seenHitIds = new Set<string>();
      for (const candidate of [...trendingPool, ...legacyTagged]) {
        if (!candidate?.id || seenHitIds.has(candidate.id)) continue;
        seenHitIds.add(candidate.id);
        mergedHitMusic.push(candidate);
      }

      if (mergedHitMusic.length > 0) {
        builtInSections.push({
          id: style.id,
          label: style.label,
          icon: style.icon,
          items: mergedHitMusic,
        });
      }
      continue;
    }

    const items = visible
      .filter((item) => matchesMusicStyleSection(item, style.id, style.label))
      .sort(compareByWebsiteRanking);

    if (items.length > 0) {
      items.forEach((it) => assignedIds.add(it.id));
      builtInSections.push({
        id: style.id,
        label: style.label,
        icon: style.icon,
        items,
      });
    }
  }

  // Group any remaining tracks with custom/unlisted genres into their own dedicated style sections
  const dynamicGroups = new Map<string, { label: string; items: Track[] }>();
  for (const item of visible) {
    if (assignedIds.has(item.id)) continue;
    const rawGenre = (item.genre || '').trim() || 'Featured Singles';
    const key = rawGenre.toLowerCase();
    const existing = dynamicGroups.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      dynamicGroups.set(key, {
        label: rawGenre,
        items: [item],
      });
    }
  }

  const dynamicSections: PopulatedStyleSection[] = Array.from(dynamicGroups.values())
    .map((grp) => ({
      id: grp.label,
      label: grp.label,
      icon: getStyleIconForLabel(grp.label),
      items: grp.items.sort(compareByWebsiteRanking),
    }))
    .filter((sec) => sec.items.length > 0);

  return [...builtInSections, ...dynamicSections];
}

function normalizeSearchText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s&'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fast bounded 1-edit-distance check for typo tolerance on tokens >= 4 chars.
 */
function isWithinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > 1) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < lenA && j < lenB) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (lenA > lenB) i += 1;
      else if (lenB > lenA) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < lenA || j < lenB) edits += 1;
  return edits <= 1;
}

function hasWordPrefixOrFuzzy(fieldWords: string[], token: string): 'exact' | 'prefix' | 'fuzzy' | null {
  for (const w of fieldWords) {
    if (w === token) return 'exact';
  }
  for (const w of fieldWords) {
    if (w.startsWith(token)) return 'prefix';
  }
  if (token.length >= 4) {
    for (const w of fieldWords) {
      if (w.length >= 4 && isWithinOneEdit(w, token)) return 'fuzzy';
    }
  }
  return null;
}

/**
 * Multi-signal relevance score for Track & Artist queries.
 * Returns 0 when the track is not relevant to the query.
 */
export function scoreTrackSearchRelevance(track: Track, rawQuery: string): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 1;

  const title = normalizeSearchText(track.title);
  const artist = normalizeSearchText(track.artistName);
  const feat = normalizeSearchText(track.featuring || '');
  const album = normalizeSearchText(track.album || '');
  const genre = normalizeSearchText(track.genre || '');
  const producer = normalizeSearchText(track.producer || '');

  const titleWords = title ? title.split(' ') : [];
  const artistWords = artist ? artist.split(' ') : [];
  const featWords = feat ? feat.split(' ') : [];
  const genreWords = genre ? genre.split(' ') : [];

  let score = 0;

  // 1. Full-phrase matches (highest priority for exact song title or artist name)
  if (title === q) score += 1800;
  else if (title.startsWith(q)) score += 1150;
  else if (title.includes(` ${q}`)) score += 880;
  else if (title.includes(q)) score += 520;

  if (artist === q) score += 1700;
  else if (artist.startsWith(q)) score += 1080;
  else if (artist.includes(` ${q}`)) score += 840;
  else if (artist.includes(q)) score += 500;

  if (feat) {
    if (feat === q) score += 1100;
    else if (feat.startsWith(q)) score += 740;
    else if (feat.includes(q)) score += 420;
  }

  if (genre === q) score += 650;
  else if (genre.startsWith(q)) score += 450;
  else if (genre.includes(q)) score += 260;

  if (album && album.includes(q)) score += 320;
  if (producer && producer.includes(q)) score += 220;

  // 2. Tokenized cross-field matching (handles "artist + track" queries like "davido Timeless" or "burna last")
  const tokens = q.split(' ').filter(Boolean);
  let matchedTokenCount = 0;

  for (const tok of tokens) {
    let tokenBest = 0;

    const titleHit = hasWordPrefixOrFuzzy(titleWords, tok);
    if (titleHit === 'exact') tokenBest = Math.max(tokenBest, 420);
    else if (titleHit === 'prefix') tokenBest = Math.max(tokenBest, 310);
    else if (titleHit === 'fuzzy') tokenBest = Math.max(tokenBest, 170);
    else if (tok.length >= 3 && title.includes(tok)) tokenBest = Math.max(tokenBest, 200);

    const artistHit = hasWordPrefixOrFuzzy(artistWords, tok);
    if (artistHit === 'exact') tokenBest = Math.max(tokenBest, 400);
    else if (artistHit === 'prefix') tokenBest = Math.max(tokenBest, 300);
    else if (artistHit === 'fuzzy') tokenBest = Math.max(tokenBest, 165);
    else if (tok.length >= 3 && artist.includes(tok)) tokenBest = Math.max(tokenBest, 195);

    const featHit = hasWordPrefixOrFuzzy(featWords, tok);
    if (featHit === 'exact') tokenBest = Math.max(tokenBest, 280);
    else if (featHit === 'prefix') tokenBest = Math.max(tokenBest, 210);
    else if (featHit === 'fuzzy') tokenBest = Math.max(tokenBest, 120);

    const genreHit = hasWordPrefixOrFuzzy(genreWords, tok);
    if (genreHit === 'exact') tokenBest = Math.max(tokenBest, 220);
    else if (genreHit === 'prefix') tokenBest = Math.max(tokenBest, 160);

    if (tokenBest > 0) {
      matchedTokenCount += 1;
      score += tokenBest;
    }
  }

  // Require all tokens (for multi-word queries) or strong phrase match to avoid noisy partial hits
  if (tokens.length > 1) {
    if (matchedTokenCount === tokens.length) {
      score += 680; // Strong bonus when both artist & title tokens match!
    } else if (score < 500) {
      return 0;
    }
  }

  if (score <= 0) return 0;

  // Subtle engagement boost so mega-hits win close relevance ties
  const popularityBoost = Math.min(
    180,
    Math.log10(1 + (track.streams || 0) + (track.downloads || 0) * 3) * 32
  );
  const realUploadBoost = track.id.startsWith('seed-') ? 0 : 45;

  return score + popularityBoost + realUploadBoost;
}

export function rankTracksForQuery(tracks: Track[], rawQuery: string): Track[] {
  const q = normalizeSearchText(rawQuery);
  const visible = tracks.filter((t) => t.status === 'approved' || t.status === 'suspended');
  if (!q) {
    return [...visible].sort(compareByWebsiteRanking);
  }

  const scored: Array<{ track: Track; score: number }> = [];
  for (const track of visible) {
    const score = scoreTrackSearchRelevance(track, q);
    if (score > 0) {
      scored.push({ track, score });
    }
  }

  scored.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 15) {
      return b.score - a.score;
    }
    return compareByWebsiteRanking(a.track, b.track);
  });

  return scored.map((entry) => entry.track);
}

export interface ArtistSpotlightEntry {
  key: string;
  artistName: string;
  genre: string;
  avatarUrl: string;
  releaseCount: number;
  totalStreams: number;
  totalDownloads: number;
  verified: boolean;
  matchedProfile: UserPublicProfile | null;
  topTrack: Track | null;
  relevanceScore: number;
}

/**
 * Aggregates catalog & verified artists and either ranks them by search relevance (when query is provided)
 * or by overall platform popularity & engagement (when query is empty).
 */
export function computeRankedArtists(
  tracks: Track[],
  users: UserPublicProfile[],
  rawQuery = ''
): ArtistSpotlightEntry[] {
  const q = normalizeSearchText(rawQuery);
  const qTokens = q ? q.split(' ').filter(Boolean) : [];
  const approvedTracks = tracks.filter((t) => t.status === 'approved');

  const artistMap = new Map<
    string,
    {
      artistName: string;
      genre: string;
      avatarUrl: string;
      tracks: Track[];
      totalStreams: number;
      totalDownloads: number;
      matchedProfile: UserPublicProfile | null;
    }
  >();

  // Index verified/artist user profiles for quick matching
  const profilesByKey = new Map<string, UserPublicProfile>();
  for (const u of users) {
    if (u.status !== 'active') continue;
    const stageKey = normalizeSearchText(u.stageName || '');
    const dispKey = normalizeSearchText(u.displayName || '');
    if (stageKey) profilesByKey.set(stageKey, u);
    if (dispKey && !profilesByKey.has(dispKey)) profilesByKey.set(dispKey, u);
  }

  for (const tr of approvedTracks) {
    const cleanName = (tr.artistName || '').trim();
    if (!cleanName) continue;
    const key = normalizeSearchText(cleanName);
    if (!key) continue;

    const byUid = users.find((u) => u.uid === tr.uploaderId && u.status === 'active') || null;
    const matchedProfile = profilesByKey.get(key) || byUid;

    const existing = artistMap.get(key);
    if (existing) {
      existing.tracks.push(tr);
      existing.totalStreams += tr.streams || 0;
      existing.totalDownloads += tr.downloads || 0;
      if (!existing.matchedProfile && matchedProfile) {
        existing.matchedProfile = matchedProfile;
      }
      if (
        (!existing.avatarUrl || existing.avatarUrl === BRAND_LOGO_URL) &&
        (matchedProfile?.avatarUrl || tr.coverUrl)
      ) {
        existing.avatarUrl = matchedProfile?.avatarUrl || tr.coverUrl || BRAND_LOGO_URL;
      }
    } else {
      artistMap.set(key, {
        artistName: cleanName,
        genre: matchedProfile?.genre || tr.genre || 'Afrobeats',
        avatarUrl: matchedProfile?.avatarUrl || tr.coverUrl || BRAND_LOGO_URL,
        tracks: [tr],
        totalStreams: tr.streams || 0,
        totalDownloads: tr.downloads || 0,
        matchedProfile,
      });
    }
  }

  // Also include verified artists who may not have uploaded their first track yet when searching
  for (const u of users) {
    if (u.status !== 'active' || (!u.artistVerified && u.role !== 'artist')) continue;
    const label = (u.stageName || u.displayName || '').trim();
    const key = normalizeSearchText(label);
    if (!key || artistMap.has(key)) continue;
    artistMap.set(key, {
      artistName: label,
      genre: u.genre || 'Afrobeats',
      avatarUrl: u.avatarUrl || BRAND_LOGO_URL,
      tracks: [],
      totalStreams: 0,
      totalDownloads: 0,
      matchedProfile: u,
    });
  }

  const results: ArtistSpotlightEntry[] = [];

  for (const [key, entry] of artistMap.entries()) {
    const sortedArtistTracks = [...entry.tracks].sort(compareByWebsiteRanking);
    const topTrack = sortedArtistTracks[0] || null;
    const genreNorm = normalizeSearchText(entry.genre);
    const nameWords = key.split(' ').filter(Boolean);

    let relevanceScore = 0;
    if (!q) {
      const realBonus = sortedArtistTracks.some((t) => !t.id.startsWith('seed-')) ? 500 : 0;
      const verifiedBonus = entry.matchedProfile?.artistVerified ? 350 : 100;
      relevanceScore =
        realBonus +
        verifiedBonus +
        entry.totalStreams +
        entry.totalDownloads * 3 +
        entry.tracks.length * 120;
    } else {
      if (key === q) relevanceScore += 2200;
      else if (key.startsWith(q)) relevanceScore += 1450;
      else if (key.includes(` ${q}`)) relevanceScore += 1100;
      else if (key.includes(q)) relevanceScore += 700;

      if (genreNorm === q || genreNorm.startsWith(q)) {
        relevanceScore += 320;
      }

      let tokenHits = 0;
      for (const tok of qTokens) {
        const hit = hasWordPrefixOrFuzzy(nameWords, tok);
        if (hit === 'exact') {
          relevanceScore += 520;
          tokenHits += 1;
        } else if (hit === 'prefix') {
          relevanceScore += 380;
          tokenHits += 1;
        } else if (hit === 'fuzzy') {
          relevanceScore += 210;
          tokenHits += 1;
        }
      }

      if (qTokens.length > 1 && tokenHits < qTokens.length && relevanceScore < 700) {
        relevanceScore = 0;
      }

      if (relevanceScore > 0) {
        relevanceScore += Math.min(220, Math.log10(1 + entry.totalStreams) * 40);
      }
    }

    if (!q || relevanceScore > 0) {
      results.push({
        key,
        artistName: entry.artistName,
        genre: entry.genre,
        avatarUrl: entry.avatarUrl,
        releaseCount: entry.tracks.length,
        totalStreams: entry.totalStreams,
        totalDownloads: entry.totalDownloads,
        verified: Boolean(entry.matchedProfile?.artistVerified),
        matchedProfile: entry.matchedProfile,
        topTrack,
        relevanceScore,
      });
    }
  }

  results.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return results;
}
