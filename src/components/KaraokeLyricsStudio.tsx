import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Filter,
  HelpCircle,
  History,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Merge,
  Mic2,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Send,
  Square,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { resolvePlayableMediaUrl } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { useRegisterBackOverlay } from '../utils/backNavigation';
import {
  CloudLyricsVersionRecord,
  KaraokeChargeMode,
  KaraokeLyricLine,
  KaraokeWordTiming,
  LyricConfidenceLevel,
  LyricsSyncMethod,
  LyricsSyncStatus,
  LyricsVersionSnapshot,
  SongLyricsRecord,
  Track,
} from '../types';
import {
  KaraokeLyricsViewer,
  formatLyricTimestamp,
  ScrollEasingMode,
  animateScrollTop,
} from './KaraokeLyricsViewer';
import {
  clampSingleTimestampMs,
  inspectLyricSegmentIssues,
  sanitizeAndValidateLyricSegments,
} from '../utils/karaokeSyncValidator';
import { resolveApiUrl } from '../utils/apiUrl';

export function parseTrackDurationSec(durationStr?: string | number | null): number {
  if (typeof durationStr === 'number' && Number.isFinite(durationStr)) {
    return Math.max(0, durationStr);
  }
  const s = String(durationStr || '').trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.max(0, Number(s));
  const parts = s.split(':').map((p) => Number(p));
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
    return Math.max(0, parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return 0;
}

function parseFormattedTimeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^-/.test(trimmed)) {
    return 0;
  }
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Math.max(0, Math.round(Number(trimmed) * 1000));
  }
  const match = trimmed.match(/^(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  const fracRaw = match[3] || '0';
  const ms = Number(fracRaw.padEnd(3, '0').slice(0, 3));
  return Math.max(0, mins * 60_000 + secs * 1000 + ms);
}

/**
 * Detects structural headings, section headers, stage cues, or metadata lines
 * that are not part of the sung lyric words (e.g. [Chorus], Verse 1, Bridge,
 * Outro, Hook, Intro, Refrain, Pre-Chorus, Instrumental break, [Solo], etc.).
 */
export function isNonLyricStructuralLine(rawText: string): boolean {
  const t = String(rawText || '').trim();
  if (!t) return true;

  // Strips leading/trailing brackets, parentheses, colons, or dashes
  const stripped = t
    .replace(/^(\[|\(|\{|\<|\*|\-|\#)+/, '')
    .replace(/(\]|\)|\}|\>|\*|\-|\:)+$/, '')
    .trim()
    .toLowerCase();

  if (!stripped) return true;

  // Pattern matches common metadata, section labels, and common typos (e.g. curus, corus, hook, intro, outro)
  const structuralPatterns = [
    /^(chorus|curus|corus|chrous|refrain)(\s*\d+)?(\s*\(.*?\))?(\s*x\s*\d+|\s*\d+\s*x)?$/i,
    /^(verse|verce)(\s*\d+)?(\s*\(.*?\))?$/i,
    /^(bridge|brigde)(\s*\d+)?(\s*\(.*?\))?$/i,
    /^(pre[\s-]*chorus|pre[\s-]*curus|post[\s-]*chorus)(\s*\d+)?$/i,
    /^(intro|introduction)(\s*\d+)?$/i,
    /^(outro|ending)(\s*\d+)?$/i,
    /^(hook|vamp|interlude|break|breakdown|solo|drop)(\s*\d+)?$/i,
    /^(instrumental|instrumental\s*break|guitar\s*solo|sax\s*solo|beat\s*drop)$/i,
    /^(repeat\s*(chorus|curus|verse|hook)|repeat\s*x\d+|\d+x|x\d+|\(repeat\))$/i,
    /^(spoken|dialogue|skit|ad[\s-]*libs?)$/i,
    /^(lyrics?\s*by|produced\s*by|mixed\s*by|mastered\s*by|written\s*by|composed\s*by).*$/i,
    /^(intro\s*\(?.*?\)?|verse\s*\d+\s*\(?.*?\)?|chorus\s*\(?.*?\)?|curus\s*\(?.*?\)?)$/i,
  ];

  if (structuralPatterns.some((rgx) => rgx.test(stripped))) {
    return true;
  }

  // Any line starting with a section header followed by punctuation or artist label, e.g. "Chorus: Davido", "Curus - All", "Bridge (x2)"
  if (
    /^(chorus|curus|corus|chrous|bridge|brigde|verse|verce|hook|intro|outro|refrain|pre-chorus|pre-curus)[\s:\-\(]/i.test(stripped)
  ) {
    return true;
  }

  // Bracketed headings like [Verse 1: Davido], (Chorus x2), [Outro: Rema], [Music], [Beat]
  if (
    /^(\[|\(|\{).+(\]|\)|\})$/.test(t) &&
    /\b(verse|chorus|curus|corus|bridge|hook|intro|outro|refrain|interlude|instrumental|music|beat|solo)\b/i.test(stripped)
  ) {
    return true;
  }

  return false;
}

/**
 * Removes non-sung structural lines and extra spaces from plain lyric text.
 */
export function cleanPlainTextLyrics(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !isNonLyricStructuralLine(s))
    .join('\n');
}

function buildLinesFromPlainText(
  rawText: string,
  existingLines: KaraokeLyricLine[],
  options?: { filterStructuralHeaders?: boolean }
): KaraokeLyricLine[] {
  const filterHeaders = options?.filterStructuralHeaders ?? true;
  const split = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && (!filterHeaders || !isNonLyricStructuralLine(s)));

  const usedIndices = new Set<number>();

  return split.map((text, idx) => {
    let prevMatch: KaraokeLyricLine | null = null;
    if (
      existingLines[idx] &&
      existingLines[idx].text.trim().toLowerCase() === text.toLowerCase()
    ) {
      prevMatch = existingLines[idx];
      usedIndices.add(idx);
    } else {
      const foundIdx = existingLines.findIndex(
        (cand, cIdx) =>
          !usedIndices.has(cIdx) && cand.text.trim().toLowerCase() === text.toLowerCase()
      );
      if (foundIdx >= 0) {
        prevMatch = existingLines[foundIdx];
        usedIndices.add(foundIdx);
      }
    }

    return {
      id: prevMatch?.id || `ln_${Date.now()}_${idx}`,
      text,
      startMs: prevMatch ? prevMatch.startMs : null,
      endMs: prevMatch ? prevMatch.endMs : null,
      ...(prevMatch?.confidence ? { confidence: prevMatch.confidence } : {}),
      ...(typeof prevMatch?.confidenceScore === 'number'
        ? { confidenceScore: prevMatch.confidenceScore }
        : {}),
      ...(prevMatch?.confidenceNote ? { confidenceNote: prevMatch.confidenceNote } : {}),
      ...(prevMatch?.manuallyEdited ? { manuallyEdited: true } : {}),
      ...(prevMatch?.words ? { words: prevMatch.words } : {}),
    };
  });
}

export function formatStudioLinesToLrc(params: {
  title: string;
  artistName: string;
  durationSec?: number;
  lines: KaraokeLyricLine[];
  includeWordTags?: boolean;
}): string {
  const fmt = (ms: number) => formatLyricTimestamp(Math.max(0, Math.round(ms)));
  const header: string[] = [
    `[ti:${params.title.replace(/[\r\n\]]/g, ' ').trim()}]`,
    `[ar:${params.artistName.replace(/[\r\n\]]/g, ' ').trim()}]`,
    `[by:KamweFlex Karaoke Lyrics Studio]`,
  ];
  if (params.durationSec && params.durationSec > 0) {
    header.push(`[length:${fmt(params.durationSec * 1000).slice(0, 5)}]`);
  }
  const body = params.lines
    .filter((ln) => ln.text.trim().length > 0)
    .map((ln) => {
      if (typeof ln.startMs !== 'number') {
        return ln.text;
      }
      const lineTag = `[${fmt(ln.startMs)}]`;
      if (params.includeWordTags && Array.isArray(ln.words) && ln.words.length > 0) {
        const wordStr = ln.words.map((w) => `<${fmt(w.startMs)}>${w.word}`).join(' ');
        return `${lineTag} ${wordStr}`;
      }
      return `${lineTag} ${ln.text}`;
    });
  return [...header, '', ...body].join('\n');
}

export function formatStudioLinesToSrt(params: {
  lines: KaraokeLyricLine[];
  durationSec?: number;
}): string {
  const fmtSrtClock = (rawMs: number) => {
    const clamped = Math.max(0, Math.round(rawMs));
    const hrs = Math.floor(clamped / 3_600_000);
    const mins = Math.floor((clamped % 3_600_000) / 60_000);
    const secs = Math.floor((clamped % 60_000) / 1000);
    const ms = clamped % 1000;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
      secs
    ).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  const maxDurMs =
    params.durationSec && params.durationSec > 0 ? Math.round(params.durationSec * 1000) : 0;
  const nonEmpty = params.lines.filter((ln) => ln.text.trim().length > 0);
  const blocks: string[] = [];
  let cueIndex = 1;
  for (let i = 0; i < nonEmpty.length; i += 1) {
    const cur = nonEmpty[i];
    if (typeof cur.startMs !== 'number') continue;
    const nxt = nonEmpty.slice(i + 1).find((cand) => typeof cand.startMs === 'number');
    let endMs =
      typeof cur.endMs === 'number' && cur.endMs > cur.startMs
        ? cur.endMs
        : typeof nxt?.startMs === 'number' && nxt.startMs > cur.startMs
        ? nxt.startMs
        : cur.startMs + 2600;
    if (maxDurMs > 0) {
      endMs = Math.min(maxDurMs, Math.max(cur.startMs + 100, endMs));
    }
    blocks.push(`${cueIndex}\n${fmtSrtClock(cur.startMs)} --> ${fmtSrtClock(endMs)}\n${cur.text.trim()}`);
    cueIndex += 1;
  }
  return blocks.join('\n\n');
}

export function parseLrcTextToStudioLines(rawLrc: string): {
  lines: KaraokeLyricLine[];
  hasWordTimings: boolean;
} {
  const rows = rawLrc.replace(/\r\n/g, '\n').split('\n');
  const parsed: KaraokeLyricLine[] = [];
  let hasWordTimings = false;

  rows.forEach((rawRow, idx) => {
    const row = rawRow.trim();
    if (!row) return;
    // Skip LRC metadata tags like [ti:...], [ar:...], [al:...], [by:...], [length:...], [offset:...]
    if (/^\[(ti|ar|al|au|by|length|offset|re|ve):/i.test(row)) return;

    const lineTagMatch = row.match(/^\[(\d{1,3}:\d{1,2}(?:\.\d{1,3})?)\]\s*(.*)$/);
    if (!lineTagMatch) return;

    const lineStartMs = parseFormattedTimeInput(lineTagMatch[1]);
    const remainder = lineTagMatch[2].trim();
    if (!remainder) return;

    // Check enhanced LRC inline word tags: <mm:ss.xx>word
    const wordTagRegex = /<(\d{1,3}:\d{1,2}(?:\.\d{1,3})?)>\s*([^<]+)/g;
    const words: KaraokeWordTiming[] = [];
    let match: RegExpExecArray | null;
    while ((match = wordTagRegex.exec(remainder)) !== null) {
      const wMs = parseFormattedTimeInput(match[1]);
      const wText = match[2].trim();
      if (wMs !== null && wText) {
        words.push({
          word: wText,
          startMs: wMs,
        });
      }
    }

    const cleanText =
      words.length > 0
        ? words.map((w) => w.word).join(' ')
        : remainder.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, '').trim();

    if (!cleanText) return;

    if (words.length > 0) {
      hasWordTimings = true;
      for (let k = 0; k < words.length - 1; k += 1) {
        words[k].endMs = Math.max(words[k].startMs + 60, words[k + 1].startMs);
      }
      words[words.length - 1].endMs = words[words.length - 1].startMs + 420;
    }

    parsed.push({
      id: `ln_lrc_${Date.now()}_${idx}`,
      text: cleanText,
      startMs: lineStartMs,
      endMs: null,
      manuallyEdited: true,
      ...(words.length > 0 ? { words } : {}),
    });
  });

  parsed.sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
  for (let i = 0; i < parsed.length - 1; i += 1) {
    const cur = parsed[i].startMs;
    const nxt = parsed[i + 1].startMs;
    if (typeof cur === 'number' && typeof nxt === 'number' && nxt > cur) {
      parsed[i].endMs = nxt;
    }
  }
  return { lines: parsed, hasWordTimings };
}

function getStatusBadgeMeta(status: LyricsSyncStatus) {
  switch (status) {
    case 'published':
      return {
        label: 'Published',
        cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      };
    case 'pending_review':
      return {
        label: 'Pending Review',
        cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      };
    case 'synced':
      return {
        label: 'Synced',
        cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
      };
    case 'draft':
      return {
        label: 'Draft',
        cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
      };
    case 'rejected':
      return {
        label: 'Needs Revision',
        cls: 'bg-red-500/15 text-red-400 border-red-500/30',
      };
    default:
      return {
        label: 'Not Synced',
        cls: 'bg-zinc-500/15 text-zinc-400 border-zinc-700',
      };
  }
}

function getConfidenceBadgeMeta(confidence?: LyricConfidenceLevel) {
  switch (confidence) {
    case 'high':
      return {
        label: 'High confidence · Likely accurate',
        shortLabel: 'High · Likely accurate',
        cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        rowBorderDark: 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700',
        rowBorderLight: 'border-zinc-200 bg-zinc-50 hover:border-zinc-300',
      };
    case 'medium':
      return {
        label: 'Medium confidence · Needs review',
        shortLabel: 'Medium · Needs review',
        cls: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
        rowBorderDark: 'border-amber-500/40 bg-amber-500/5 hover:border-amber-400/60',
        rowBorderLight: 'border-amber-300 bg-amber-50/50 hover:border-amber-400',
      };
    case 'low':
      return {
        label: 'Low confidence · Manual correction recommended',
        shortLabel: 'Low · Fix recommended',
        cls: 'bg-rose-500/15 text-rose-400 border-rose-500/45',
        rowBorderDark: 'border-rose-500/50 bg-rose-500/10 hover:border-rose-400/70',
        rowBorderLight: 'border-rose-300 bg-rose-50/70 hover:border-rose-400',
      };
    default:
      return null;
  }
}

function getRecordTimestampMs(rec: SongLyricsRecord): number {
  if (rec.approvedAtIso) return Date.parse(rec.approvedAtIso) || 0;
  if (rec.submittedAtIso) return Date.parse(rec.submittedAtIso) || 0;
  const u = rec.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (typeof u?.toMillis === 'function') return u.toMillis();
  if (typeof u?.seconds === 'number') return u.seconds * 1000;
  return 0;
}

interface LocalDraftCache {
  songId: string;
  plainLyrics: string;
  lines: KaraokeLyricLine[];
  wordSyncEnabled: boolean;
  synchronizationMethod?: LyricsSyncMethod;
  updatedAtMs: number;
}

interface StudioSnapshot {
  plainLyrics: string;
  lines: KaraokeLyricLine[];
  wordSyncEnabled: boolean;
  syncMethod: LyricsSyncMethod;
}

interface AiSyncQuotaInfo {
  hourlyLimitEnabled?: boolean;
  hourlyUsed: number;
  hourlyLimit: number;
  hourlyRemaining: number;
  dailyLimitEnabled?: boolean;
  dailyUsed: number;
  dailyLimit: number;
  dailyRemaining: number;
  suspended?: boolean;
  suspendedReason?: string;
  bonusRemaining?: number;
  maxAudioMb?: number;
  maxDurationSec?: number;
  requireApproval?: boolean;
  pricing?: {
    shouldCharge: boolean;
    amountCoins: number;
    reason: string;
    chargeMode: KaraokeChargeMode;
    failedRequestRefund: boolean;
  };
}

interface AiSyncSummaryReport {
  totalLines: number;
  alignedCount: number;
  verifiedSyncedLinesCount?: number;
  repairedLinesCount?: number;
  preservedManualCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  wordSyncedCount: number;
  wordFallbackCount: number;
  durationMs: number;
  totalSegments?: number;
  completedSegments?: number;
  processedUntilMs?: number;
  validationPassed?: boolean;
}

interface AiSyncCheckpointInfo {
  checkpointId?: string;
  songId: string;
  completedSegments: number;
  totalSegments: number;
  currentAudioMs: number;
  totalAudioMs: number;
  failedSegmentIndex?: number | null;
  updatedAtMs: number;
}

function formatMmSsClock(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(Math.round(ms) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeStudioLinesSignature(plain: string, list: KaraokeLyricLine[], wordOn: boolean): string {
  return JSON.stringify({
    p: plain.trim(),
    w: wordOn,
    l: list.map((x) => [x.text, x.startMs ?? null, x.endMs ?? null, Boolean(x.manuallyEdited)]),
  });
}

export const KaraokeLyricsStudio: React.FC<{
  artistUidOverride?: string | null;
  initialSongId?: string | null;
  mode?: 'selector' | 'fullscreen_host';
}> = ({ artistUidOverride, initialSongId, mode = 'selector' }) => {
  const {
    tracks,
    currentTrack,
    currentProfile,
    firebaseUser,
    isAdmin,
    karaokeAiConfig,
    songLyricsMap,
    chargeCoinsForAiSync,
    refundCoinsForFailedAiSync,
    fetchSongLyricsVersions,
    restoreSongLyricsVersion,
    saveSongLyricsDraft,
    submitSongLyricsForReview,
    requestConfirmation,
    pushToast,
    effectiveColorMode,
    isPlaying: globalPlayerPlaying,
    togglePlayPause: toggleGlobalPlayer,
    karaokeStudioSongId,
    karaokeStudioMinimized,
    karaokeStudioArtistUid,
    openKaraokeStudio,
    minimizeKaraokeStudio,
    restoreKaraokeStudio,
    closeKaraokeStudio,
    pauseMainPlayersForStudio,
    openHelpDoc,
  } = usePlatform();

  const isFullscreenHost = mode === 'fullscreen_host';
  const isLight = effectiveColorMode === 'light';
  const targetArtistUid =
    (isFullscreenHost ? karaokeStudioArtistUid : artistUidOverride) ||
    currentProfile?.uid ||
    firebaseUser?.uid ||
    '';

  const artistSongs = useMemo(() => {
    return tracks.filter((t) => {
      if (t.mediaType === 'video') return false;
      if (t.id.startsWith('seed-')) return false;
      if (isAdmin && !artistUidOverride && !karaokeStudioArtistUid) return true;
      return t.uploaderId === targetArtistUid || (isAdmin && t.id === karaokeStudioSongId);
    });
  }, [tracks, isAdmin, artistUidOverride, karaokeStudioArtistUid, targetArtistUid, karaokeStudioSongId]);

  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(
    isFullscreenHost ? karaokeStudioSongId : initialSongId || null
  );
  useEffect(() => {
    if (isFullscreenHost) {
      setSelectedSongId(karaokeStudioSongId);
    } else if (initialSongId) {
      setSelectedSongId(initialSongId);
    }
  }, [isFullscreenHost, karaokeStudioSongId, initialSongId]);

  const selectedSong: Track | null = useMemo(() => {
    if (!isFullscreenHost) return null;
    return (
      artistSongs.find((s) => s.id === selectedSongId) ||
      tracks.find((s) => s.id === selectedSongId && s.mediaType !== 'video') ||
      null
    );
  }, [isFullscreenHost, artistSongs, tracks, selectedSongId]);

  // Hybrid 3-Mode Studio State ('ai' | 'tap' | 'manual') + 'text' Lyrics/LRC Editor
  const [studioMode, setStudioMode] = useState<'ai' | 'tap' | 'manual' | 'text'>('ai');
  const [studioHeaderHidden, setStudioHeaderHidden] = useState<boolean>(true);
  const [mobileWorkspaceTab, setMobileWorkspaceTab] = useState<'editor' | 'preview'>('editor');
  const [activeSyncMethod, setActiveSyncMethod] = useState<LyricsSyncMethod>('ai');
  const [plainLyrics, setPlainLyrics] = useState('');
  const [lines, setLines] = useState<KaraokeLyricLine[]>([]);
  const [wordSyncEnabled, setWordSyncEnabled] = useState(false);
  const [language, setLanguage] = useState('English');
  const [activeSyncIndex, setActiveSyncIndex] = useState(0);
  const [expandedWordLineId, setExpandedWordLineId] = useState<string | null>(null);
  const [activeWordTapIdx, setActiveWordTapIdx] = useState(0);
  const [batchOffsetMs, setBatchOffsetMs] = useState<string>('0');
  const [batchScope, setBatchScope] = useState<'all' | 'selected'>('all');
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [autoSaveStamp, setAutoSaveStamp] = useState<string>('');
  const [baselineSig, setBaselineSig] = useState<string>('');
  const [showExitConfirmModal, setShowExitConfirmModal] = useState(false);

  // AI Sync Assistant Specific State
  const [preserveManualLocks, setPreserveManualLocks] = useState(true);
  const [selectedLineIds, setSelectedLineIds] = useState<Set<string>>(new Set());
  const [lineFilter, setLineFilter] = useState<'all' | 'uncertain' | 'low' | 'locked'>('all');
  const [aiProcessing, setAiProcessing] = useState(false);
  const [aiProgressPct, setAiProgressPct] = useState(0);
  const [aiProgressStage, setAiProgressStage] = useState('');
  const [aiStageLabel, setAiStageLabel] = useState('Preparing audio');
  const [aiProgressMsg, setAiProgressMsg] = useState('');
  const [aiCurrentAudioMs, setAiCurrentAudioMs] = useState(0);
  const [aiTotalAudioMs, setAiTotalAudioMs] = useState(0);
  const [aiCompletedSegments, setAiCompletedSegments] = useState(0);
  const [aiTotalSegments, setAiTotalSegments] = useState(0);
  const [aiCompletedLines, setAiCompletedLines] = useState(0);
  const [aiTotalLines, setAiTotalLines] = useState(0);
  const [aiLinesPct, setAiLinesPct] = useState(0);
  const [aiSectionLabel, setAiSectionLabel] = useState('');
  const [aiIsRepairing, setAiIsRepairing] = useState(false);
  const [aiRepairedCount, setAiRepairedCount] = useState(0);
  const [aiSavedCheckpoint, setAiSavedCheckpoint] = useState<AiSyncCheckpointInfo | null>(null);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiErrorBanner, setAiErrorBanner] = useState<{
    message: string;
    canFallbackToTap: boolean;
    lastTargetIds?: string[];
    canResumeFromCheckpoint?: boolean;
    failedSegmentIndex?: number | null;
    completedSegments?: number;
    totalSegments?: number;
  } | null>(null);
  const [aiSummary, setAiSummary] = useState<AiSyncSummaryReport | null>(null);
  const [aiQuota, setAiQuota] = useState<AiSyncQuotaInfo | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Version History Snapshots (per song, local + immutable Firestore cloud versions)
  const [versionHistory, setVersionHistory] = useState<LyricsVersionSnapshot[]>([]);
  const [cloudVersions, setCloudVersions] = useState<CloudLyricsVersionRecord[]>([]);
  const [showVersionDrawer, setShowVersionDrawer] = useState(false);
  const [showLrcModal, setShowLrcModal] = useState(false);
  const [lrcImportBuffer, setLrcImportBuffer] = useState('');
  const lrcFileInputRef = useRef<HTMLInputElement | null>(null);
  const lyricsListContainerRef = useRef<HTMLDivElement | null>(null);

  // Smooth-Scrolling Physics Mode ('linear' vs 'spring')
  const [scrollEasingMode, setScrollEasingMode] = useState<ScrollEasingMode>(() => {
    try {
      const saved = localStorage.getItem('kamwe_karaoke_scroll_easing');
      return saved === 'linear' ? 'linear' : 'spring';
    } catch {
      return 'spring';
    }
  });

  const handleSetScrollEasing = useCallback((mode: ScrollEasingMode) => {
    setScrollEasingMode(mode);
    try {
      localStorage.setItem('kamwe_karaoke_scroll_easing', mode);
    } catch {
      // safe fallback for restricted iframe environments
    }
  }, []);

  const activeStudioScrollAnimRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (activeStudioScrollAnimRef.current) {
        activeStudioScrollAnimRef.current();
        activeStudioScrollAnimRef.current = null;
      }
    };
  }, []);

  // Tracks if the artist has clicked 'Set Timestamp' or is manually setting timestamps
  const artistClickedSetTimestampRef = useRef<boolean>(false);

  // Smoothly auto-scrolls the active lyric row into view inside the studio list using selected easing
  const scrollToLineIndex = useCallback(
    (targetIndex: number) => {
      window.requestAnimationFrame(() => {
        const container = lyricsListContainerRef.current;
        if (!container) return;
        const targetEl = container.querySelector<HTMLElement>(
          `[data-studio-line-idx="${targetIndex}"]`
        );
        if (!targetEl) return;

        const containerRect = container.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const relativeOffset = targetRect.top - containerRect.top;
        const targetTop = Math.max(
          0,
          container.scrollTop +
            relativeOffset -
            (container.clientHeight / 2 - targetEl.clientHeight / 2)
        );

        if (activeStudioScrollAnimRef.current) {
          activeStudioScrollAnimRef.current();
          activeStudioScrollAnimRef.current = null;
        }

        activeStudioScrollAnimRef.current = animateScrollTop(
          container,
          targetTop,
          scrollEasingMode === 'linear' ? 320 : 0,
          scrollEasingMode,
          () => {
            activeStudioScrollAnimRef.current = null;
          }
        );
      });
    },
    [scrollEasingMode]
  );

  // Undo / Redo History Stack
  const [undoStack, setUndoStack] = useState<StudioSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<StudioSnapshot[]>([]);

  const pushUndoSnapshot = useCallback(
    (
      snapPlain = plainLyrics,
      snapLines = lines,
      snapWord = wordSyncEnabled,
      snapMethod = activeSyncMethod
    ) => {
      setUndoStack((prev) => [
        ...prev.slice(-29),
        {
          plainLyrics: snapPlain,
          lines: JSON.parse(JSON.stringify(snapLines)) as KaraokeLyricLine[],
          wordSyncEnabled: snapWord,
          syncMethod: snapMethod,
        },
      ]);
      setRedoStack([]);
    },
    [plainLyrics, lines, wordSyncEnabled, activeSyncMethod]
  );

  const recordVersionSnapshot = useCallback(
    (
      songId: string,
      label: string,
      snapPlain: string,
      snapLines: KaraokeLyricLine[],
      snapWord: boolean,
      snapMethod: LyricsSyncMethod
    ) => {
      if (!songId || snapLines.length === 0) return;
      const entry: LyricsVersionSnapshot = {
        id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label,
        createdAtMs: Date.now(),
        synchronizationMethod: snapMethod,
        plainLyrics: snapPlain,
        lines: JSON.parse(JSON.stringify(snapLines)) as KaraokeLyricLine[],
        wordSyncEnabled: snapWord,
      };
      setVersionHistory((prev) => {
        const next = [entry, ...prev].slice(0, 10);
        try {
          window.localStorage.setItem(`kfx_karaoke_versions_${songId}`, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setRedoStack((r) => [
      ...r.slice(-29),
      {
        plainLyrics,
        lines: JSON.parse(JSON.stringify(lines)) as KaraokeLyricLine[],
        wordSyncEnabled,
        syncMethod: activeSyncMethod,
      },
    ]);
    setUndoStack((u) => u.slice(0, -1));
    setPlainLyrics(prevSnap.plainLyrics);
    setLines(prevSnap.lines);
    setWordSyncEnabled(prevSnap.wordSyncEnabled);
    setActiveSyncMethod(prevSnap.syncMethod);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [
      ...u.slice(-29),
      {
        plainLyrics,
        lines: JSON.parse(JSON.stringify(lines)) as KaraokeLyricLine[],
        wordSyncEnabled,
        syncMethod: activeSyncMethod,
      },
    ]);
    setRedoStack((r) => r.slice(0, -1));
    setPlainLyrics(nextSnap.plainLyrics);
    setLines(nextSnap.lines);
    setWordSyncEnabled(nextSnap.wordSyncEnabled);
    setActiveSyncMethod(nextSnap.syncMethod);
  };

  // Dedicated Real Studio Audio Element & Waveform State
  const studioAudioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrlResolved, setAudioUrlResolved] = useState<string>('');
  const [studioPlaying, setStudioPlaying] = useState(false);
  const [studioTimeSec, setStudioTimeSec] = useState(0);
  const [studioPlayheadSec, setStudioPlayheadSec] = useState(0);
  const [studioDurationSec, setStudioDurationSec] = useState(0);
  const [studioPlaybackRate, setStudioPlaybackRate] = useState<number>(1);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingLineIdRef = useRef<string | null>(null);
  const aiRunInFlightRef = useRef<boolean>(false);
  const activePrePaidTxRef = useRef<{
    txId: string;
    coins: number;
    songId: string;
    title: string;
  } | null>(null);
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] = useState<boolean>(false);

  // Smooth 60fps playhead synchronization for Karaoke Studio preview (zero drift across seek/pause/playbackRate)
  useEffect(() => {
    setStudioPlayheadSec(studioTimeSec);
  }, [studioTimeSec]);

  useEffect(() => {
    if (!studioPlaying) {
      const el = studioAudioRef.current;
      if (el && Number.isFinite(el.currentTime)) {
        setStudioPlayheadSec(el.currentTime);
      }
      return;
    }
    let rafId = 0;
    const tick = () => {
      const el = studioAudioRef.current;
      if (el && Number.isFinite(el.currentTime)) {
        setStudioPlayheadSec(el.currentTime);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [studioPlaying, studioPlaybackRate]);

  const studioCurrentMs = Math.round(studioPlayheadSec * 1000);

  // Computes the active lyric line currently sung based on real-time audio playback
  const activePlayingLineIndex = useMemo(() => {
    if (lines.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < lines.length; i++) {
      const start = lines[i].startMs;
      if (typeof start === 'number' && start <= studioCurrentMs) {
        const nextStart = lines[i + 1]?.startMs;
        const end =
          typeof lines[i].endMs === 'number'
            ? lines[i].endMs!
            : typeof nextStart === 'number'
            ? nextStart
            : start + 4000;
        if (studioCurrentMs <= end + 300) {
          found = i;
        }
      }
    }
    return found;
  }, [lines, studioCurrentMs]);

  // In the manual lyrics editor, continuous playback auto-scrolling is disabled
  // so the editor moves to the next line on 'Set Timestamp' and DOES NOT keep scrolling automatically away from the artist.
  // Real-time audio-synchronized scroll preview is provided by the KaraokeLyricsViewer.
  const prevFollowLineIdxRef = useRef<number>(-1);
  useEffect(() => {
    // If the artist has clicked Set Timestamp or is in the manual studio editor, do not keep auto-scrolling
    if (artistClickedSetTimestampRef.current) return;
    // In manual editing mode, we do not hijack the editor scroll with playback
    return;
  }, [studioPlaying, activePlayingLineIndex, scrollToLineIndex]);

  // Elapsed timer while AI Sync is running
  useEffect(() => {
    if (!aiProcessing) {
      setAiElapsedSec(0);
      return;
    }
    const started = Date.now();
    const id = window.setInterval(() => {
      setAiElapsedSec(Number(((Date.now() - started) / 1000).toFixed(1)));
    }, 200);
    return () => window.clearInterval(id);
  }, [aiProcessing]);

  const refreshAiQuotaStatus = useCallback(async () => {
    if (!selectedSong || !firebaseUser) return null;
    try {
      const token = await firebaseUser.getIdToken();
      const resp = await fetch(
        resolveApiUrl(`/api/lyrics/ai-sync/status?songId=${encodeURIComponent(selectedSong.id)}`),
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data?.quota) {
        const rawQuota = data.quota as AiSyncQuotaInfo;
        const resolvedPricing =
          data.pricing ||
          rawQuota.pricing ||
          (typeof data.costCoins === 'number' || typeof data.chargeCoinsEnabled === 'boolean'
            ? {
                shouldCharge: Boolean(data.chargeCoinsEnabled) && Number(data.costCoins || 0) > 0,
                amountCoins: Number(data.costCoins || 0),
                reason: String(data.pricingReason || ''),
                chargeMode: (data.chargeMode || karaokeAiConfig.chargeMode) as KaraokeChargeMode,
                failedRequestRefund: Boolean(
                  data.failedRequestRefund ?? karaokeAiConfig.failedRequestRefund
                ),
              }
            : undefined);
        const mergedQuota: AiSyncQuotaInfo = {
          ...rawQuota,
          suspended: Boolean(data.suspended ?? rawQuota.suspended),
          suspendedReason: String(data.suspendReason || rawQuota.suspendedReason || ''),
          bonusRemaining: Number(data.bonusRequestsRemaining ?? rawQuota.bonusRemaining ?? 0),
          pricing: resolvedPricing,
          maxAudioMb: data.maxAudioMb ?? data.config?.maxAudioMb ?? karaokeAiConfig.maxAudioMb,
          maxDurationSec:
            data.maxDurationSec ?? data.config?.maxDurationSec ?? karaokeAiConfig.maxDurationSec,
          requireApproval:
            data.requireApproval ?? data.config?.requireApproval ?? karaokeAiConfig.requireApproval,
        };
        setAiQuota(mergedQuota);
        if (
          data.resumableCheckpoint &&
          typeof data.resumableCheckpoint.completedSegments === 'number' &&
          data.resumableCheckpoint.completedSegments > 0
        ) {
          const srvCkpt = data.resumableCheckpoint as {
            checkpointId?: string;
            completedSegments: number;
            totalSegments: number;
            durationMs: number;
            updatedAtMs: number;
          };
          const syncedCkpt: AiSyncCheckpointInfo = {
            checkpointId: srvCkpt.checkpointId,
            songId: selectedSong.id,
            completedSegments: srvCkpt.completedSegments,
            totalSegments: srvCkpt.totalSegments,
            currentAudioMs: Math.round(
              (srvCkpt.completedSegments / Math.max(1, srvCkpt.totalSegments)) * srvCkpt.durationMs
            ),
            totalAudioMs: srvCkpt.durationMs,
            updatedAtMs: srvCkpt.updatedAtMs || Date.now(),
          };
          setAiSavedCheckpoint(syncedCkpt);
          try {
            window.localStorage.setItem(
              `kfx_aisync_ckpt_${selectedSong.id}`,
              JSON.stringify(syncedCkpt)
            );
          } catch {
            // ignore storage quota
          }
        }
        return mergedQuota;
      }
    } catch {
      // non-blocking quota check
    }
    return null;
  }, [selectedSong, firebaseUser, karaokeAiConfig]);

  // Fetch AI Sync quota, pricing & cloud versions when entering a song
  useEffect(() => {
    if (!selectedSong || !firebaseUser) return;
    let cancelled = false;
    void refreshAiQuotaStatus();
    void fetchSongLyricsVersions(selectedSong.id).then((list) => {
      if (!cancelled) setCloudVersions(list);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSong?.id, firebaseUser, refreshAiQuotaStatus, fetchSongLyricsVersions]);

  // Load selected song's existing cloud lyrics, local draft, and version history
  useEffect(() => {
    if (!selectedSong) return;
    const cloudRec = songLyricsMap[selectedSong.id];
    const localDraftKey = `kfx_karaoke_draft_${selectedSong.id}`;
    let restoredLocal: LocalDraftCache | null = null;
    try {
      const raw = window.localStorage.getItem(localDraftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalDraftCache;
        const cloudMs = cloudRec ? getRecordTimestampMs(cloudRec) : 0;
        if (
          parsed &&
          parsed.updatedAtMs > cloudMs &&
          Array.isArray(parsed.lines) &&
          parsed.lines.length > 0
        ) {
          restoredLocal = parsed;
        }
      }
    } catch {
      // ignore storage read error
    }

    try {
      const rawVers = window.localStorage.getItem(`kfx_karaoke_versions_${selectedSong.id}`);
      setVersionHistory(rawVers ? (JSON.parse(rawVers) as LyricsVersionSnapshot[]) : []);
    } catch {
      setVersionHistory([]);
    }

    const basePlain =
      restoredLocal?.plainLyrics ?? cloudRec?.lyricsText ?? selectedSong.lyrics ?? '';
    const baseLines: KaraokeLyricLine[] =
      restoredLocal?.lines && restoredLocal.lines.length > 0
        ? restoredLocal.lines
        : cloudRec?.syncedLyrics && cloudRec.syncedLyrics.length > 0
        ? cloudRec.syncedLyrics
        : basePlain.trim()
        ? buildLinesFromPlainText(basePlain, [])
        : [];

    const detectedWordSync = Boolean(
      restoredLocal?.wordSyncEnabled ??
        (cloudRec?.synchronizationMethod === 'word' ||
          baseLines.some((l) => Array.isArray(l.words) && l.words.length > 0))
    );
    const detectedMethod: LyricsSyncMethod =
      restoredLocal?.synchronizationMethod ||
      cloudRec?.synchronizationMethod ||
      (detectedWordSync ? 'word' : 'ai');

    setPlainLyrics(basePlain);
    setLines(baseLines);
    setWordSyncEnabled(detectedWordSync);
    setActiveSyncMethod(detectedMethod);
    setBaselineSig(computeStudioLinesSignature(basePlain, baseLines, detectedWordSync));
    setShowExitConfirmModal(false);
    setLanguage(cloudRec?.language || 'English');
    setUndoStack([]);
    setRedoStack([]);
    setExpandedWordLineId(null);
    setSelectedLineIds(new Set());
    setLineFilter('all');
    setAiErrorBanner(null);
    setAiSummary(null);
    setAiCompletedSegments(0);
    setAiTotalSegments(0);
    setAiCurrentAudioMs(0);
    setAiTotalAudioMs(0);
    setAiCompletedLines(0);
    setAiTotalLines(baseLines.length);
    setAiLinesPct(0);
    setAiSectionLabel('');
    setAiIsRepairing(false);
    setAiRepairedCount(0);

    try {
      const rawCkpt = window.localStorage.getItem(`kfx_aisync_ckpt_${selectedSong.id}`);
      if (rawCkpt) {
        const parsedCkpt = JSON.parse(rawCkpt) as AiSyncCheckpointInfo;
        if (
          parsedCkpt &&
          parsedCkpt.songId === selectedSong.id &&
          parsedCkpt.completedSegments > 0 &&
          Date.now() - Number(parsedCkpt.updatedAtMs || 0) < 24 * 3600_000
        ) {
          setAiSavedCheckpoint(parsedCkpt);
        } else {
          setAiSavedCheckpoint(null);
        }
      } else {
        setAiSavedCheckpoint(null);
      }
    } catch {
      setAiSavedCheckpoint(null);
    }

    const firstUntimed = baseLines.findIndex((l: KaraokeLyricLine) => typeof l.startMs !== 'number');
    setActiveSyncIndex(firstUntimed >= 0 ? firstUntimed : 0);
    setStudioMode(baseLines.length === 0 ? 'text' : detectedMethod === 'tap' ? 'tap' : detectedMethod === 'manual' ? 'manual' : 'ai');

    setStudioPlaying(false);
    setStudioTimeSec(0);
    setStudioDurationSec(parseTrackDurationSec(selectedSong.duration));
    setWaveformPeaks([]);

    let cancelled = false;
    void (async () => {
      try {
        const resolved = await resolvePlayableMediaUrl(
          selectedSong.audioUrl,
          selectedSong.storagePath
        );
        if (cancelled) return;
        setAudioUrlResolved(resolved);

        if (resolved && typeof window !== 'undefined') {
          const resp = await fetch(resolved);
          if (!resp.ok || cancelled) return;
          const arrayBuf = await resp.arrayBuffer();
          if (cancelled) return;
          const Ctx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!Ctx) return;
          const actx = new Ctx();
          const audioBuf = await actx.decodeAudioData(arrayBuf.slice(0));
          void actx.close().catch(() => {});
          if (cancelled) return;
          const chan = audioBuf.getChannelData(0);
          const buckets = 200;
          const blockSize = Math.max(1, Math.floor(chan.length / buckets));
          const peaks: number[] = [];
          for (let b = 0; b < buckets; b += 1) {
            let max = 0;
            const start = b * blockSize;
            for (let j = 0; j < blockSize && start + j < chan.length; j += 12) {
              const amp = Math.abs(chan[start + j]);
              if (amp > max) max = amp;
            }
            peaks.push(Math.min(1, Math.max(0.04, Number(max.toFixed(3)))));
          }
          setWaveformPeaks(peaks);
          if (audioBuf.duration > 0) {
            setStudioDurationSec(audioBuf.duration);
          }
        }
      } catch {
        // Cross-origin audio without CORS headers still plays via <audio> and resolves directly on server
      }
    })();

    return () => {
      cancelled = true;
      aiAbortRef.current?.abort();
    };
  }, [selectedSong?.id]);

  // High-precision 60fps requestAnimationFrame loop bound to real HTMLAudioElement.currentTime
  useEffect(() => {
    let rafId: number | null = null;
    const syncClock = () => {
      const el = studioAudioRef.current;
      if (el && !el.paused) {
        setStudioTimeSec(el.currentTime || 0);
        rafId = window.requestAnimationFrame(syncClock);
      }
    };
    if (studioPlaying) {
      rafId = window.requestAnimationFrame(syncClock);
    }
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [studioPlaying]);

  // Auto-save working draft locally every 2.2 seconds after edits
  useEffect(() => {
    if (!selectedSong || lines.length === 0) return;
    const timer = window.setTimeout(() => {
      try {
        const nowMs = Date.now();
        const payload: LocalDraftCache = {
          songId: selectedSong.id,
          plainLyrics,
          lines,
          wordSyncEnabled,
          synchronizationMethod: activeSyncMethod,
          updatedAtMs: nowMs,
        };
        window.localStorage.setItem(
          `kfx_karaoke_draft_${selectedSong.id}`,
          JSON.stringify(payload)
        );
        setAutoSaveStamp(
          new Date(nowMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch {
        // ignore quota errors
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [selectedSong, plainLyrics, lines, wordSyncEnabled, activeSyncMethod]);

  // Draw Waveform + Playhead + Confidence-Colored Draggable Line Markers
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const effDur = Math.max(
      1,
      studioDurationSec || parseTrackDurationSec(selectedSong?.duration) || 180
    );
    const progressRatio = Math.min(1, Math.max(0, studioTimeSec / effDur));

    const bars =
      waveformPeaks.length > 0
        ? waveformPeaks
        : Array.from({ length: 140 }, (_, idx) => 0.25 + 0.45 * Math.abs(Math.sin(idx * 0.27)));

    const barGap = width / bars.length;
    const barW = Math.max(2, barGap * 0.65);

    bars.forEach((amp, i) => {
      const x = i * barGap;
      const barRatio = x / width;
      const h = Math.max(4, amp * (height - 18));
      const y = (height - h) / 2;
      ctx.fillStyle = barRatio <= progressRatio ? '#f59e0b' : isLight ? '#cbd5e1' : '#3f3f46';
      ctx.fillRect(x, y, barW, h);
    });

    // Draw line timestamp markers color-coded by confidence / selection
    lines.forEach((ln, idx) => {
      if (typeof ln.startMs !== 'number') return;
      const mx = Math.min(width - 2, Math.max(2, (ln.startMs / 1000 / effDur) * width));
      const markerColor =
        idx === activeSyncIndex
          ? '#22d3ee'
          : ln.confidence === 'low'
          ? '#fb7185'
          : ln.confidence === 'medium'
          ? '#fbbf24'
          : ln.manuallyEdited
          ? '#818cf8'
          : '#34d399';
      ctx.fillStyle = markerColor;
      ctx.fillRect(mx - 1, 0, 2, height);
      ctx.beginPath();
      ctx.arc(mx, 7, idx === activeSyncIndex ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw live playhead
    const px = progressRatio * width;
    ctx.fillStyle = '#10b981';
    ctx.fillRect(px - 1, 0, 2.5, height);
  }, [
    waveformPeaks,
    studioTimeSec,
    studioDurationSec,
    lines,
    activeSyncIndex,
    isLight,
    selectedSong?.duration,
  ]);

  // Confidence & Quality Control Diagnostics
  const confidenceCounts = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let locked = 0;
    lines.forEach((l) => {
      if (l.manuallyEdited) locked += 1;
      if (l.confidence === 'high') high += 1;
      else if (l.confidence === 'medium') medium += 1;
      else if (l.confidence === 'low') low += 1;
    });
    return { high, medium, low, uncertain: medium + low, locked };
  }, [lines]);

  const effectiveAudioDurationMs = useMemo(() => {
    const studioMs = studioDurationSec > 0 ? Math.round(studioDurationSec * 1000) : 0;
    const aiMs = aiTotalAudioMs > 0 ? Math.round(aiTotalAudioMs) : 0;
    const catalogMs = Math.round(parseTrackDurationSec(selectedSong?.duration) * 1000);
    if (studioMs > 0 && aiMs > 0) {
      return Math.min(studioMs, aiMs);
    }
    return studioMs || aiMs || catalogMs || 0;
  }, [studioDurationSec, aiTotalAudioMs, selectedSong?.duration]);

  const qcDiagnostics = useMemo(() => {
    const warnings: string[] = [];
    if (lines.length === 0) {
      return {
        warnings: ['Paste or type song lyrics to generate synchronizable lines.'],
        missingCount: 0,
        invalidTimedCount: 0,
        incompleteCount: 0,
        missingIds: [] as string[],
        invalidTimedIds: [] as string[],
        incompleteIds: [] as string[],
      };
    }
    const inspection = inspectLyricSegmentIssues(lines, effectiveAudioDurationMs);
    const missingEndOnlyIds = lines
      .filter(
        (l) =>
          typeof l.startMs === 'number' &&
          typeof l.endMs !== 'number' &&
          !inspection.incompleteIds.includes(l.id)
      )
      .map((l) => l.id);
    const allIncompleteIds = [...inspection.incompleteIds, ...missingEndOnlyIds];

    if (inspection.missingIds.length > 0) {
      warnings.push(
        `${inspection.missingIds.length} line${
          inspection.missingIds.length === 1 ? ' is' : 's are'
        } missing a timestamp.`
      );
    }
    for (const issue of inspection.issues.slice(0, 6)) {
      if (issue.kind !== 'missing_start' && !warnings.includes(issue.message)) {
        warnings.push(issue.message);
      }
    }
    if (confidenceCounts.low > 0) {
      warnings.push(
        `${confidenceCounts.low} line${
          confidenceCounts.low === 1 ? ' has' : 's have'
        } low AI confidence — audition and adjust before submitting.`
      );
    }
    return {
      warnings,
      missingCount: inspection.missingIds.length,
      invalidTimedCount: inspection.invalidTimedIds.length + missingEndOnlyIds.length,
      incompleteCount: allIncompleteIds.length,
      missingIds: inspection.missingIds,
      invalidTimedIds: [...inspection.invalidTimedIds, ...missingEndOnlyIds],
      incompleteIds: allIncompleteIds,
    };
  }, [lines, effectiveAudioDurationMs, confidenceCounts.low]);

  // Pause studio audio automatically if listener starts main site music/video while minimized
  useEffect(() => {
    const onPauseStudio = () => {
      const audio = studioAudioRef.current;
      if (audio && !audio.paused) {
        audio.pause();
      }
      setStudioPlaying(false);
    };
    window.addEventListener('kfx:pause-karaoke-studio-audio', onPauseStudio);
    return () => window.removeEventListener('kfx:pause-karaoke-studio-audio', onPauseStudio);
  }, []);

  const toggleStudioPlay = () => {
    const audio = studioAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      pauseMainPlayersForStudio();
      if (globalPlayerPlaying) {
        toggleGlobalPlayer();
      }
      audio.playbackRate = studioPlaybackRate;
      audio
        .play()
        .then(() => setStudioPlaying(true))
        .catch(() => {
          pushToast('Unable to start studio audio playback for this track.', 'warning');
        });
    } else {
      audio.pause();
      setStudioPlaying(false);
    }
  };

  const seekStudioSec = (sec: number) => {
    const audio = studioAudioRef.current;
    const effDur = studioDurationSec || parseTrackDurationSec(selectedSong?.duration) || 600;
    const clamped = Math.min(effDur, Math.max(0, sec));
    if (audio) {
      audio.currentTime = clamped;
    }
    setStudioTimeSec(clamped);
  };

  const playFromTimestampMs = (ms: number | null | undefined, leadInSec = 0.25) => {
    if (typeof ms !== 'number') return;
    seekStudioSec(Math.max(0, ms / 1000 - leadInSec));
    const audio = studioAudioRef.current;
    if (audio && audio.paused) {
      pauseMainPlayersForStudio();
      if (globalPlayerPlaying) toggleGlobalPlayer();
      audio.playbackRate = studioPlaybackRate;
      void audio
        .play()
        .then(() => setStudioPlaying(true))
        .catch(() => {});
    }
  };

  // ==========================================================================
  // AI SYNC ASSISTANT EXECUTION (FULL SONG OR SELECTED SECTION / SINGLE LINE)
  // ==========================================================================
  const handleRunAiSyncAssistant = useCallback(
    async (opts?: {
      targetIdsOverride?: string[];
      sourcePlainText?: string;
      workingLinesOverride?: KaraokeLyricLine[];
      preserveValidLines?: boolean;
      resumeFromCheckpoint?: boolean;
      retrySegmentIndex?: number | null;
      restartFresh?: boolean;
    }) => {
      if (!selectedSong) return;
      if (!firebaseUser) {
        pushToast('Please sign in to your artist account to run AI Sync Assistant.', 'warning');
        return;
      }
      if (aiProcessing || aiRunInFlightRef.current) return;
      aiRunInFlightRef.current = true;
      try {

      // Ensure lines are prepared from plainLyrics if artist clicked "AI Sync Assistant" straight from Text Mode
      let workingLines = opts?.workingLinesOverride ?? lines;
      const workingPlain = (opts?.sourcePlainText ?? plainLyrics).trim();
      if (workingLines.length === 0 && workingPlain.length > 0) {
        workingLines = buildLinesFromPlainText(workingPlain, []);
        setLines(workingLines);
      }

      if (workingLines.length === 0) {
        setStudioMode('text');
        pushToast(
          'Enter or paste your song lyrics first, then click "AI Sync Assistant".',
          'warning'
        );
        return;
      }

      const isResuming = Boolean(opts?.resumeFromCheckpoint && !opts?.restartFresh);
      const isFreshRestart = Boolean(opts?.restartFresh);

      if (isFreshRestart) {
        try {
          window.localStorage.removeItem(`kfx_aisync_ckpt_${selectedSong.id}`);
        } catch {
          // ignore storage remove error
        }
        setAiSavedCheckpoint(null);
      }

      // Check live Admin AI Sync limits, artist suspension, and KM Coin pricing before starting
      const liveQuota = (await refreshAiQuotaStatus()) || aiQuota;
      if (!isAdmin && liveQuota?.suspended) {
        setStudioMode('ai');
        setAiErrorBanner({
          message:
            liveQuota.suspendedReason ||
            'AI Lyrics Synchronization is temporarily paused on your artist profile. You can continue using Tap-to-Sync and Manual Editing.',
          canFallbackToTap: true,
        });
        return;
      }

      const effectiveDurationSec =
        effectiveAudioDurationMs > 0
          ? effectiveAudioDurationMs / 1000
          : studioDurationSec || parseTrackDurationSec(selectedSong.duration) || 0;
      const maxDurSec = liveQuota?.maxDurationSec || karaokeAiConfig.maxDurationSec || 600;
      if (effectiveDurationSec > maxDurSec) {
        setStudioMode('ai');
        setAiErrorBanner({
          message: `Song duration (${Math.round(
            effectiveDurationSec
          )}s) exceeds the maximum configured AI Sync duration (${maxDurSec}s / ${(
            maxDurSec / 60
          ).toFixed(1)} min). Use Tap-to-Sync or Manual Editing instead.`,
          canFallbackToTap: true,
        });
        return;
      }

      let prePaidTxId: string | undefined;
      let prePaidCoins = 0;
      const pricingRule = liveQuota?.pricing;
      const skipChargeBecauseResuming = Boolean(
        isResuming && aiSavedCheckpoint && aiSavedCheckpoint.completedSegments > 0
      );

      if (
        !isAdmin &&
        !skipChargeBecauseResuming &&
        pricingRule?.shouldCharge &&
        pricingRule.amountCoins > 0
      ) {
        const currentCoins = Number(currentProfile?.kmCoins || 0);
        if (currentCoins < pricingRule.amountCoins) {
          pushToast(
            `Insufficient KM Coins: ${pricingRule.amountCoins} KM Coins required for AI Sync (Balance: ${currentCoins.toFixed(
              2
            )} KM Coins).`,
            'warning'
          );
          return;
        }
        const confirmedCharge = await requestConfirmation({
          title: 'Confirm AI Sync Coin Charge',
          message: `Running AI Sync Assistant on "${selectedSong.title}" costs ${
            pricingRule.amountCoins
          } KM Coins (${pricingRule.chargeMode.replace(/_/g, ' ')}).${
            pricingRule.failedRequestRefund
              ? ' Automatic refund is enabled if synchronization fails.'
              : ''
          } Proceed?`,
          confirmLabel: `Run AI Sync (${pricingRule.amountCoins} Coins)`,
          cancelLabel: 'Cancel',
          tone: 'warning',
        });
        if (!confirmedCharge) return;

        if (
          pricingRule.chargeMode === 'per_request' ||
          pricingRule.chargeMode === 'per_song'
        ) {
          const chargeRes = await chargeCoinsForAiSync(
            selectedSong.id,
            selectedSong.title,
            pricingRule.amountCoins
          );
          if (!chargeRes.ok || !chargeRes.txId) {
            pushToast(chargeRes.error || 'Could not complete KM Coin payment for AI Sync.', 'error');
            return;
          }
          prePaidTxId = chargeRes.txId;
          prePaidCoins = pricingRule.amountCoins;
          activePrePaidTxRef.current = {
            txId: chargeRes.txId,
            coins: pricingRule.amountCoins,
            songId: selectedSong.id,
            title: selectedSong.title,
          };
        }
      }

      const targetIds =
        opts?.targetIdsOverride && opts.targetIdsOverride.length > 0
          ? opts.targetIdsOverride
          : undefined;

      setStudioMode('ai');
      setAiErrorBanner(null);
      setAiProcessing(true);
      setAiProgressPct(isResuming && aiSavedCheckpoint ? Math.max(10, Math.round((aiSavedCheckpoint.completedSegments / Math.max(1, aiSavedCheckpoint.totalSegments)) * 55)) : 5);
      setAiProgressStage('preparing_audio');
      setAiStageLabel('Preparing audio');
      setAiCurrentAudioMs(isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.currentAudioMs : 0);
      setAiTotalAudioMs(Math.round(effectiveDurationSec * 1000));
      setAiCompletedSegments(isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.completedSegments : 0);
      setAiTotalSegments(isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.totalSegments : 0);
      const initialTargetTotal = targetIds ? targetIds.length : workingLines.length;
      setAiCompletedLines(0);
      setAiTotalLines(initialTargetTotal);
      setAiLinesPct(0);
      setAiSectionLabel(targetIds ? `Selected subset (${targetIds.length} lines)` : 'Preparing full song timeline');
      setAiIsRepairing(false);
      setAiRepairedCount(0);
      setAiProgressMsg(
        isResuming
          ? 'Resuming AI synchronization from last saved segment checkpoint...'
          : 'Preparing audio & authenticating artist session...'
      );

      const abortCtrl = new AbortController();
      aiAbortRef.current = abortCtrl;
      let refundedAlready = false;
      let completed = false;
      let terminalServerError = false;
      let latestCompletedSegs = isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.completedSegments : 0;
      let latestTotalSegs = isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.totalSegments : 0;
      let latestAudioMs = isResuming && aiSavedCheckpoint ? aiSavedCheckpoint.currentAudioMs : 0;
      let latestDurationMs = Math.round(effectiveDurationSec * 1000);

      const waitWithAbort = (ms: number) =>
        new Promise<void>((resolve) => {
          if (abortCtrl.signal.aborted || ms <= 0) {
            resolve();
            return;
          }
          const timer = window.setTimeout(() => {
            abortCtrl.signal.removeEventListener('abort', onAbort);
            resolve();
          }, ms);
          const onAbort = () => {
            window.clearTimeout(timer);
            resolve();
          };
          abortCtrl.signal.addEventListener('abort', onAbort, { once: true });
        });

      const waitForOnlineIfNeeded = async () => {
        if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.onLine !== false) {
          return;
        }
        setAiStageLabel('Waiting for mobile connection');
        setAiProgressMsg('Connection paused — waiting for network signal to resume from saved progress...');
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(() => {
            window.removeEventListener('online', onOnline);
            abortCtrl.signal.removeEventListener('abort', onOnline);
            resolve();
          }, 12_000);
          const onOnline = () => {
            window.clearTimeout(timeout);
            window.removeEventListener('online', onOnline);
            abortCtrl.signal.removeEventListener('abort', onOnline);
            resolve();
          };
          window.addEventListener('online', onOnline, { once: true });
          abortCtrl.signal.addEventListener('abort', onOnline, { once: true });
        });
      };

      const MAX_AUTO_NET_RETRIES = 6;
      let netRetryCount = 0;
      let lastNetworkErrorDetail = '';

      try {
        while (!completed && !terminalServerError && !abortCtrl.signal.aborted) {
          const isAutoReconnectAttempt = netRetryCount > 0;
          const segsBeforeAttempt = latestCompletedSegs;

          if (isAutoReconnectAttempt) {
            await waitForOnlineIfNeeded();
            if (abortCtrl.signal.aborted) break;
            const backoffMs = Math.min(7500, 1500 + (netRetryCount - 1) * 1400);
            setAiStageLabel('Reconnecting & resuming');
            setAiProgressMsg(
              latestTotalSegs > 0
                ? `Weak network detected — reconnecting & continuing from saved checkpoint (${latestCompletedSegs}/${latestTotalSegs} segments saved, retry ${netRetryCount}/${MAX_AUTO_NET_RETRIES})...`
                : `Weak network detected — reconnecting to continue synchronization (retry ${netRetryCount}/${MAX_AUTO_NET_RETRIES})...`
            );
            await waitWithAbort(backoffMs);
            if (abortCtrl.signal.aborted) break;

            // Poll server checkpoint status so any segments completed during server grace window update UI immediately
            try {
              const checkTok = await firebaseUser.getIdToken();
              const statusResp = await fetch(
                resolveApiUrl(`/api/lyrics/ai-sync/status?songId=${encodeURIComponent(selectedSong.id)}`),
                {
                  headers: { Authorization: `Bearer ${checkTok}` },
                  signal: abortCtrl.signal,
                }
              );
              if (statusResp.ok) {
                const statusJson = (await statusResp.json()) as {
                  resumableCheckpoint?: {
                    checkpointId?: string;
                    completedSegments?: number;
                    totalSegments?: number;
                    durationMs?: number;
                  } | null;
                };
                const ck = statusJson?.resumableCheckpoint;
                if (ck && typeof ck.completedSegments === 'number' && ck.completedSegments > latestCompletedSegs) {
                  latestCompletedSegs = ck.completedSegments;
                  if (typeof ck.totalSegments === 'number' && ck.totalSegments > 0) {
                    latestTotalSegs = ck.totalSegments;
                    setAiTotalSegments(ck.totalSegments);
                  }
                  setAiCompletedSegments(ck.completedSegments);
                  if (latestTotalSegs > 0) {
                    setAiProgressPct(
                      Math.max(12, Math.min(68, 18 + Math.round((latestCompletedSegs / latestTotalSegs) * 48)))
                    );
                  }
                }
              }
            } catch {
              // Non-blocking status sync before reconnect stream
            }
          }

          let nonStreamRawBody = '';
          let respStatus = 0;
          let respOk = true;

          try {
            const idToken = await firebaseUser.getIdToken(isAutoReconnectAttempt && netRetryCount >= 2);
            const shouldResumeNow = isAutoReconnectAttempt || isResuming || latestCompletedSegs > 0;
            const resp = await fetch(resolveApiUrl('/api/lyrics/ai-sync'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                songId: selectedSong.id,
                language,
                wordSyncEnabled,
                preserveManualLocks: opts?.preserveValidLines ? true : preserveManualLocks,
                clientDurationSec: effectiveDurationSec,
                clientEnergyBuckets: waveformPeaks.length >= 20 ? waveformPeaks : undefined,
                targetLineIds: targetIds,
                lines: workingLines,
                resumeFromCheckpoint: shouldResumeNow,
                restartFresh: isAutoReconnectAttempt ? false : isFreshRestart,
                ...(!isAutoReconnectAttempt && typeof opts?.retrySegmentIndex === 'number'
                  ? { retrySegmentIndex: opts.retrySegmentIndex }
                  : {}),
                ...(prePaidTxId ? { paymentTxId: prePaidTxId } : {}),
              }),
              signal: abortCtrl.signal,
            });

            respStatus = resp.status;
            respOk = resp.ok;

            if (!resp.body) {
              throw new Error('Streaming response body unavailable from server.');
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let streamDone = false;

            while (!streamDone) {
              const { done, value } = await reader.read();
              if (done) {
                streamDone = true;
                buffer += decoder.decode();
              } else {
                buffer += decoder.decode(value, { stream: true });
              }
              const rawEvents = buffer.split('\n');
              buffer = streamDone ? '' : rawEvents.pop() || '';

              for (const rawLine of rawEvents) {
                const trimmed = rawLine.trim();
                if (!trimmed) continue;
                let ev: Record<string, unknown>;
                try {
                  ev = JSON.parse(trimmed) as Record<string, unknown>;
                } catch {
                  if (nonStreamRawBody.length < 400) {
                    nonStreamRawBody += ` ${trimmed}`;
                  }
                  continue;
                }
                if (!ev.type && typeof ev.error === 'string' && !resp.ok) {
                  ev = { ...ev, type: 'error' };
                }

                if (ev.type === 'heartbeat') {
                  if (typeof ev.stageLabel === 'string' && ev.stageLabel) {
                    setAiStageLabel(ev.stageLabel);
                  }
                  if (typeof ev.currentAudioMs === 'number') {
                    latestAudioMs = ev.currentAudioMs;
                    setAiCurrentAudioMs(ev.currentAudioMs);
                  }
                  if (typeof ev.totalAudioMs === 'number' && ev.totalAudioMs > 0) {
                    latestDurationMs = ev.totalAudioMs;
                    setAiTotalAudioMs(ev.totalAudioMs);
                  }
                  if (typeof ev.completedSegments === 'number') {
                    latestCompletedSegs = Math.max(latestCompletedSegs, ev.completedSegments);
                    setAiCompletedSegments(latestCompletedSegs);
                  }
                  if (typeof ev.totalSegments === 'number' && ev.totalSegments > 0) {
                    latestTotalSegs = ev.totalSegments;
                    setAiTotalSegments(ev.totalSegments);
                  }
                  if (typeof ev.completedLines === 'number') {
                    setAiCompletedLines(ev.completedLines);
                  }
                  if (typeof ev.totalLines === 'number' && ev.totalLines > 0) {
                    setAiTotalLines(ev.totalLines);
                  }
                  if (typeof ev.linesPercent === 'number') {
                    setAiLinesPct(Math.max(0, Math.min(99, ev.linesPercent)));
                  }
                  if (typeof ev.currentSectionLabel === 'string' && ev.currentSectionLabel) {
                    setAiSectionLabel(ev.currentSectionLabel);
                  }
                  if (typeof ev.isRepairingMissing === 'boolean') {
                    setAiIsRepairing(ev.isRepairingMissing);
                  }
                  if (typeof ev.repairedLinesCount === 'number') {
                    setAiRepairedCount(ev.repairedLinesCount);
                  }
                } else if (ev.type === 'segment_checkpoint') {
                  const cSegs = Number(ev.completedSegments || 0);
                  const tSegs = Number(ev.totalSegments || 0);
                  const curMs = Number(ev.currentAudioMs || 0);
                  const totMs = Number(ev.totalAudioMs || latestDurationMs || 0);
                  latestCompletedSegs = Math.max(latestCompletedSegs, cSegs);
                  latestTotalSegs = tSegs || latestTotalSegs;
                  latestAudioMs = Math.max(latestAudioMs, curMs);
                  latestDurationMs = totMs || latestDurationMs;
                  setAiCompletedSegments(latestCompletedSegs);
                  setAiTotalSegments(latestTotalSegs);
                  setAiCurrentAudioMs(latestAudioMs);
                  setAiTotalAudioMs(latestDurationMs);

                  const ckptPayload: AiSyncCheckpointInfo = {
                    checkpointId: typeof ev.checkpointId === 'string' ? ev.checkpointId : undefined,
                    songId: selectedSong.id,
                    completedSegments: latestCompletedSegs,
                    totalSegments: latestTotalSegs,
                    currentAudioMs: latestAudioMs,
                    totalAudioMs: latestDurationMs,
                    failedSegmentIndex: null,
                    updatedAtMs: Date.now(),
                  };
                  setAiSavedCheckpoint(ckptPayload);
                  try {
                    window.localStorage.setItem(
                      `kfx_aisync_ckpt_${selectedSong.id}`,
                      JSON.stringify(ckptPayload)
                    );
                  } catch {
                    // ignore storage quota
                  }
                } else if (ev.type === 'progress') {
                  setAiProgressStage(String(ev.stage || 'processing_segments'));
                  if (typeof ev.stageLabel === 'string' && ev.stageLabel) {
                    setAiStageLabel(ev.stageLabel);
                  }
                  // Never display 100% until validation & 'complete' event arrive
                  setAiProgressPct(Math.max(5, Math.min(99, Number(ev.percent || 30))));
                  setAiProgressMsg(String(ev.message || 'Analysing song audio...'));
                  if (typeof ev.currentAudioMs === 'number') {
                    latestAudioMs = ev.currentAudioMs;
                    setAiCurrentAudioMs(ev.currentAudioMs);
                  }
                  if (typeof ev.totalAudioMs === 'number' && ev.totalAudioMs > 0) {
                    latestDurationMs = ev.totalAudioMs;
                    setAiTotalAudioMs(ev.totalAudioMs);
                  }
                  if (typeof ev.completedSegments === 'number') {
                    latestCompletedSegs = Math.max(latestCompletedSegs, ev.completedSegments);
                    setAiCompletedSegments(latestCompletedSegs);
                  }
                  if (typeof ev.totalSegments === 'number' && ev.totalSegments > 0) {
                    latestTotalSegs = ev.totalSegments;
                    setAiTotalSegments(ev.totalSegments);
                  }
                  if (typeof ev.completedLines === 'number') {
                    setAiCompletedLines(ev.completedLines);
                  }
                  if (typeof ev.totalLines === 'number' && ev.totalLines > 0) {
                    setAiTotalLines(ev.totalLines);
                  }
                  if (typeof ev.linesPercent === 'number') {
                    setAiLinesPct(Math.max(0, Math.min(99, ev.linesPercent)));
                  }
                  if (typeof ev.currentSectionLabel === 'string' && ev.currentSectionLabel) {
                    setAiSectionLabel(ev.currentSectionLabel);
                  }
                  if (typeof ev.isRepairingMissing === 'boolean') {
                    setAiIsRepairing(ev.isRepairingMissing);
                  } else {
                    setAiIsRepairing(ev.stage === 'repairing_timestamps');
                  }
                  if (typeof ev.repairedLinesCount === 'number') {
                    setAiRepairedCount(ev.repairedLinesCount);
                  }
                } else if (ev.type === 'error') {
                  const errCode = String(ev.code || '');
                  const errCompleted =
                    typeof ev.completedSegments === 'number'
                      ? Math.max(latestCompletedSegs, ev.completedSegments)
                      : latestCompletedSegs;
                  const errTotal =
                    typeof ev.totalSegments === 'number' ? ev.totalSegments : latestTotalSegs;
                  const failedSegIdx =
                    typeof ev.failedSegmentIndex === 'number' ? ev.failedSegmentIndex : null;
                  const canResume = Boolean(ev.canResumeFromCheckpoint || errCompleted > 0);
                  latestCompletedSegs = errCompleted;
                  if (errTotal > 0) latestTotalSegs = errTotal;

                  if (canResume && errTotal > 0) {
                    const savedCkpt: AiSyncCheckpointInfo = {
                      checkpointId: typeof ev.checkpointId === 'string' ? ev.checkpointId : undefined,
                      songId: selectedSong.id,
                      completedSegments: errCompleted,
                      totalSegments: errTotal,
                      currentAudioMs:
                        typeof ev.currentAudioMs === 'number' ? ev.currentAudioMs : latestAudioMs,
                      totalAudioMs:
                        typeof ev.totalAudioMs === 'number' ? ev.totalAudioMs : latestDurationMs,
                      failedSegmentIndex: failedSegIdx,
                      updatedAtMs: Date.now(),
                    };
                    setAiSavedCheckpoint(savedCkpt);
                    try {
                      window.localStorage.setItem(
                        `kfx_aisync_ckpt_${selectedSong.id}`,
                        JSON.stringify(savedCkpt)
                      );
                    } catch {
                      // ignore storage quota
                    }
                  }

                  // Automatically retry recoverable server-side segment/provider interruptions before giving up
                  const isTransientServerPause =
                    canResume &&
                    (errCode === 'SEGMENT_PROCESSING_FAILED' ||
                      errCode === 'ALIGNMENT_FAILED' ||
                      errCode === 'TIMELINE_VALIDATION_FAILED' ||
                      errCode === 'AUDIO_NETWORK_TIMEOUT');

                  if (isTransientServerPause && netRetryCount < MAX_AUTO_NET_RETRIES) {
                    lastNetworkErrorDetail = String(ev.error || 'Temporary connection interruption.');
                    break;
                  }

                  terminalServerError = true;
                  // Unconditional automatic refund: NEVER charge users for failed or incomplete synchronization jobs!
                  const shouldRefund =
                    !refundedAlready && Boolean(prePaidTxId && prePaidCoins > 0);
                  if (shouldRefund && prePaidTxId) {
                    refundedAlready = true;
                    activePrePaidTxRef.current = null;
                    await refundCoinsForFailedAiSync(
                      selectedSong.id,
                      selectedSong.title,
                      prePaidTxId,
                      prePaidCoins,
                      typeof ev.telemetryEventId === 'string' ? ev.telemetryEventId : undefined
                    );
                  }
                  setAiErrorBanner({
                    message: String(
                      ev.error ||
                        'Could not complete AI synchronization. You can retry the failed segment or switch to Tap-to-Sync.'
                    ),
                    canFallbackToTap: ev.canFallbackToTap !== false,
                    lastTargetIds: targetIds,
                    canResumeFromCheckpoint: canResume,
                    failedSegmentIndex: failedSegIdx,
                    completedSegments: errCompleted,
                    totalSegments: errTotal,
                  });
                  setAiProcessing(false);
                  void refreshAiQuotaStatus();
                  return;
                } else if (ev.type === 'complete' && Array.isArray(ev.syncedLines)) {
                  completed = true;
                  activePrePaidTxRef.current = null;
                  const summaryObj = (ev.summary || null) as AiSyncSummaryReport | null;
                  const serverDurMs = Number(summaryObj?.durationMs || latestDurationMs || 0);
                  const resolvedCompleteDurMs =
                    serverDurMs > 0 && effectiveAudioDurationMs > 0
                      ? Math.min(serverDurMs, effectiveAudioDurationMs)
                      : serverDurMs || effectiveAudioDurationMs || Math.round(effectiveDurationSec * 1000);

                  const clientValidated = sanitizeAndValidateLyricSegments(
                    ev.syncedLines as KaraokeLyricLine[],
                    {
                      audioDurationMs: resolvedCompleteDurMs,
                      preserveLockedLines: true,
                      allowUntimedLines: false,
                    }
                  );
                  const nextSyncedLines = clientValidated.lines;
                  const nextPlain = nextSyncedLines.map((l) => l.text).join('\n');
                  if (ev.quota) {
                    setAiQuota((prev) => ({
                      ...(prev || {}),
                      ...(ev.quota as AiSyncQuotaInfo),
                    }));
                  }

                  // Clear temporary segment checkpoint & error banner upon validated 100% completion
                  setAiErrorBanner(null);
                  setAiSavedCheckpoint(null);
                  try {
                    window.localStorage.removeItem(`kfx_aisync_ckpt_${selectedSong.id}`);
                  } catch {
                    // ignore storage remove error
                  }

                  // Handle post-completion charge when chargeMode === 'per_successful_sync'
                  const postCoinsDue = ev.requiresPostSuccessCoinCharge
                    ? Number(ev.postSuccessCoinCost || 0)
                    : Number(ev.postChargeCoinsRequired || 0);
                  if (!isAdmin && postCoinsDue > 0 && !prePaidTxId) {
                    const postCharge = await chargeCoinsForAiSync(
                      selectedSong.id,
                      selectedSong.title,
                      postCoinsDue
                    );
                    if (postCharge.ok && postCharge.txId) {
                      try {
                        await fetch(resolveApiUrl('/api/lyrics/ai-sync/record-billing'), {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${idToken}`,
                          },
                          body: JSON.stringify({
                            kind: 'charge',
                            txId: postCharge.txId,
                            eventId: ev.telemetryEventId,
                            songId: selectedSong.id,
                          }),
                        });
                      } catch {
                        // non-blocking billing log
                      }
                    }
                  }

                  // Save previous state onto Undo stack AND Version History before applying AI result
                  pushUndoSnapshot(plainLyrics, workingLines, wordSyncEnabled, activeSyncMethod);
                  if (workingLines.some((l) => typeof l.startMs === 'number')) {
                    recordVersionSnapshot(
                      selectedSong.id,
                      'Before AI Sync Run',
                      plainLyrics || nextPlain,
                      workingLines,
                      wordSyncEnabled,
                      activeSyncMethod
                    );
                  }

                  setLines(nextSyncedLines);
                  setPlainLyrics(nextPlain);
                  setActiveSyncMethod(wordSyncEnabled ? 'word' : 'ai');
                  setAiSummary(
                    summaryObj
                      ? {
                          ...summaryObj,
                          durationMs: resolvedCompleteDurMs || summaryObj.durationMs,
                        }
                      : null
                  );
                  if (resolvedCompleteDurMs > 0) {
                    setAiCurrentAudioMs(resolvedCompleteDurMs);
                    setAiTotalAudioMs(resolvedCompleteDurMs);
                  }
                  if (summaryObj?.totalSegments) {
                    setAiCompletedSegments(summaryObj.totalSegments);
                    setAiTotalSegments(summaryObj.totalSegments);
                  }
                  const syncedCountDone = nextSyncedLines.filter((l) => typeof l.startMs === 'number').length;
                  setAiCompletedLines(syncedCountDone);
                  setAiTotalLines(nextSyncedLines.length);
                  setAiLinesPct(
                    nextSyncedLines.length > 0
                      ? Math.round((syncedCountDone / nextSyncedLines.length) * 100)
                      : 100
                  );
                  setAiSectionLabel('Full song timeline verified');
                  setAiIsRepairing(false);
                  setAiRepairedCount(
                    (typeof ev.repairedLinesCount === 'number' ? ev.repairedLinesCount : 0) +
                      clientValidated.correctedLineCount
                  );
                  setAiStageLabel('Synchronization complete');
                  setAiProgressPct(100);
                  setAiProgressMsg(String(ev.message || 'AI synchronization complete!'));

                  recordVersionSnapshot(
                    selectedSong.id,
                    targetIds
                      ? `AI Section Re-sync (${targetIds.length} line${targetIds.length === 1 ? '' : 's'})`
                      : `AI Sync Draft (${nextSyncedLines.length} lines)`,
                    nextPlain,
                    nextSyncedLines,
                    wordSyncEnabled,
                    'ai'
                  );

                  // Requirement 8: Save AI-generated synchronization as a DRAFT (never auto-publish!)
                  void saveSongLyricsDraft({
                    songId: selectedSong.id,
                    plainLyrics: nextPlain,
                    lines: nextSyncedLines,
                    wordSyncEnabled,
                    synchronizationMethod: 'ai',
                    language,
                    markSynced: false,
                    silentToast: true,
                    audioDurationMs: resolvedCompleteDurMs,
                  }).then((savedOk) => {
                    if (savedOk) {
                      setBaselineSig(
                        computeStudioLinesSignature(nextPlain, nextSyncedLines, wordSyncEnabled)
                      );
                    }
                  });
                  void refreshAiQuotaStatus();

                  const uncertainTotal =
                    (summaryObj?.mediumCount || 0) + (summaryObj?.lowCount || 0);
                  pushToast(
                    uncertainTotal > 0
                      ? `Complete song synced (00:00 → ${formatMmSsClock(
                          summaryObj?.durationMs || latestDurationMs
                        )})! ${summaryObj?.highCount || 0} high-confidence lines, ${uncertainTotal} flagged for review.`
                      : `Complete song synced (00:00 → ${formatMmSsClock(
                          summaryObj?.durationMs || latestDurationMs
                        )})! Play the song to audition your synchronized lyrics.`,
                    'success'
                  );
                }
              }
            }
          } catch (attemptErr) {
            if ((attemptErr as { name?: string })?.name === 'AbortError' || abortCtrl.signal.aborted) {
              throw attemptErr;
            }
            const rawMsg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr || '');
            lastNetworkErrorDetail =
              /network\s*error|failed to fetch|load failed|networkerror/i.test(rawMsg)
                ? 'Mobile data or Wi-Fi connection dropped during audio synchronization.'
                : rawMsg;
          }

          if (completed || terminalServerError || abortCtrl.signal.aborted) {
            break;
          }

          // Do not spin-retry non-transient HTTP auth/validation rejections without stream events
          if (!respOk && (respStatus === 401 || respStatus === 402 || respStatus === 403 || respStatus === 422)) {
            lastNetworkErrorDetail = nonStreamRawBody.trim()
              ? `AI studio request rejected (HTTP ${respStatus}).`
              : `Could not authorize AI studio request (HTTP ${respStatus}).`;
            break;
          }

          // Reset retry counter whenever new segments were saved on this attempt so slow connections always reach 100%!
          if (latestCompletedSegs > segsBeforeAttempt) {
            netRetryCount = 1;
          } else {
            netRetryCount += 1;
          }

          if (netRetryCount > MAX_AUTO_NET_RETRIES) {
            break;
          }
        }

        if (!completed && !terminalServerError && !abortCtrl.signal.aborted) {
          const canResumeDrop = latestCompletedSegs > 0;
          if (!refundedAlready && prePaidTxId && prePaidCoins > 0) {
            refundedAlready = true;
            activePrePaidTxRef.current = null;
            await refundCoinsForFailedAiSync(
              selectedSong.id,
              selectedSong.title,
              prePaidTxId,
              prePaidCoins
            );
          }
          setAiErrorBanner({
            message: canResumeDrop
              ? `Connection stayed offline after saving ${latestCompletedSegs}/${latestTotalSegs} audio segment(s). Any pre-charged KM Coins were automatically refunded — once your internet stabilizes, tap "Retry Failed Segment" to finish from Segment ${Math.min(
                  latestTotalSegs,
                  latestCompletedSegs + 1
                )}.`
              : `${
                  lastNetworkErrorDetail || 'Internet connection stayed unstable after automatic reconnect attempts.'
                } Your lyrics are untouched — check your signal and tap "Retry AI Sync" or use Tap-to-Sync.`,
            canFallbackToTap: true,
            lastTargetIds: targetIds,
            canResumeFromCheckpoint: canResumeDrop,
            completedSegments: latestCompletedSegs,
            totalSegments: latestTotalSegs,
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || abortCtrl.signal.aborted) {
          if (!completed && !refundedAlready && prePaidTxId && prePaidCoins > 0) {
            refundedAlready = true;
            activePrePaidTxRef.current = null;
            await refundCoinsForFailedAiSync(
              selectedSong.id,
              selectedSong.title,
              prePaidTxId,
              prePaidCoins
            );
          }
          pushToast('AI Sync Assistant cancelled. Saved checkpoints and lyrics were preserved.', 'info');
        } else {
          const canResumeNet = latestCompletedSegs > 0;
          if (!refundedAlready && prePaidTxId && prePaidCoins > 0) {
            refundedAlready = true;
            activePrePaidTxRef.current = null;
            await refundCoinsForFailedAiSync(
              selectedSong.id,
              selectedSong.title,
              prePaidTxId,
              prePaidCoins
            );
          }
          setAiErrorBanner({
            message: canResumeNet
              ? `Network interruption after completing ${latestCompletedSegs}/${latestTotalSegs} segment(s). Any pre-charged KM Coins were automatically refunded — tap "Retry Failed Segment" to continue without starting over.`
              : 'Internet connection interrupted during AI audio analysis. Check your connection and tap "Retry AI Sync", or switch to Tap-to-Sync.',
            canFallbackToTap: true,
            lastTargetIds: targetIds,
            canResumeFromCheckpoint: canResumeNet,
            completedSegments: latestCompletedSegs,
            totalSegments: latestTotalSegs,
          });
        }
      } finally {
        setAiProcessing(false);
        aiAbortRef.current = null;
      }
      } finally {
        aiRunInFlightRef.current = false;
      }
    },
    [
      selectedSong,
      firebaseUser,
      aiProcessing,
      lines,
      plainLyrics,
      aiSavedCheckpoint,
      refreshAiQuotaStatus,
      aiQuota,
      isAdmin,
      studioDurationSec,
      effectiveAudioDurationMs,
      karaokeAiConfig,
      currentProfile?.kmCoins,
      requestConfirmation,
      chargeCoinsForAiSync,
      refundCoinsForFailedAiSync,
      language,
      wordSyncEnabled,
      preserveManualLocks,
      waveformPeaks,
      activeSyncMethod,
      pushUndoSnapshot,
      recordVersionSnapshot,
      saveSongLyricsDraft,
      pushToast,
    ]
  );

  const handleCancelAiSync = useCallback(
    async (clearCheckpoint = false) => {
      aiAbortRef.current?.abort();
      setAiProcessing(false);
      const pendingPrePaid = activePrePaidTxRef.current;
      if (pendingPrePaid) {
        activePrePaidTxRef.current = null;
        await refundCoinsForFailedAiSync(
          pendingPrePaid.songId,
          pendingPrePaid.title,
          pendingPrePaid.txId,
          pendingPrePaid.coins
        );
      }
      if (selectedSong && firebaseUser) {
        if (clearCheckpoint) {
          setAiSavedCheckpoint(null);
          try {
            window.localStorage.removeItem(`kfx_aisync_ckpt_${selectedSong.id}`);
          } catch {
            // ignore storage remove error
          }
        }
        try {
          const idToken = await firebaseUser.getIdToken();
          await fetch(resolveApiUrl('/api/lyrics/ai-sync/cancel'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              songId: selectedSong.id,
              clearCheckpoint,
            }),
          });
        } catch {
          // non-blocking server job cleanup
        }
      }
    },
    [selectedSong, firebaseUser, refundCoinsForFailedAiSync]
  );

  const handleRetryFailedSegment = useCallback(() => {
    const failedIdx =
      typeof aiErrorBanner?.failedSegmentIndex === 'number'
        ? aiErrorBanner.failedSegmentIndex
        : typeof aiSavedCheckpoint?.failedSegmentIndex === 'number'
        ? aiSavedCheckpoint.failedSegmentIndex
        : null;
    const canResume = Boolean(
      aiErrorBanner?.canResumeFromCheckpoint ||
        (aiSavedCheckpoint && aiSavedCheckpoint.completedSegments > 0) ||
        typeof failedIdx === 'number'
    );
    void handleRunAiSyncAssistant({
      targetIdsOverride: aiErrorBanner?.lastTargetIds,
      resumeFromCheckpoint: canResume,
      retrySegmentIndex: failedIdx,
      preserveValidLines: Boolean(aiErrorBanner?.lastTargetIds?.length),
    });
  }, [aiErrorBanner, aiSavedCheckpoint, handleRunAiSyncAssistant]);

  // Mode 2: Tap-to-Synchronize using ACTUAL audio.currentTime (marks tapped line as manuallyEdited)
  const handleTapSyncCurrentLine = useCallback(() => {
    if (lines.length === 0) return;
    const audio = studioAudioRef.current;
    if (audio && audio.paused) {
      toggleStudioPlay();
    }
    const rawNowMs = Math.max(
      0,
      Math.round(((audio ? audio.currentTime : studioTimeSec) || 0) * 1000)
    );
    const exactNowMs = clampSingleTimestampMs(rawNowMs, effectiveAudioDurationMs, 60);
    const targetIdx = Math.min(lines.length - 1, Math.max(0, activeSyncIndex));
    const defaultEndMs =
      effectiveAudioDurationMs > 0
        ? Math.min(effectiveAudioDurationMs, Math.max(exactNowMs + 60, exactNowMs + 2800))
        : exactNowMs + 2800;

    pushUndoSnapshot();
    setActiveSyncMethod(wordSyncEnabled ? 'word' : 'tap');
    setLines((prev) =>
      prev.map((ln, idx) => {
        if (idx === targetIdx) {
          const existingValidEnd =
            typeof ln.endMs === 'number' &&
            ln.endMs > exactNowMs &&
            (effectiveAudioDurationMs <= 0 || ln.endMs <= effectiveAudioDurationMs)
              ? ln.endMs
              : defaultEndMs;
          return {
            ...ln,
            startMs: exactNowMs,
            endMs: existingValidEnd,
            manuallyEdited: true,
            confidence: 'high',
            confidenceNote: 'Manually tapped by artist',
          };
        }
        if (idx === targetIdx - 1 && typeof ln.startMs === 'number' && exactNowMs > ln.startMs) {
          return {
            ...ln,
            endMs:
              effectiveAudioDurationMs > 0
                ? Math.min(effectiveAudioDurationMs, exactNowMs)
                : exactNowMs,
          };
        }
        return ln;
      })
    );

    // Deduce that the artist has clicked Set Timestamp / tapped sync:
    artistClickedSetTimestampRef.current = true;

    if (targetIdx < lines.length - 1) {
      const nextIdx = targetIdx + 1;
      setActiveSyncIndex(nextIdx);
      scrollToLineIndex(nextIdx);
    }
  }, [
    lines,
    activeSyncIndex,
    studioTimeSec,
    effectiveAudioDurationMs,
    wordSyncEnabled,
    pushUndoSnapshot,
    scrollToLineIndex,
  ]);

  // Keyboard Spacebar support when in Tap Mode (outside inputs/textareas)
  useEffect(() => {
    if (!selectedSong || studioMode !== 'tap') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTapSyncCurrentLine();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSong, studioMode, handleTapSyncCurrentLine]);

  // Word-by-word initializer & tapper
  const initializeWordsForLine = (line: KaraokeLyricLine): KaraokeWordTiming[] => {
    const rawWords = line.text.trim().split(/\s+/).filter(Boolean);
    const baseStart = clampSingleTimestampMs(
      typeof line.startMs === 'number' ? line.startMs : Math.round(studioTimeSec * 1000),
      effectiveAudioDurationMs,
      Math.max(60, rawWords.length * 40)
    );
    const rawEnd =
      typeof line.endMs === 'number' && line.endMs > baseStart
        ? line.endMs
        : baseStart + rawWords.length * 420;
    const baseEnd =
      effectiveAudioDurationMs > 0
        ? Math.min(effectiveAudioDurationMs, Math.max(baseStart + rawWords.length * 20, rawEnd))
        : rawEnd;
    const step = Math.max(
      20,
      Math.floor(Math.max(rawWords.length * 20, baseEnd - baseStart) / Math.max(1, rawWords.length))
    );
    return rawWords.map((word, idx) => {
      const wStart = baseStart + idx * step;
      const wEnd =
        idx === rawWords.length - 1
          ? Math.max(wStart + 20, baseEnd)
          : Math.max(wStart + 20, baseStart + (idx + 1) * step);
      return {
        word,
        startMs:
          effectiveAudioDurationMs > 0 ? Math.min(effectiveAudioDurationMs - 20, wStart) : wStart,
        endMs: effectiveAudioDurationMs > 0 ? Math.min(effectiveAudioDurationMs, wEnd) : wEnd,
      };
    });
  };

  const handleTapWordTiming = (lineId: string) => {
    const audio = studioAudioRef.current;
    const rawNowMs = Math.max(
      0,
      Math.round(((audio ? audio.currentTime : studioTimeSec) || 0) * 1000)
    );
    const exactNowMs = clampSingleTimestampMs(rawNowMs, effectiveAudioDurationMs, 40);
    pushUndoSnapshot();
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.id !== lineId) return ln;
        const words =
          Array.isArray(ln.words) && ln.words.length > 0
            ? [...ln.words]
            : initializeWordsForLine(ln);
        const wIdx = Math.min(words.length - 1, Math.max(0, activeWordTapIdx));
        const prevWordEnd =
          typeof words[wIdx].endMs === 'number' ? (words[wIdx].endMs as number) : exactNowMs + 300;
        const rawEnd = Math.max(exactNowMs + 40, Math.max(exactNowMs + 240, prevWordEnd));
        const clampedWordEnd =
          effectiveAudioDurationMs > 0
            ? Math.min(effectiveAudioDurationMs, Math.max(exactNowMs + 20, rawEnd))
            : rawEnd;
        words[wIdx] = {
          ...words[wIdx],
          startMs: exactNowMs,
          endMs: clampedWordEnd,
        };
        if (wIdx > 0 && exactNowMs > words[wIdx - 1].startMs) {
          words[wIdx - 1] = { ...words[wIdx - 1], endMs: exactNowMs };
        }
        if (wIdx < words.length - 1) {
          setActiveWordTapIdx(wIdx + 1);
        }
        return {
          ...ln,
          startMs: wIdx === 0 ? exactNowMs : ln.startMs,
          endMs:
            typeof ln.endMs === 'number' && ln.endMs >= clampedWordEnd ? ln.endMs : clampedWordEnd,
          manuallyEdited: true,
          confidence: 'high',
          confidenceNote: 'Word timings manually refined by artist',
          words,
        };
      })
    );
  };

  const handleUpdateSingleWordTiming = (
    lineId: string,
    wordIdx: number,
    field: 'startMs' | 'endMs',
    rawInput: string
  ) => {
    const parsedMs = parseFormattedTimeInput(rawInput);
    if (parsedMs === null) return;
    const clampedMs = clampSingleTimestampMs(
      parsedMs,
      effectiveAudioDurationMs,
      field === 'startMs' ? 20 : 0
    );
    pushUndoSnapshot();
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.id !== lineId || !Array.isArray(ln.words)) return ln;
        const nextWords = ln.words.map((w, idx) =>
          idx === wordIdx
            ? {
                ...w,
                [field]: clampedMs,
              }
            : w
        );
        return {
          ...ln,
          startMs: wordIdx === 0 && field === 'startMs' ? clampedMs : ln.startMs,
          manuallyEdited: true,
          confidence: 'high',
          confidenceNote: 'Word timings manually edited',
          words: nextWords,
        };
      })
    );
  };

  // Sets the timestamp for a specific line to the current studio playhead, auto-advances to the next line, and auto-scrolls into view
  const handleSetLineTimestampToPlayhead = useCallback(
    (targetLineIdx: number) => {
      if (lines.length === 0 || targetLineIdx < 0 || targetLineIdx >= lines.length) return;
      const audio = studioAudioRef.current;
      const rawNowMs = Math.round(
        ((audio ? audio.currentTime : studioTimeSec) || 0) * 1000
      );
      const nowMs = clampSingleTimestampMs(rawNowMs, effectiveAudioDurationMs, 60);

      pushUndoSnapshot();
      setLines((prev) =>
        prev.map((item, i) => {
          if (i === targetLineIdx) {
            const safeEnd =
              typeof item.endMs === 'number' && item.endMs > nowMs
                ? item.endMs
                : clampSingleTimestampMs(nowMs + 2400, effectiveAudioDurationMs, 0);
            return {
              ...item,
              startMs: nowMs,
              endMs: safeEnd,
              manuallyEdited: true,
              confidence: 'high',
              confidenceNote: 'Timestamp set to audio playhead by artist',
            };
          }
          if (i === targetLineIdx - 1 && typeof item.startMs === 'number' && nowMs > item.startMs) {
            return {
              ...item,
              endMs:
                effectiveAudioDurationMs > 0
                  ? Math.min(effectiveAudioDurationMs, nowMs)
                  : nowMs,
            };
          }
          return item;
        })
      );

      // Deduce that the artist has clicked Set Timestamp:
      artistClickedSetTimestampRef.current = true;

      // Bring up the next line automatically so the artist never has to scroll manually while setting timestamps
      if (targetLineIdx < lines.length - 1) {
        const nextIdx = targetLineIdx + 1;
        setActiveSyncIndex(nextIdx);
        scrollToLineIndex(nextIdx);
      }
    },
    [lines.length, studioTimeSec, effectiveAudioDurationMs, pushUndoSnapshot, scrollToLineIndex]
  );

  const handleNudgeLineMs = (lineId: string, deltaMs: number) => {
    pushUndoSnapshot();
    setLines((prev) =>
      prev.map((ln) => {
        if (ln.id !== lineId) return ln;
        const cur =
          typeof ln.startMs === 'number' ? ln.startMs : Math.round(studioTimeSec * 1000);
        const nextStart = clampSingleTimestampMs(cur + deltaMs, effectiveAudioDurationMs, 60);
        const rawEnd =
          typeof ln.endMs === 'number' ? Math.max(nextStart + 60, ln.endMs + deltaMs) : null;
        const nextEnd =
          rawEnd !== null
            ? effectiveAudioDurationMs > 0
              ? Math.min(effectiveAudioDurationMs, Math.max(nextStart + 20, rawEnd))
              : rawEnd
            : null;
        return {
          ...ln,
          startMs: nextStart,
          endMs: nextEnd,
          manuallyEdited: true,
          confidence: 'high',
          confidenceNote: 'Manually adjusted by artist',
          ...(Array.isArray(ln.words)
            ? {
                words: ln.words.map((w) => {
                  const wStart = clampSingleTimestampMs(
                    w.startMs + deltaMs,
                    effectiveAudioDurationMs,
                    20
                  );
                  const wRawEnd = Math.max(
                    wStart + 20,
                    (typeof w.endMs === 'number' ? w.endMs : w.startMs + 300) + deltaMs
                  );
                  return {
                    ...w,
                    startMs: wStart,
                    endMs:
                      effectiveAudioDurationMs > 0
                        ? Math.min(effectiveAudioDurationMs, wRawEnd)
                        : wRawEnd,
                  };
                }),
              }
            : {}),
        };
      })
    );
  };

  const handleApplyBatchOffset = () => {
    const delta = Number(batchOffsetMs);
    if (!Number.isFinite(delta) || delta === 0) return;
    if (batchScope === 'selected' && selectedLineIds.size === 0) {
      pushToast('Select one or more lyric lines first, or switch scope to All Lines.', 'info');
      return;
    }
    pushUndoSnapshot();
    setLines((prev) => {
      const shifted = prev.map((ln) => {
        if (batchScope === 'selected' && !selectedLineIds.has(ln.id)) return ln;
        const nextStart =
          typeof ln.startMs === 'number'
            ? clampSingleTimestampMs(ln.startMs + delta, effectiveAudioDurationMs, 60)
            : null;
        const nextEnd =
          typeof ln.endMs === 'number'
            ? clampSingleTimestampMs(ln.endMs + delta, effectiveAudioDurationMs, 0)
            : null;
        return {
          ...ln,
          startMs: nextStart,
          endMs:
            nextStart !== null && nextEnd !== null ? Math.max(nextStart + 20, nextEnd) : nextEnd,
          manuallyEdited: batchScope === 'selected' ? true : ln.manuallyEdited,
          ...(Array.isArray(ln.words)
            ? {
                words: ln.words.map((w) => {
                  const wStart = clampSingleTimestampMs(
                    w.startMs + delta,
                    effectiveAudioDurationMs,
                    20
                  );
                  const wEnd = clampSingleTimestampMs(
                    (typeof w.endMs === 'number' ? w.endMs : w.startMs + 300) + delta,
                    effectiveAudioDurationMs,
                    0
                  );
                  return {
                    ...w,
                    startMs: wStart,
                    endMs: Math.max(wStart + 20, wEnd),
                  };
                }),
              }
            : {}),
        };
      });
      return sanitizeAndValidateLyricSegments(shifted, {
        audioDurationMs: effectiveAudioDurationMs,
        preserveLockedLines: true,
        allowUntimedLines: true,
      }).lines;
    });
    pushToast(
      `Shifted ${
        batchScope === 'selected' ? `${selectedLineIds.size} selected` : 'all'
      } timestamps by ${delta > 0 ? `+${delta}` : delta} ms (clamped within track duration).`,
      'info'
    );
  };

  /**
   * Cleans lyrics by stripping non-sung structural headers, cue tags, and blank spacer lines
   * (e.g. Chorus, Curus, Bridge, Verse, Outro, Intro, Hook, etc.) so only true lyrics remain.
   */
  const handleCleanNonLyricLines = useCallback(() => {
    if (lines.length === 0 && !plainLyrics.trim()) {
      pushToast('No lyrics loaded to clean.', 'info');
      return;
    }

    pushUndoSnapshot();

    // 1. Clean interactive line list
    const initialLineCount = lines.length;
    const cleanedLines = lines.filter((ln) => {
      const trimmed = ln.text.trim();
      return trimmed.length > 0 && !isNonLyricStructuralLine(trimmed);
    });
    const removedLinesCount = initialLineCount - cleanedLines.length;

    // 2. Clean plain text lyrics
    const cleanedPlainText = cleanPlainTextLyrics(plainLyrics);

    setLines(cleanedLines);
    setPlainLyrics(cleanedPlainText);
    setActiveSyncIndex((prev) => Math.min(Math.max(0, cleanedLines.length - 1), prev));

    if (removedLinesCount > 0) {
      pushToast(
        `Cleaned lyrics: removed ${removedLinesCount} structural header/spacer line(s) (e.g. Chorus, Bridge, Verse).`,
        'success'
      );
    } else {
      pushToast('Lyrics already clean! No structural headers or empty lines detected.', 'info');
    }
  }, [lines, plainLyrics, pushUndoSnapshot, pushToast]);

  /**
   * Dedicated Top Header Restart:
   * Explicitly resets studio audio element current time to 0, resets playhead state,
   * sets active sync index back to 0, and smoothly scrolls the lyrics list container back to the top.
   */
  const handleRestartStudioPlaybackAndScroll = useCallback(() => {
    const audio = studioAudioRef.current;
    if (audio) {
      audio.currentTime = 0;
    }
    seekStudioSec(0);
    setStudioTimeSec(0);
    setStudioPlayheadSec(0);
    setActiveSyncIndex(0);
    artistClickedSetTimestampRef.current = false;

    if (lyricsListContainerRef.current) {
      lyricsListContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }

    pushToast('Restarted playback from 00:00 & reset lyrics to top', 'info');
  }, [seekStudioSec, pushToast]);

  const handleToggleLineSelection = (lineId: string) => {
    setSelectedLineIds((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  };

  const handleSelectUncertainLines = () => {
    const incompleteLookup = new Set(qcDiagnostics.incompleteIds);
    const ids = lines
      .filter(
        (l) =>
          l.confidence === 'medium' ||
          l.confidence === 'low' ||
          typeof l.startMs !== 'number' ||
          incompleteLookup.has(l.id)
      )
      .map((l) => l.id);
    if (ids.length === 0) {
      pushToast('No incomplete or uncertain (Medium/Low confidence) lines found.', 'info');
      return;
    }
    setSelectedLineIds(new Set(ids));
    pushToast(`Selected ${ids.length} incomplete/uncertain line(s) for review or re-sync.`, 'info');
  };

  const handleReSyncIncompleteLines = () => {
    if (lines.length === 0) {
      pushToast('Add song lyrics first before running Re-Sync Incomplete.', 'info');
      return;
    }

    const inspection = inspectLyricSegmentIssues(lines, effectiveAudioDurationMs);
    const missingEndOnlyIds = lines
      .filter(
        (l) =>
          typeof l.startMs === 'number' &&
          typeof l.endMs !== 'number' &&
          !inspection.incompleteIds.includes(l.id)
      )
      .map((l) => l.id);
    const needsRepairSet = new Set<string>([...inspection.incompleteIds, ...missingEndOnlyIds]);

    if (needsRepairSet.size === 0) {
      pushToast('Every lyric line already has valid start and end timestamps!', 'success');
      return;
    }

    // Preserve previous state on Undo stack (never delete existing drafts or synced lyrics)
    pushUndoSnapshot();

    // Step 1: Automatically repair invalid/out-of-range/inverted/overlapping timestamps in-place
    // while keeping all valid previously saved lyric segments locked.
    const repaired = sanitizeAndValidateLyricSegments(lines, {
      audioDurationMs: effectiveAudioDurationMs,
      preserveLockedLines: true,
      isLineLocked: (ln) => !needsRepairSet.has(ln.id),
      allowUntimedLines: true,
    });

    // Step 2: If no lines are missing startMs, deterministic validation & clamping solved everything!
    if (repaired.missingLineIds.length === 0) {
      if (!repaired.isValid) {
        setAiErrorBanner({
          message:
            repaired.errors[0] ||
            'Automatic correction could not resolve all segment timings. Re-sync the flagged lines with AI or adjust manually.',
          canFallbackToTap: true,
          lastTargetIds: Array.from(needsRepairSet),
        });
        return;
      }

      const nextPlain = repaired.lines.map((l) => l.text).join('\n') || plainLyrics;
      setLines(repaired.lines);
      setPlainLyrics(nextPlain);
      setAiErrorBanner(null);
      setAiCompletedLines(repaired.lines.length);
      setAiTotalLines(repaired.lines.length);
      setAiLinesPct(100);
      setAiProgressPct(100);
      setAiStageLabel('Synchronization verified');
      setAiProgressMsg('All lyric segments validated within exact audio duration.');

      if (selectedSong) {
        recordVersionSnapshot(
          selectedSong.id,
          `Repaired Incomplete Timestamps (${Math.max(1, repaired.correctedLineCount)} fixed)`,
          nextPlain,
          repaired.lines,
          wordSyncEnabled,
          wordSyncEnabled ? 'word' : activeSyncMethod
        );
        void saveSongLyricsDraft({
          songId: selectedSong.id,
          plainLyrics: nextPlain,
          lines: repaired.lines,
          wordSyncEnabled,
          synchronizationMethod: wordSyncEnabled ? 'word' : activeSyncMethod,
          language,
          markSynced: false,
          silentToast: true,
          audioDurationMs: effectiveAudioDurationMs,
        }).then((savedOk) => {
          if (savedOk) {
            setBaselineSig(
              computeStudioLinesSignature(nextPlain, repaired.lines, wordSyncEnabled)
            );
          }
        });
      }

      pushToast(
        `Repaired ${Math.max(
          1,
          repaired.correctedLineCount
        )} lyric segment(s) within audio duration. Synchronization is 100% verified!`,
        'success'
      );
      return;
    }

    // Step 3: Commit repaired valid lines first, then run AI Sync ONLY on lines still missing timestamps
    setLines(repaired.lines);
    void handleRunAiSyncAssistant({
      workingLinesOverride: repaired.lines,
      targetIdsOverride: repaired.missingLineIds,
      preserveValidLines: true,
    });
  };

  const handleJumpToNextUncertain = () => {
    const uncertainIndices = lines
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.confidence === 'medium' || l.confidence === 'low' || l.startMs === null);
    if (uncertainIndices.length === 0) {
      pushToast('All lines are high-confidence or manually verified!', 'success');
      return;
    }
    const nextMatch =
      uncertainIndices.find(({ i }) => i > activeSyncIndex) || uncertainIndices[0];
    setActiveSyncIndex(nextMatch.i);
    if (typeof nextMatch.l.startMs === 'number') {
      playFromTimestampMs(nextMatch.l.startMs, 0.6);
    }
  };

  const handleClearAllTimestamps = async () => {
    const ok = await requestConfirmation({
      title: 'Clear All Timestamps?',
      message:
        'This clears start/end timestamps and manual locks on all lines while keeping your exact lyric text intact (you can Undo immediately). Proceed?',
      confirmLabel: 'Clear Timestamps',
      cancelLabel: 'Cancel',
      tone: 'warning',
    });
    if (!ok) return;
    pushUndoSnapshot();
    setLines((prev) =>
      prev.map((ln) => ({
        id: ln.id,
        text: ln.text,
        startMs: null,
        endMs: null,
      }))
    );
    setAiSummary(null);
    setActiveSyncIndex(0);
  };

  const handleSplitLine = (idx: number) => {
    const target = lines[idx];
    if (!target) return;
    const words = target.text.trim().split(/\s+/);
    if (words.length < 2) {
      pushToast('Line needs at least 2 words to split into two lines.', 'info');
      return;
    }
    const mid = Math.ceil(words.length / 2);
    const firstHalf = words.slice(0, mid).join(' ');
    const secondHalf = words.slice(mid).join(' ');
    pushUndoSnapshot();
    const copy = [...lines];
    copy.splice(
      idx,
      1,
      { ...target, text: firstHalf, endMs: null, words: undefined, manuallyEdited: true },
      {
        id: `ln_${Date.now()}_sp`,
        text: secondHalf,
        startMs:
          typeof target.startMs === 'number'
            ? clampSingleTimestampMs(target.startMs + 1500, effectiveAudioDurationMs, 60)
            : null,
        endMs:
          typeof target.endMs === 'number'
            ? clampSingleTimestampMs(target.endMs, effectiveAudioDurationMs, 0)
            : null,
        manuallyEdited: true,
      }
    );
    setLines(copy);
    setPlainLyrics(copy.map((l) => l.text).join('\n'));
  };

  const handleMergeWithNext = (idx: number) => {
    if (idx < 0 || idx >= lines.length - 1) return;
    pushUndoSnapshot();
    const a = lines[idx];
    const b = lines[idx + 1];
    const mergedLine: KaraokeLyricLine = {
      id: a.id,
      text: `${a.text.trim()} ${b.text.trim()}`.trim(),
      startMs: a.startMs,
      endMs: b.endMs ?? a.endMs,
      manuallyEdited: Boolean(a.manuallyEdited || b.manuallyEdited),
    };
    const copy = [...lines];
    copy.splice(idx, 2, mergedLine);
    setLines(copy);
    setPlainLyrics(copy.map((l) => l.text).join('\n'));
  };

  const handleWaveformPointer = (clientX: number, dragLineId?: string | null) => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const effDur = Math.max(
      1,
      effectiveAudioDurationMs > 0
        ? effectiveAudioDurationMs / 1000
        : studioDurationSec || parseTrackDurationSec(selectedSong?.duration) || 180
    );
    const targetSec = ratio * effDur;

    if (dragLineId) {
      const targetMs = clampSingleTimestampMs(
        Math.round(targetSec * 1000),
        effectiveAudioDurationMs,
        60
      );
      setLines((prev) =>
        prev.map((ln) =>
          ln.id === dragLineId
            ? {
                ...ln,
                startMs: targetMs,
                ...(typeof ln.endMs === 'number' && ln.endMs <= targetMs
                  ? {
                      endMs: clampSingleTimestampMs(
                        targetMs + 1200,
                        effectiveAudioDurationMs,
                        0
                      ),
                    }
                  : {}),
                manuallyEdited: true,
                confidence: 'high',
                confidenceNote: 'Dragged on waveform by artist',
              }
            : ln
        )
      );
    } else {
      seekStudioSec(targetSec);
    }
  };

  const getValidatedExportLines = (): KaraokeLyricLine[] | null => {
    if (!selectedSong || lines.length === 0) {
      pushToast('Add and synchronize song lyrics before exporting.', 'warning');
      return null;
    }
    const missing = lines.filter((l) => typeof l.startMs !== 'number').length;
    if (missing > 0) {
      pushToast(
        `Cannot export incomplete lyrics: ${missing} line${
          missing === 1 ? ' is' : 's are'
        } missing timestamps. Click "Re-Sync Incomplete" or assign timestamps first.`,
        'warning'
      );
      return null;
    }
    const sanitized = sanitizeAndValidateLyricSegments(lines, {
      audioDurationMs: effectiveAudioDurationMs,
      preserveLockedLines: true,
      allowUntimedLines: false,
    });
    if (!sanitized.isValid) {
      pushToast(
        sanitized.errors[0] ||
          'Cannot export lyrics with unresolved timestamp issues. Click "Re-Sync Incomplete" to repair.',
        'warning'
      );
      return null;
    }
    if (sanitized.correctedLineCount > 0) {
      setLines(sanitized.lines);
    }
    return sanitized.lines;
  };

  const handleDownloadLrcFile = () => {
    if (!selectedSong) return;
    const exportLines = getValidatedExportLines();
    if (!exportLines) return;
    const lrcContent = formatStudioLinesToLrc({
      title: selectedSong.title,
      artistName: selectedSong.artistName,
      durationSec:
        effectiveAudioDurationMs > 0
          ? effectiveAudioDurationMs / 1000
          : studioDurationSec || parseTrackDurationSec(selectedSong.duration),
      lines: exportLines,
      includeWordTags: wordSyncEnabled,
    });
    const blob = new Blob([lrcContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName =
      selectedSong.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'kamweflex_lyrics';
    a.href = url;
    a.download = `${safeName}.lrc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast(`Downloaded verified LRC file (${safeName}.lrc).`, 'success');
  };

  const handleDownloadSrtFile = () => {
    if (!selectedSong) return;
    const exportLines = getValidatedExportLines();
    if (!exportLines) return;
    const srtContent = formatStudioLinesToSrt({
      durationSec:
        effectiveAudioDurationMs > 0
          ? effectiveAudioDurationMs / 1000
          : studioDurationSec || parseTrackDurationSec(selectedSong.duration),
      lines: exportLines,
    });
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName =
      selectedSong.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'kamweflex_lyrics';
    a.href = url;
    a.download = `${safeName}.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast(`Downloaded verified SRT subtitle file (${safeName}.srt).`, 'success');
  };

  const handleApplyImportedLrc = (rawLrc: string) => {
    const { lines: importedRaw, hasWordTimings } = parseLrcTextToStudioLines(rawLrc);
    if (importedRaw.length === 0) {
      pushToast(
        'No valid [mm:ss.xx] timestamped LRC lines found. Check the format and try again.',
        'warning'
      );
      return;
    }
    const importedLines = sanitizeAndValidateLyricSegments(importedRaw, {
      audioDurationMs: effectiveAudioDurationMs,
      preserveLockedLines: false,
      allowUntimedLines: true,
    }).lines;
    pushUndoSnapshot();
    const nextPlain = importedLines.map((l) => l.text).join('\n');
    setLines(importedLines);
    setPlainLyrics(nextPlain);
    if (hasWordTimings) setWordSyncEnabled(true);
    setActiveSyncMethod(hasWordTimings ? 'word' : 'manual');
    if (selectedSong) {
      recordVersionSnapshot(
        selectedSong.id,
        `Imported LRC (${importedLines.length} lines)`,
        nextPlain,
        importedLines,
        hasWordTimings || wordSyncEnabled,
        hasWordTimings ? 'word' : 'manual'
      );
    }
    setShowLrcModal(false);
    setLrcImportBuffer('');
    setStudioMode('manual');
    pushToast(`Imported ${importedLines.length} synchronized LRC lines!`, 'success');
  };

  const handleSaveCloudDraft = async (markSynced = false): Promise<boolean> => {
    if (!selectedSong) return false;
    setSavingDraft(true);
    try {
      const sanitizedDraft = sanitizeAndValidateLyricSegments(lines, {
        audioDurationMs: effectiveAudioDurationMs,
        preserveLockedLines: true,
        allowUntimedLines: true,
      });
      const draftLines = sanitizedDraft.lines;
      if (sanitizedDraft.correctedLineCount > 0) {
        setLines(draftLines);
      }
      const nextPlain = draftLines.map((l) => l.text).join('\n') || plainLyrics;
      const methodToSave: LyricsSyncMethod = wordSyncEnabled ? 'word' : activeSyncMethod;
      const ok = await saveSongLyricsDraft({
        songId: selectedSong.id,
        plainLyrics: nextPlain,
        lines: draftLines,
        wordSyncEnabled,
        synchronizationMethod: methodToSave,
        language,
        markSynced,
        audioDurationMs: effectiveAudioDurationMs,
      });
      if (ok) {
        setBaselineSig(computeStudioLinesSignature(nextPlain, draftLines, wordSyncEnabled));
        if (draftLines.length > 0) {
          recordVersionSnapshot(
            selectedSong.id,
            `Saved Draft (${draftLines.length} lines)`,
            nextPlain,
            draftLines,
            wordSyncEnabled,
            methodToSave
          );
        }
      }
      return ok;
    } finally {
      setSavingDraft(false);
    }
  };

  const prepareValidatedLinesForSubmission = (): KaraokeLyricLine[] | null => {
    if (!selectedSong) return null;
    if (lines.length === 0) {
      pushToast('Add and synchronize your song lyrics before submitting.', 'warning');
      return null;
    }
    const missing = lines.filter((l) => typeof l.startMs !== 'number').length;
    if (missing > 0) {
      pushToast(
        `Please complete synchronization first: ${missing} lyric line${
          missing === 1 ? ' is' : 's are'
        } missing timestamps. Click "Re-Sync Incomplete" to finish.`,
        'warning'
      );
      return null;
    }

    const sanitizedForSubmit = sanitizeAndValidateLyricSegments(lines, {
      audioDurationMs: effectiveAudioDurationMs,
      preserveLockedLines: true,
      allowUntimedLines: false,
    });
    if (!sanitizedForSubmit.isValid) {
      const firstErr =
        sanitizedForSubmit.errors[0] ||
        'Synchronization contains invalid lyric segment timestamps that require re-sync.';
      setAiErrorBanner({
        message: firstErr,
        canFallbackToTap: true,
        lastTargetIds: qcDiagnostics.incompleteIds,
      });
      pushToast(firstErr, 'warning');
      return null;
    }

    const verifiedLines = sanitizedForSubmit.lines;
    if (sanitizedForSubmit.correctedLineCount > 0) {
      setLines(verifiedLines);
      setAiCompletedLines(verifiedLines.length);
      setAiTotalLines(verifiedLines.length);
      setAiLinesPct(100);
      setAiErrorBanner(null);
    }
    return verifiedLines;
  };

  const handleSubmitReview = async (confirmedByArtist = false) => {
    if (!selectedSong || submitting) return;
    const existingRec = songLyricsMap[selectedSong.id];
    const currentSig = computeStudioLinesSignature(plainLyrics, lines, wordSyncEnabled);
    if (!isAdmin && existingRec?.status === 'pending_review' && currentSig === baselineSig) {
      pushToast(
        `Your synchronized lyrics for "${selectedSong.title}" are already Pending Review with Administrators.`,
        'info'
      );
      return;
    }

    const verifiedLines = prepareValidatedLinesForSubmission();
    if (!verifiedLines) return;

    // Require artist confirmation step before submitting synchronized lyrics for publication
    if (!isAdmin && !confirmedByArtist) {
      setShowSubmitConfirmModal(true);
      return;
    }

    setShowSubmitConfirmModal(false);
    setSubmitting(true);
    try {
      const nextPlain = verifiedLines.map((l) => l.text).join('\n') || plainLyrics;
      const methodToSave: LyricsSyncMethod = wordSyncEnabled ? 'word' : activeSyncMethod;
      const res = await submitSongLyricsForReview({
        songId: selectedSong.id,
        plainLyrics: nextPlain,
        lines: verifiedLines,
        wordSyncEnabled,
        synchronizationMethod: methodToSave,
        language,
        audioDurationMs: effectiveAudioDurationMs,
      });
      if (res.ok) {
        setAiErrorBanner(null);
        setBaselineSig(computeStudioLinesSignature(nextPlain, verifiedLines, wordSyncEnabled));
        recordVersionSnapshot(
          selectedSong.id,
          isAdmin ? 'Published Live' : 'Submitted for Publication Review',
          nextPlain,
          verifiedLines,
          wordSyncEnabled,
          methodToSave
        );
      } else if (res.errors.length > 0) {
        setAiErrorBanner({
          message: res.errors[0],
          canFallbackToTap: true,
          lastTargetIds: qcDiagnostics.incompleteIds,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currentWorkingSig = useMemo(
    () => computeStudioLinesSignature(plainLyrics, lines, wordSyncEnabled),
    [plainLyrics, lines, wordSyncEnabled]
  );
  const hasUnsavedChanges = Boolean(
    selectedSong && baselineSig && currentWorkingSig !== baselineSig
  );

  const syncQualityMeta = useMemo(() => {
    if (lines.length === 0) {
      return {
        label: 'No Lyrics Loaded',
        cls: 'bg-zinc-500/15 border-zinc-500/30 text-zinc-400',
      };
    }
    if (qcDiagnostics.missingCount > 0) {
      return {
        label: `Incomplete (${lines.length - qcDiagnostics.missingCount}/${lines.length} timed)`,
        cls: 'bg-rose-500/15 border-rose-500/35 text-rose-400',
      };
    }
    if (qcDiagnostics.invalidTimedCount > 0) {
      return {
        label: `Timing Fix Needed (${qcDiagnostics.invalidTimedCount})`,
        cls: 'bg-amber-500/15 border-amber-500/35 text-amber-400',
      };
    }
    if (qcDiagnostics.warnings.length > 0) {
      return {
        label: `Needs Review (${qcDiagnostics.warnings.length})`,
        cls: 'bg-amber-500/15 border-amber-500/35 text-amber-400',
      };
    }
    return {
      label: `100% Verified (${lines.length} lines)`,
      cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400',
    };
  }, [
    lines.length,
    qcDiagnostics.missingCount,
    qcDiagnostics.invalidTimedCount,
    qcDiagnostics.warnings.length,
  ]);

  const performCleanExit = useCallback(
    (discardLocalDraft = false) => {
      if (aiProcessing) {
        void handleCancelAiSync(false);
      }
      const audio = studioAudioRef.current;
      if (audio && !audio.paused) {
        audio.pause();
      }
      setStudioPlaying(false);
      if (discardLocalDraft && selectedSong) {
        try {
          window.localStorage.removeItem(`kfx_karaoke_draft_${selectedSong.id}`);
        } catch {
          // ignore storage remove error
        }
      }
      setShowExitConfirmModal(false);
      if (isFullscreenHost) {
        closeKaraokeStudio();
      } else {
        setSelectedSongId(null);
      }
    },
    [aiProcessing, handleCancelAiSync, selectedSong, isFullscreenHost, closeKaraokeStudio]
  );

  const handleRequestExitStudio = useCallback(() => {
    if (hasUnsavedChanges || aiProcessing) {
      setShowExitConfirmModal(true);
      return;
    }
    performCleanExit(false);
  }, [hasUnsavedChanges, aiProcessing, performCleanExit]);

  // Global LIFO Android / Browser Back Button coordination for Karaoke Studio & its sub-modals
  useRegisterBackOverlay(
    'karaoke_studio_host',
    Boolean(isFullscreenHost && selectedSong && !karaokeStudioMinimized && !showExitConfirmModal),
    () => {
      if (hasUnsavedChanges || aiProcessing) {
        setShowExitConfirmModal(true);
      } else {
        performCleanExit(false);
      }
    },
    48
  );
  useRegisterBackOverlay(
    'karaoke_studio_fullscreen_preview',
    fullscreenPreview,
    () => setFullscreenPreview(false),
    65
  );
  useRegisterBackOverlay(
    'karaoke_studio_version_drawer',
    showVersionDrawer,
    () => setShowVersionDrawer(false),
    70
  );
  useRegisterBackOverlay(
    'karaoke_studio_lrc_modal',
    showLrcModal,
    () => setShowLrcModal(false),
    75
  );
  useRegisterBackOverlay(
    'karaoke_studio_exit_confirm',
    showExitConfirmModal,
    () => setShowExitConfirmModal(false),
    100
  );

  const visibleIndexedLines = useMemo(() => {
    return lines
      .map((ln, idx) => ({ ln, idx }))
      .filter(({ ln }) => {
        if (lineFilter === 'uncertain') {
          return ln.confidence === 'medium' || ln.confidence === 'low' || ln.startMs === null;
        }
        if (lineFilter === 'low') {
          return ln.confidence === 'low' || ln.startMs === null;
        }
        if (lineFilter === 'locked') {
          return Boolean(ln.manuallyEdited);
        }
        return true;
      });
  }, [lines, lineFilter]);

  const filteredSelectorSongs = useMemo(() => {
    const q = songSearchQuery.trim().toLowerCase();
    if (!q) return artistSongs;
    return artistSongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artistName.toLowerCase().includes(q) ||
        (s.genre || '').toLowerCase().includes(q)
    );
  }, [artistSongs, songSearchQuery]);

  // SONG PICKER VIEW (Selector inside Artist Dashboard or when no song active)
  if (!selectedSong) {
    if (isFullscreenHost) return null;
    const activeMinimizedSong = karaokeStudioSongId
      ? artistSongs.find((s) => s.id === karaokeStudioSongId) ||
        tracks.find((s) => s.id === karaokeStudioSongId)
      : null;

    return (
      <div className="space-y-5">
        {activeMinimizedSong && karaokeStudioMinimized && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ResilientImage
                src={activeMinimizedSong.coverUrl}
                fallbackSrc={activeMinimizedSong.originalCoverUrl}
                storagePath={activeMinimizedSong.coverStoragePath}
                kind="cover"
                alt={activeMinimizedSong.title}
                className="w-11 h-11 rounded-xl object-cover border border-amber-500/30 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-amber-400">
                  Minimized Karaoke Studio Session Active
                </p>
                <p className={`text-sm font-black truncate ${isLight ? 'text-zinc-900' : 'text-white'}`}>
                  {activeMinimizedSong.title} · {activeMinimizedSong.artistName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={restoreKaraokeStudio}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Resume Full-Screen Studio</span>
            </button>
          </div>
        )}

        <div
          className={`rounded-2xl border p-5 ${
            isLight
              ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
              : 'bg-zinc-900/90 border-zinc-800 text-white'
          }`}
        >
          <div className="flex items-start sm:items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Mic2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black">
                  Karaoke Lyrics Synchronization Studio
                </h2>
                <p className={`text-xs sm:text-sm ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  Select an uploaded song to launch the Full-Screen Karaoke Studio with AI Automatic Sync, Tap-to-Sync, Waveform Scrubbing, and LRC/SRT Export.
                </p>
              </div>
            </div>

            {artistSongs.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={songSearchQuery}
                  onChange={(e) => setSongSearchQuery(e.target.value)}
                  placeholder="Search your songs..."
                  className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs font-medium outline-none focus:border-amber-500 ${
                    isLight
                      ? 'bg-zinc-50 border-zinc-200 text-zinc-900 placeholder:text-zinc-400'
                      : 'bg-zinc-950/70 border-zinc-800 text-white placeholder:text-zinc-500'
                  }`}
                />
              </div>
            )}
          </div>
        </div>

        {artistSongs.length === 0 ? (
          <div
            className={`rounded-2xl border p-10 text-center space-y-2 ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-700'
                : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
            }`}
          >
            <Music className="w-8 h-8 mx-auto text-amber-400" />
            <p className="text-sm font-extrabold">No Uploaded Songs Found Yet</p>
            <p className="text-xs">Upload a song first to synchronize karaoke lyrics for listeners.</p>
          </div>
        ) : filteredSelectorSongs.length === 0 ? (
          <div
            className={`rounded-2xl border p-8 text-center space-y-2 ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-700'
                : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
            }`}
          >
            <p className="text-sm font-bold">No songs match "{songSearchQuery}"</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSelectorSongs.map((song) => {
              const rec = songLyricsMap[song.id];
              const statusKey: LyricsSyncStatus = rec?.status || 'not_synced';
              const badge = getStatusBadgeMeta(statusKey);
              const totalRecLines = rec?.syncedLyrics?.length || 0;
              const syncedCount =
                rec?.syncedLyrics?.filter((l: KaraokeLyricLine) => typeof l.startMs === 'number')
                  .length || 0;
              const isCurrentlyOpen = karaokeStudioSongId === song.id;

              return (
                <div
                  key={song.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                    isLight
                      ? 'bg-white border-zinc-200 hover:border-amber-400 text-zinc-900 shadow-sm'
                      : 'bg-zinc-900/90 border-zinc-800 hover:border-amber-500/50 text-white'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <ResilientImage
                      src={song.coverUrl}
                      fallbackSrc={song.originalCoverUrl}
                      storagePath={song.coverStoragePath}
                      kind="cover"
                      alt={song.title}
                      className="w-16 h-16 rounded-xl object-cover border border-zinc-700/40 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="font-bold text-amber-400">{badge.label}</span>
                        <span className="font-mono tabular-nums">{song.duration || '0:00'}</span>
                      </div>
                      <h3 className="text-sm font-black truncate">{song.title}</h3>
                      <p className="text-xs text-zinc-500 truncate">{song.artistName}</p>
                      {syncedCount > 0 && (
                        <p className="text-[11px] text-emerald-400 font-semibold tabular-nums">
                          {syncedCount}/{totalRecLines || syncedCount} lines timed
                          {rec?.synchronizationMethod === 'ai'
                            ? ' · AI Sync'
                            : rec?.synchronizationMethod === 'word'
                            ? ' · Word Karaoke'
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {rec?.status === 'rejected' && rec.rejectionReason && (
                    <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-[11px] text-red-300">
                      <span className="font-extrabold">Admin Feedback:</span> {rec.rejectionReason}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => openKaraokeStudio(song.id, targetArtistUid)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>
                      {isCurrentlyOpen
                        ? 'Resume Full-Screen Studio'
                        : !rec
                        ? 'Launch Full-Screen Studio'
                        : 'Edit / Preview in Studio'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const currentCloudRec = songLyricsMap[selectedSong.id];
  const currentStatusBadge = getStatusBadgeMeta(currentCloudRec?.status || 'not_synced');
  const currentLrcPreview = formatStudioLinesToLrc({
    title: selectedSong.title,
    artistName: selectedSong.artistName,
    durationSec: studioDurationSec || parseTrackDurationSec(selectedSong.duration),
    lines,
    includeWordTags: wordSyncEnabled,
  });

  const timedLinesCount = lines.filter((l) => typeof l.startMs === 'number').length;

  // When Full-Screen Studio is MINIMIZED: keep <audio> mounted & active, and show compact floating Resume Dock
  if (isFullscreenHost && karaokeStudioMinimized) {
    return (
      <>
        <audio
          ref={studioAudioRef}
          src={audioUrlResolved || undefined}
          preload="auto"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setStudioDurationSec(d);
          }}
          onTimeUpdate={(e) => setStudioTimeSec(e.currentTarget.currentTime || 0)}
          onPlay={() => setStudioPlaying(true)}
          onPause={() => setStudioPlaying(false)}
          onEnded={() => setStudioPlaying(false)}
        />
        <div
          className={`fixed left-3 right-3 sm:left-auto sm:right-5 sm:w-[440px] z-[66] ${
            currentTrack ? 'bottom-24 sm:bottom-24' : 'bottom-4 sm:bottom-5'
          } rounded-2xl border shadow-2xl p-3 backdrop-blur-xl transition-all ${
            isLight
              ? 'bg-white/95 border-amber-300 text-zinc-900'
              : 'bg-zinc-950/95 border-amber-500/40 text-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ResilientImage
                src={selectedSong.coverUrl}
                fallbackSrc={selectedSong.originalCoverUrl}
                storagePath={selectedSong.coverStoragePath}
                kind="cover"
                alt={selectedSong.title}
                className="w-11 h-11 rounded-xl object-cover border border-amber-500/30 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-amber-400 truncate">
                  {aiProcessing
                    ? `AI Sync Running · ${aiProgressPct}%`
                    : `Karaoke Studio Minimized · ${timedLinesCount}/${lines.length} timed`}
                </p>
                <p className="text-xs sm:text-sm font-black truncate">{selectedSong.title}</p>
                <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                  {formatLyricTimestamp(Math.round(studioTimeSec * 1000))} /{' '}
                  {formatLyricTimestamp(
                    Math.round(
                      (studioDurationSec || parseTrackDurationSec(selectedSong.duration)) * 1000
                    )
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleStudioPlay}
                title={studioPlaying ? 'Pause studio audio' : 'Play studio audio'}
                className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center cursor-pointer"
              >
                {studioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={restoreKaraokeStudio}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hasUnsavedChanges || aiProcessing) {
                    restoreKaraokeStudio();
                    setShowExitConfirmModal(true);
                  } else {
                    performCleanExit(false);
                  }
                }}
                title="Exit Karaoke Studio"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                    : 'bg-rose-950/50 border-rose-500/35 text-rose-300 hover:bg-rose-900/60'
                }`}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      className={
        isFullscreenHost
          ? `fixed inset-0 z-[68] h-[100dvh] w-full max-w-full overflow-hidden flex flex-col pt-[max(0px,env(safe-area-inset-top))] pb-[max(0px,env(safe-area-inset-bottom))] ${
              isLight ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-950 text-white'
            }`
          : 'space-y-5 w-full max-w-full overflow-x-hidden'
      }
    >
      {/* Hidden Real Audio Element */}
      <audio
        ref={studioAudioRef}
        src={audioUrlResolved || undefined}
        preload="auto"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setStudioDurationSec(d);
        }}
        onTimeUpdate={(e) => setStudioTimeSec(e.currentTarget.currentTime || 0)}
        onPlay={() => setStudioPlaying(true)}
        onPause={() => setStudioPlaying(false)}
        onEnded={() => setStudioPlaying(false)}
      />

      {/* Safe Exit Confirmation Modal (Unsaved Edits or Running AI Sync) */}
      {showExitConfirmModal && (
        <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900'
                : 'bg-zinc-900 border-zinc-700 text-white'
            }`}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-black flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {aiProcessing
                    ? 'AI Synchronization In Progress'
                    : 'Unsaved Karaoke Studio Changes'}
                </span>
              </h3>
              <p className={`text-xs leading-relaxed ${isLight ? 'text-zinc-600' : 'text-zinc-300'}`}>
                {aiProcessing
                  ? 'Exiting now will stop the active AI synchronization stream (completed segment checkpoints are preserved).Tip: Use Minimize instead if you want AI Sync to keep running while you browse!'
                  : 'You have unsaved lyric or timestamp edits in this session. Save your draft before exiting, or minimize the studio to return anytime without losing work.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowExitConfirmModal(false)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-200'
                }`}
              >
                Keep Editing
              </button>
              {isFullscreenHost && (
                <button
                  type="button"
                  onClick={() => {
                    setShowExitConfirmModal(false);
                    minimizeKaraokeStudio();
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Minimize Instead</span>
                </button>
              )}
              {!aiProcessing && (
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={() => {
                    void (async () => {
                      const saved = await handleSaveCloudDraft(false);
                      if (saved) {
                        performCleanExit(false);
                      }
                    })();
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingDraft ? 'Saving...' : 'Save Draft & Exit'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => performCleanExit(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{aiProcessing ? 'Stop & Exit' : 'Discard & Exit'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Karaoke Stage Preview */}
      {fullscreenPreview && (
        <KaraokeLyricsViewer
          songTitle={selectedSong.title}
          artistName={selectedSong.artistName}
          coverUrl={selectedSong.coverUrl}
          lines={lines}
          currentTimeSec={studioPlayheadSec}
          isPlaying={studioPlaying}
          wordSyncEnabled={
            wordSyncEnabled || lines.some((l) => Array.isArray(l.words) && l.words.length > 0)
          }
          mode="fullscreen"
          scrollEasingMode={scrollEasingMode}
          onToggleScrollEasing={handleSetScrollEasing}
          onSeekSec={seekStudioSec}
          onToggleFullscreen={() => setFullscreenPreview(false)}
          onClose={() => setFullscreenPreview(false)}
        />
      )}

      {/* Artist Lyric Publication Confirmation Modal */}
      {showSubmitConfirmModal && (
        <div className="fixed inset-0 z-[76] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`w-full max-w-lg rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900'
                : 'bg-zinc-900 border-amber-500/35 text-white'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                  <Send className="w-3.5 h-3.5" /> Lyric Publication Request
                </span>
                <h3 className="text-base sm:text-lg font-black mt-0.5">
                  Review &amp; Confirm Synchronized Lyrics
                </h3>
                <p className={`text-xs mt-1 ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  Please confirm your synchronized lyrics and timestamps before submitting them to Kamweflex Administrators for publication review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitConfirmModal(false)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  isLight ? 'bg-zinc-100 text-zinc-700' : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                Close
              </button>
            </div>

            <div
              className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                isLight
                  ? 'bg-zinc-50 border-zinc-200 text-zinc-800'
                  : 'bg-zinc-950/80 border-zinc-800 text-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 font-semibold">Song Title:</span>
                <span className="font-black truncate max-w-[240px]">{selectedSong.title}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 font-semibold">Artist:</span>
                <span className="font-bold truncate max-w-[240px]">{selectedSong.artistName}</span>
              </div>
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="text-zinc-500 font-semibold">Synchronized Lines:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {timedLinesCount} / {lines.length} lines verified
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="text-zinc-500 font-semibold">Audio Timeline Span:</span>
                <span className="font-mono font-bold text-amber-400">
                  {formatLyricTimestamp(lines[0]?.startMs ?? 0)} →{' '}
                  {formatLyricTimestamp(
                    lines[lines.length - 1]?.endMs ??
                      lines[lines.length - 1]?.startMs ??
                      effectiveAudioDurationMs
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 font-semibold">Sync Mode:</span>
                <span className="font-bold uppercase">
                  {wordSyncEnabled ? 'Word-by-Word Karaoke' : activeSyncMethod}
                </span>
              </div>
            </div>

            <p className={`text-[11px] leading-relaxed ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
              Upon confirmation, your synchronized lyrics and timestamps are preserved safely in the cloud, marked as <strong className="text-amber-400">Pending Review</strong>, and an instant notification is sent to the Admin Lyric Review panel.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitConfirmModal(false)}
                className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-300 text-zinc-800 hover:bg-zinc-200'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                Keep Editing
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitReview(true)}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Submitting...'
                    : currentCloudRec?.status === 'rejected'
                    ? 'Confirm & Resubmit Lyrics'
                    : 'Confirm & Submit for Review'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LRC & SRT Export / Import Modal */}
      {showLrcModal && (
        <div className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`w-full max-w-2xl rounded-2xl border p-5 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto ${
              isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-zinc-900 border-zinc-700 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black">Export / Import Synced Lyrics (.lrc & .srt)</h3>
                <p className="text-xs text-zinc-500">
                  Export verified LRC or SRT subtitle timestamps, or import an existing `.lrc` file.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLrcModal(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-extrabold text-amber-400">
                  Generated Output ({timedLinesCount}/{lines.length} timed lines)
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(currentLrcPreview);
                      pushToast('Copied timestamped LRC lyrics to clipboard!', 'success');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy LRC
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLrcFile}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download .LRC
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSrtFile}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download .SRT
                  </button>
                </div>
              </div>
              <textarea
                readOnly
                rows={7}
                value={currentLrcPreview}
                className={`w-full rounded-xl border p-3 font-mono text-xs ${
                  isLight ? 'bg-zinc-50 border-zinc-300 text-zinc-800' : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                }`}
              />
            </div>

            <div className="pt-3 border-t border-zinc-800/60 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-extrabold">Import `.lrc` File or Paste LRC Text</span>
                <input
                  ref={lrcFileInputRef}
                  type="file"
                  accept=".lrc,.txt,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const content = String(reader.result || '');
                      setLrcImportBuffer(content);
                    };
                    reader.readAsText(f);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => lrcFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Choose .LRC File
                </button>
              </div>
              <textarea
                rows={4}
                value={lrcImportBuffer}
                onChange={(e) => setLrcImportBuffer(e.target.value)}
                placeholder="[00:12.40] Paste LRC lines here to import..."
                className={`w-full rounded-xl border p-3 font-mono text-xs ${
                  isLight ? 'bg-zinc-50 border-zinc-300 text-zinc-900' : 'bg-zinc-950 border-zinc-800 text-white'
                }`}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!lrcImportBuffer.trim()}
                  onClick={() => handleApplyImportedLrc(lrcImportBuffer)}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs disabled:opacity-40 cursor-pointer"
                >
                  Apply Imported LRC Timestamps
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Version History Drawer Modal (Cloud Immutable Snapshots + Local Studio Snapshots) */}
      {showVersionDrawer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className={`w-full max-w-xl rounded-2xl border p-5 space-y-4 shadow-2xl ${
              isLight ? 'bg-white border-zinc-200 text-zinc-900' : 'bg-zinc-900 border-zinc-700 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-400" />
                  <span>Lyrics Sync Version History</span>
                </h3>
                <p className="text-xs text-zinc-500">
                  Restore any cloud-archived version or local draft snapshot safely without losing your current work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVersionDrawer(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            {cloudVersions.length === 0 && versionHistory.length === 0 ? (
              <div className="rounded-xl border border-zinc-800 p-6 text-center text-xs text-zinc-400">
                No saved snapshots for this song yet. Running AI Sync, saving drafts, or submitting automatically records restore points here.
              </div>
            ) : (
              <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                {cloudVersions.map((cVer) => {
                  const timed = (cVer.syncedLyrics || []).filter(
                    (l) => typeof l.startMs === 'number'
                  ).length;
                  return (
                    <div
                      key={cVer.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        isLight
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-emerald-950/20 border-emerald-500/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-black font-mono">
                            Cloud v{cVer.versionNumber}
                          </span>
                          <p className="text-xs font-black truncate">{cVer.label}</p>
                        </div>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          {new Date(cVer.createdAtIso).toLocaleString()} • {timed}/
                          {cVer.syncedLyrics.length} timed • {cVer.actorName} ({cVer.actorRole})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            pushUndoSnapshot();
                            const ok = await restoreSongLyricsVersion(selectedSong.id, cVer);
                            if (ok) {
                              setPlainLyrics(cVer.lyricsText);
                              setLines(
                                JSON.parse(JSON.stringify(cVer.syncedLyrics)) as KaraokeLyricLine[]
                              );
                              setWordSyncEnabled(cVer.wordSyncEnabled);
                              setActiveSyncMethod(cVer.synchronizationMethod);
                              setShowVersionDrawer(false);
                              const refreshed = await fetchSongLyricsVersions(selectedSong.id);
                              setCloudVersions(refreshed);
                            }
                          })();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black shrink-0 cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  );
                })}

                {versionHistory.map((ver) => {
                  const timed = ver.lines.filter((l) => typeof l.startMs === 'number').length;
                  return (
                    <div
                      key={ver.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950 border-zinc-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate">{ver.label}</p>
                        <p className="text-[11px] text-zinc-500 font-mono">
                          {new Date(ver.createdAtMs).toLocaleString()} • {timed}/{ver.lines.length} timed •{' '}
                          {ver.synchronizationMethod.toUpperCase()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          pushUndoSnapshot();
                          setPlainLyrics(ver.plainLyrics);
                          setLines(JSON.parse(JSON.stringify(ver.lines)) as KaraokeLyricLine[]);
                          setWordSyncEnabled(ver.wordSyncEnabled);
                          setActiveSyncMethod(ver.synchronizationMethod);
                          setShowVersionDrawer(false);
                          pushToast(`Restored snapshot: "${ver.label}"`, 'success');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black shrink-0 cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Studio Pinned Top Header Bar (with Minimize & Exit Controls) */}
      {studioHeaderHidden ? (
        <div
          className={`shrink-0 border-b px-3 sm:px-5 py-2 flex items-center justify-between gap-2.5 transition-all duration-300 ${
            isLight
              ? 'bg-white/95 border-zinc-200 text-zinc-900 shadow-sm backdrop-blur'
              : 'bg-zinc-900/95 border-zinc-800 text-white backdrop-blur'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ResilientImage
              src={selectedSong.coverUrl}
              fallbackSrc={selectedSong.originalCoverUrl}
              storagePath={selectedSong.coverStoragePath}
              kind="cover"
              alt={selectedSong.title}
              className="w-8 h-8 rounded-lg object-cover border border-amber-500/30 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-black truncate text-amber-400">
                  {selectedSong.title}
                </span>
                <span className="text-[10px] font-semibold text-zinc-400 hidden sm:inline truncate">
                  • {selectedSong.artistName}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Show Header Button */}
            <button
              type="button"
              onClick={() => setStudioHeaderHidden(false)}
              title="Show full studio header and action buttons"
              aria-label="Show full studio header"
              className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow-sm inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Show Header</span>
            </button>

            {/* Quick Save Draft button */}
            <button
              type="button"
              disabled={savingDraft}
              onClick={() => void handleSaveCloudDraft(false)}
              title="Save Draft"
              className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1 cursor-pointer transition ${
                isLight
                  ? 'bg-cyan-50 border-cyan-300 text-cyan-900'
                  : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{savingDraft ? 'Saving...' : 'Save Draft'}</span>
            </button>

            {isFullscreenHost && (
              <button
                type="button"
                onClick={minimizeKaraokeStudio}
                title="Minimize Karaoke Studio"
                className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-black inline-flex items-center gap-1 cursor-pointer transition ${
                  isLight
                    ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-cyan-300'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Minimize</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openHelpDoc('karaoke-studio-sync')}
              title="Open Karaoke Studio & Offline Sync Documentation Guide"
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-black inline-flex items-center gap-1 cursor-pointer transition ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                  : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-amber-300'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Guide</span>
            </button>

            <button
              type="button"
              onClick={handleRequestExitStudio}
              title="Exit Karaoke Studio"
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-black inline-flex items-center gap-1 cursor-pointer transition ${
                isLight
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-700'
                  : 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-500/40 text-rose-300'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={
            isFullscreenHost
              ? `shrink-0 border-b px-2.5 sm:px-5 py-2.5 sm:py-3 flex flex-col gap-2.5 max-w-full overflow-hidden ${
                  isLight
                    ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
                    : 'bg-zinc-900/95 border-zinc-800 text-white'
                }`
              : `rounded-2xl border p-3.5 sm:p-5 flex flex-col gap-3.5 max-w-full overflow-hidden ${
                  isLight
                    ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
                    : 'bg-zinc-900/90 border-zinc-800 text-white'
                }`
          }
        >
          <div className="flex items-center justify-between gap-2.5 min-w-0 flex-wrap">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <ResilientImage
                src={selectedSong.coverUrl}
                fallbackSrc={selectedSong.originalCoverUrl}
                storagePath={selectedSong.coverStoragePath}
                kind="cover"
                alt={selectedSong.title}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl object-cover border border-amber-500/30 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  {artistSongs.length > 1 ? (
                    <select
                      value={selectedSong.id}
                      aria-label="Switch active song in Karaoke Studio"
                      onChange={(e) => {
                        const nextId = e.target.value;
                        if (!nextId || nextId === selectedSong.id) return;
                        if (aiProcessing) {
                          pushToast('Cancel or wait for AI Sync to finish before switching songs.', 'warning');
                          return;
                        }
                        studioAudioRef.current?.pause();
                        if (isFullscreenHost) {
                          openKaraokeStudio(nextId, targetArtistUid);
                        } else {
                          setSelectedSongId(nextId);
                        }
                      }}
                      className={`max-w-[170px] sm:max-w-[260px] text-xs sm:text-sm font-black rounded-lg px-2 py-1 border outline-none cursor-pointer ${
                        isLight
                          ? 'bg-zinc-100 border-zinc-300 text-zinc-900'
                          : 'bg-zinc-950 border-zinc-800 text-white'
                      }`}
                    >
                      {artistSongs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <h2 className="text-xs sm:text-base font-black truncate max-w-[180px] sm:max-w-none">{selectedSong.title}</h2>
                  )}
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-400">
                    {currentStatusBadge.label}
                  </span>
                  <span className="text-zinc-600 hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-400 tabular-nums">
                    {syncQualityMeta.label}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-zinc-500 truncate">
                  {selectedSong.artistName}
                  {autoSaveStamp ? ` · Auto-saved ${autoSaveStamp}` : ''}
                  {hasUnsavedChanges ? ' · Unsaved edits' : ''}
                </p>
              </div>
            </div>

            {/* Top-Right Hide Header, Minimize & Exit Quick Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Hide Header Button */}
              <button
                type="button"
                onClick={() => setStudioHeaderHidden(true)}
                title="Hide studio header to maximize vertical screen space for syncing lyrics"
                aria-label="Hide studio header"
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm ${
                  isLight
                    ? 'bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-900'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-300'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide Header</span>
              </button>

              {isFullscreenHost && (
                <button
                  type="button"
                  onClick={minimizeKaraokeStudio}
                  title="Minimize Karaoke Studio and return to previous page without losing work"
                  className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-black inline-flex items-center gap-1 cursor-pointer transition ${
                    isLight
                      ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                      : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-cyan-300'
                  }`}
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Minimize</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRequestExitStudio}
                title="Exit Karaoke Studio"
                className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-black inline-flex items-center gap-1 cursor-pointer transition ${
                  isLight
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-700'
                    : 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-500/40 text-rose-300'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit</span>
              </button>
            </div>
          </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Unified Top Play / Pause Button */}
          <button
            type="button"
            onClick={toggleStudioPlay}
            title={studioPlaying ? 'Pause studio audio playback' : 'Play studio audio playback to audition'}
            aria-label={studioPlaying ? 'Pause studio audio' : 'Play studio song'}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-md inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            {studioPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
            <span>{studioPlaying ? 'Pause Song' : 'Play Song'}</span>
          </button>

          {/* Dedicated Top Restart Playback & Reset Lyrics Scroll Button */}
          <button
            type="button"
            onClick={handleRestartStudioPlaybackAndScroll}
            title="Restart playback from 00:00 and reset lyrics scroll position to top"
            aria-label="Restart playback from 00:00 and reset lyrics scroll position"
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>

          {/* Top Clean Lyrics Button */}
          <button
            type="button"
            onClick={handleCleanNonLyricLines}
            title="Clean lyrics: removes non-sung structural lines (Chorus, Curus, Bridge, Verse, Outro) and blank spaces"
            aria-label="Clean lyrics: remove non-sung lines and blank spaces"
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
              isLight
                ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Clean Lyrics</span>
          </button>

          <button
            type="button"
            disabled={aiProcessing}
            onClick={() => void handleRunAiSyncAssistant()}
            className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 hover:opacity-95 text-zinc-950 shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {aiProcessing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            <span>AI Sync Assistant</span>
          </button>

          {qcDiagnostics.incompleteCount > 0 && !aiProcessing && (
            <button
              type="button"
              onClick={handleReSyncIncompleteLines}
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-black bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-Sync Incomplete ({qcDiagnostics.incompleteCount})</span>
            </button>
          )}

          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Undo"
            className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 border-zinc-700 text-zinc-200'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo"
            className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 disabled:opacity-40 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 border-zinc-700 text-zinc-200'
            }`}
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowVersionDrawer(true);
              if (selectedSong) {
                void fetchSongLyricsVersions(selectedSong.id).then((list) => setCloudVersions(list));
              }
            }}
            title="Version History & Restore Points"
            className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 border-zinc-700 text-zinc-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              Versions ({cloudVersions.length + versionHistory.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowLrcModal(true)}
            title="Export or Import LRC / SRT File"
            className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 border-zinc-700 text-zinc-200'
            }`}
          >
            <Download className="w-3.5 h-3.5" /> .LRC / .SRT
          </button>
          <button
            type="button"
            onClick={() => void handleClearAllTimestamps()}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1 cursor-pointer ${
              isLight
                ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                : 'bg-zinc-800 border-zinc-700 text-zinc-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
          <button
            type="button"
            disabled={savingDraft}
            onClick={() => void handleSaveCloudDraft(false)}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              isLight
                ? 'bg-cyan-50 border-cyan-300 text-cyan-900'
                : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={
              submitting ||
              (!isAdmin && currentCloudRec?.status === 'pending_review' && !hasUnsavedChanges)
            }
            onClick={() => void handleSubmitReview(false)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow-lg flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? 'Validating...'
                : isAdmin
                ? 'Publish Live'
                : currentCloudRec?.status === 'rejected'
                ? 'Resubmit for Publication'
                : currentCloudRec?.status === 'pending_review' && !hasUnsavedChanges
                ? 'Pending Review'
                : 'Submit for Publication'}
            </span>
          </button>
        </div>
      </div>
      )}

      {/* Scrollable Studio Workspace Container */}
      <div
        className={
          isFullscreenHost
            ? 'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-2.5 sm:px-5 py-3 space-y-4 max-w-full'
            : 'space-y-4 max-w-full overflow-x-hidden'
        }
      >
        {/* Prominent Lyric Publication Status & Admin Feedback Banner (Hidden when studio header is hidden for focus) */}
        {!studioHeaderHidden &&
          currentCloudRec &&
          (currentCloudRec.status === 'pending_review' ||
            currentCloudRec.status === 'published' ||
            currentCloudRec.status === 'rejected') && (
            <div
              className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-full overflow-hidden ${
                currentCloudRec.status === 'published'
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
                  : currentCloudRec.status === 'rejected'
                  ? isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-rose-950/40 border-rose-500/45 text-rose-100'
                  : isLight
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {currentCloudRec.status === 'published' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : currentCloudRec.status === 'rejected' ? (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span className="text-xs sm:text-sm font-black">
                    Publication Status:{' '}
                    {currentCloudRec.status === 'published'
                      ? 'Approved / Published'
                      : currentCloudRec.status === 'rejected'
                      ? 'Rejected — Revision Requested'
                      : 'Pending Review'}
                  </span>
                  {currentCloudRec.submittedAtIso && (
                    <span className="text-[11px] opacity-75 font-mono tabular-nums">
                      · Submitted{' '}
                      {new Date(currentCloudRec.submittedAtIso).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
                {currentCloudRec.status === 'rejected' ? (
                  <p className="text-xs leading-relaxed break-words">
                    <span className="font-extrabold">
                      Administrator Feedback
                      {currentCloudRec.reviewedByName
                        ? ` (${currentCloudRec.reviewedByName})`
                        : ''}
                      :
                    </span>{' '}
                    {currentCloudRec.rejectionReason ||
                      'Please review and adjust your lyric timestamps below, then resubmit for publication.'}
                  </p>
                ) : currentCloudRec.status === 'published' ? (
                  <p className="text-xs opacity-90 break-words">
                    Your synchronized karaoke lyrics are approved and live for all Kamweflex listeners. Any new edits you make can be saved as a draft or submitted for re-approval.
                  </p>
                ) : (
                  <p className="text-xs opacity-90 break-words">
                    Your synchronized lyrics and timestamps are preserved and awaiting Administrator review.{hasUnsavedChanges ? ' You have unsaved local edits — click Submit for Publication to update your submission.' : ''}
                  </p>
                )}
              </div>

              {currentCloudRec.status === 'rejected' && !isAdmin && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitReview(false)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Resubmit for Publication</span>
                </button>
              )}
            </div>
          )}
        {/* Non-Blocking Real-Time Multi-Segment AI Processing & Automatic Repair Progress Banner */}
        {aiProcessing && (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              isLight
                ? 'bg-amber-50 border-amber-300 text-zinc-900'
                : 'bg-zinc-900/95 border-amber-500/40 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                <div>
                  <p className="text-xs sm:text-sm font-black">
                    AI Sync Assistant · {aiStageLabel || 'Processing audio segments'} ({aiProgressPct}% ·{' '}
                    {aiElapsedSec.toFixed(1)}s)
                  </p>
                  <p className={`text-xs ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                    {aiProgressMsg ||
                      'Detecting vocal entries, phrasing, and exact chronological lyric timestamps...'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {aiIsRepairing && (
                  <span className="text-xs font-extrabold text-amber-400">
                    Repairing Missing Timestamps
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleCancelAiSync(false)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-extrabold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* Real-Time Line Coverage, Section, Audio Clock & Segment Counters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <div
                className={`rounded-xl border px-3 py-2 font-mono font-bold flex items-center justify-between tabular-nums ${
                  isLight
                    ? 'bg-white border-amber-200 text-zinc-800'
                    : 'bg-zinc-950/80 border-zinc-800 text-emerald-300'
                }`}
              >
                <span className="text-[11px] font-sans font-semibold text-zinc-400">
                  Lines Synced:
                </span>
                <span>
                  {aiTotalLines > 0
                    ? `${aiCompletedLines} / ${aiTotalLines} (${aiLinesPct}%)`
                    : `0 / ${lines.length} (0%)`}
                </span>
              </div>

              <div
                className={`rounded-xl border px-3 py-2 font-mono font-bold flex items-center justify-between tabular-nums ${
                  isLight
                    ? 'bg-white border-amber-200 text-zinc-800'
                    : 'bg-zinc-950/80 border-zinc-800 text-amber-300'
                }`}
              >
                <span className="text-[11px] font-sans font-semibold text-zinc-400">
                  Audio Window:
                </span>
                <span>
                  {formatMmSsClock(aiCurrentAudioMs)} /{' '}
                  {formatMmSsClock(
                    aiTotalAudioMs > 0
                      ? aiTotalAudioMs
                      : Math.round(
                          (studioDurationSec || parseTrackDurationSec(selectedSong.duration)) * 1000
                        )
                  )}
                </span>
              </div>

              <div
                className={`rounded-xl border px-3 py-2 font-mono font-bold flex items-center justify-between tabular-nums ${
                  isLight
                    ? 'bg-white border-amber-200 text-zinc-800'
                    : 'bg-zinc-950/80 border-zinc-800 text-cyan-300'
                }`}
              >
                <span className="text-[11px] font-sans font-semibold text-zinc-400">
                  Segments:
                </span>
                <span>
                  {aiTotalSegments > 0
                    ? `${aiCompletedSegments} / ${aiTotalSegments}`
                    : 'Preparing...'}
                </span>
              </div>

              <div
                className={`rounded-xl border px-3 py-2 font-semibold flex items-center justify-between gap-2 ${
                  isLight
                    ? 'bg-white border-amber-200 text-zinc-800'
                    : 'bg-zinc-950/80 border-zinc-800 text-zinc-200'
                }`}
              >
                <span className="text-[11px] text-zinc-400 shrink-0">Section:</span>
                <span className="truncate text-[11px] text-right">
                  {aiIsRepairing
                    ? `Repairing incomplete timestamps${
                        aiRepairedCount > 0 ? ` (${aiRepairedCount} fixed)` : ''
                      }`
                    : aiSectionLabel || aiStageLabel || 'Analysing vocals'}
                </span>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 transition-all duration-300"
                style={{ width: `${aiProgressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-500">
              Stage:{' '}
              <span className="font-semibold text-amber-500">
                {aiStageLabel || aiProgressStage || 'Preparing audio'}
              </span>{' '}
              · Checkpoints save after each audio section and any missing timestamps are automatically repaired before completion.
            </p>
          </div>
        )}

      {/* Resumable Saved Checkpoint Banner (e.g., after page refresh or temporary disconnect) */}
      {!aiProcessing && !aiErrorBanner && aiSavedCheckpoint && aiSavedCheckpoint.completedSegments > 0 && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isLight
              ? 'bg-cyan-50 border-cyan-300 text-zinc-900'
              : 'bg-cyan-500/10 border-cyan-500/35 text-white'
          }`}
        >
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-black text-cyan-400">
              Saved AI Sync Checkpoint Ready ({aiSavedCheckpoint.completedSegments} /{' '}
              {aiSavedCheckpoint.totalSegments} segments completed)
            </p>
            <p className={`text-xs ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
              Audio analysed up to {formatMmSsClock(aiSavedCheckpoint.currentAudioMs)} /{' '}
              {formatMmSsClock(aiSavedCheckpoint.totalAudioMs)}. Resume from Segment{' '}
              {Math.min(aiSavedCheckpoint.totalSegments, aiSavedCheckpoint.completedSegments + 1)} without starting over, or restart from 00:00.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void handleRunAiSyncAssistant({
                  resumeFromCheckpoint: true,
                  retrySegmentIndex: aiSavedCheckpoint.failedSegmentIndex ?? null,
                })
              }
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Resume Saved Analysis
            </button>
            <button
              type="button"
              onClick={() =>
                void handleRunAiSyncAssistant({
                  restartFresh: true,
                })
              }
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart Entire Analysis
            </button>
          </div>
        </div>
      )}

      {/* Clear Error, Segment Checkpoint Resume & 1-Click Fallback Banner */}
      {aiErrorBanner && !aiProcessing && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-black text-rose-300">
                AI Audio Synchronization Recovery
                {typeof aiErrorBanner.failedSegmentIndex === 'number'
                  ? ` · Failed on Segment ${aiErrorBanner.failedSegmentIndex + 1}${
                      typeof aiErrorBanner.totalSegments === 'number' &&
                      aiErrorBanner.totalSegments > 0
                        ? ` of ${aiErrorBanner.totalSegments}`
                        : ''
                    }`
                  : ''}
                {typeof aiErrorBanner.completedSegments === 'number' &&
                typeof aiErrorBanner.totalSegments === 'number' &&
                aiErrorBanner.totalSegments > 0
                  ? ` (${aiErrorBanner.completedSegments} / ${aiErrorBanner.totalSegments} segments saved)`
                  : ''}
              </p>
              <p className="text-xs text-rose-200/90">{aiErrorBanner.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetryFailedSegment}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />{' '}
              {typeof aiErrorBanner.failedSegmentIndex === 'number'
                ? `Retry Failed Segment (#${aiErrorBanner.failedSegmentIndex + 1})`
                : aiErrorBanner.canResumeFromCheckpoint
                ? 'Retry Failed Segment'
                : 'Retry AI Sync'}
            </button>
            {qcDiagnostics.incompleteCount > 0 && (
              <button
                type="button"
                onClick={handleReSyncIncompleteLines}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 font-black text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Re-Sync Incomplete ({qcDiagnostics.incompleteCount})
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void handleRunAiSyncAssistant({
                  targetIdsOverride: aiErrorBanner.lastTargetIds,
                  restartFresh: true,
                })
              }
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart Entire Analysis
            </button>
            {aiErrorBanner.canFallbackToTap && (
              <button
                type="button"
                onClick={() => {
                  setAiErrorBanner(null);
                  setStudioMode('tap');
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Switch to Tap-to-Sync →
              </button>
            )}
            <button
              type="button"
              onClick={() => setAiErrorBanner(null)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Dismiss error"
            >
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Real Audio Transport + Waveform Timeline */}
      <div
        className={`rounded-2xl border p-3 sm:p-5 space-y-3.5 max-w-full overflow-hidden ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleStudioPlay}
              className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 shadow cursor-pointer whitespace-nowrap"
            >
              {studioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{studioPlaying ? 'Pause Song' : 'Play & Audition Sync'}</span>
            </button>
            <button
              type="button"
              onClick={() => seekStudioSec(0)}
              className={`px-3 py-2 sm:py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                isLight ? 'bg-zinc-100 border-zinc-300' : 'bg-zinc-800 border-zinc-700'
              }`}
            >
              Restart
            </button>
            <button
              type="button"
              onClick={() => seekStudioSec(studioTimeSec - 3)}
              className={`px-2.5 py-2 sm:py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                isLight ? 'bg-zinc-100 border-zinc-300' : 'bg-zinc-800 border-zinc-700'
              }`}
            >
              -3s
            </button>
            <button
              type="button"
              onClick={() => seekStudioSec(studioTimeSec + 3)}
              className={`px-2.5 py-2 sm:py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                isLight ? 'bg-zinc-100 border-zinc-300' : 'bg-zinc-800 border-zinc-700'
              }`}
            >
              +3s
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 max-w-full">
            <div className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-zinc-950 text-amber-400 border border-amber-500/30 font-mono text-xs sm:text-sm font-black whitespace-nowrap">
              {formatLyricTimestamp(Math.round(studioTimeSec * 1000))} /{' '}
              {formatLyricTimestamp(
                Math.round(
                  (studioDurationSec || parseTrackDurationSec(selectedSong.duration)) * 1000
                )
              )}
            </div>
            <select
              value={studioPlaybackRate}
              onChange={(e) => {
                const r = Number(e.target.value) || 1;
                setStudioPlaybackRate(r);
                if (studioAudioRef.current) studioAudioRef.current.playbackRate = r;
              }}
              aria-label="Studio playback speed"
              className={`px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                isLight
                  ? 'bg-zinc-100 border-zinc-300 text-zinc-900'
                  : 'bg-zinc-800 border-zinc-700 text-white'
              }`}
            >
              <option value={0.75}>0.75x Slow Sync</option>
              <option value={1}>1.0x Normal</option>
              <option value={1.25}>1.25x Fast</option>
            </select>

            {/* Smooth-Scrolling Physics Toggle (Linear vs Spring) */}
            <div
              className={`p-1 rounded-xl border flex items-center gap-1 shadow-inner ${
                isLight ? 'bg-zinc-200/90 border-zinc-300' : 'bg-zinc-950 border-zinc-800'
              }`}
              title="Smooth-scrolling mode: Linear (uniform steady travel) vs Spring (physics-based natural deceleration)"
              role="group"
              aria-label="Lyric smooth-scrolling easing mode"
            >
              <span className="text-[10px] uppercase tracking-wider font-extrabold px-1.5 opacity-60 hidden sm:inline">
                Scroll:
              </span>
              <button
                type="button"
                onClick={() => handleSetScrollEasing('linear')}
                title="Linear smooth scrolling: steady, uniform scroll speed"
                aria-pressed={scrollEasingMode === 'linear'}
                className={`px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
                  scrollEasingMode === 'linear'
                    ? 'bg-amber-400 text-zinc-950 shadow-md font-black'
                    : isLight
                    ? 'text-zinc-600 hover:text-zinc-900'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <span>Linear</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetScrollEasing('spring')}
                title="Spring physics scrolling: smooth, velocity-preserving deceleration between lyric lines"
                aria-pressed={scrollEasingMode === 'spring'}
                className={`px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
                  scrollEasingMode === 'spring'
                    ? 'bg-amber-400 text-zinc-950 shadow-md font-black'
                    : isLight
                    ? 'text-zinc-600 hover:text-zinc-900'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Music className="w-3 h-3" />
                <span>Spring</span>
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Waveform Canvas (Mouse & Touch Pointer Seek / Drag Marker) */}
        <div className="space-y-1">
          <canvas
            ref={waveformCanvasRef}
            width={920}
            height={68}
            onPointerDown={(e) => {
              const canvas = waveformCanvasRef.current;
              if (!canvas) return;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore pointer capture error
              }
              const rect = canvas.getBoundingClientRect();
              const effDur = Math.max(
                1,
                studioDurationSec || parseTrackDurationSec(selectedSong.duration) || 180
              );
              const clickSec = ((e.clientX - rect.left) / Math.max(1, rect.width)) * effDur;
              const nearLine = lines.find(
                (l) =>
                  typeof l.startMs === 'number' &&
                  Math.abs(l.startMs / 1000 - clickSec) < effDur * 0.018
              );
              if (nearLine) {
                pushUndoSnapshot();
                draggingLineIdRef.current = nearLine.id;
              } else {
                handleWaveformPointer(e.clientX, null);
              }
            }}
            onPointerMove={(e) => {
              if (draggingLineIdRef.current) {
                handleWaveformPointer(e.clientX, draggingLineIdRef.current);
              }
            }}
            onPointerUp={() => {
              draggingLineIdRef.current = null;
            }}
            onPointerCancel={() => {
              draggingLineIdRef.current = null;
            }}
            className={`w-full h-16 rounded-xl border cursor-pointer touch-none ${
              isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950 border-zinc-800'
            }`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>
              Tap or click waveform to seek · Drag markers to fine-tune (auto-locks manual edit)
            </span>
            <span className="inline-flex items-center gap-2.5">
              <span>High (Green)</span>
              <span>·</span>
              <span>Review (Amber)</span>
              <span>·</span>
              <span>Low (Rose)</span>
              <span>·</span>
              <span>Locked (Indigo)</span>
            </span>
          </div>
        </div>
      </div>

      {/* Hybrid 3-Mode Switcher + Lyrics Text Tab + Mobile Workspace Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStudioMode('ai');
              setMobileWorkspaceTab('editor');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              studioMode === 'ai'
                ? 'bg-amber-500 text-zinc-950 border-amber-400 shadow'
                : isLight
                ? 'bg-white border-zinc-300 text-zinc-700'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" /> 1. AI Automatic Sync
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioMode('tap');
              setMobileWorkspaceTab('editor');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              studioMode === 'tap'
                ? 'bg-amber-500 text-zinc-950 border-amber-400 shadow'
                : isLight
                ? 'bg-white border-zinc-300 text-zinc-700'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" /> 2. Tap-to-Sync
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioMode('manual');
              setMobileWorkspaceTab('editor');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              studioMode === 'manual'
                ? 'bg-amber-500 text-zinc-950 border-amber-400 shadow'
                : isLight
                ? 'bg-white border-zinc-300 text-zinc-700'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> 3. Manual Editing
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioMode('text');
              setMobileWorkspaceTab('editor');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              studioMode === 'text'
                ? 'bg-cyan-500 text-zinc-950 border-cyan-400 shadow'
                : isLight
                ? 'bg-white border-zinc-300 text-zinc-700'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Edit Lyrics Text ({lines.length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Mobile / Tablet Pane Switcher so Live Stage & QC are 1 tap away without scrolling */}
          <div
            className={`flex xl:hidden items-center gap-1 p-1 rounded-xl border ${
              isLight ? 'bg-zinc-200/80 border-zinc-300' : 'bg-zinc-900 border-zinc-800'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileWorkspaceTab('editor')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                mobileWorkspaceTab === 'editor'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sync Editor
            </button>
            <button
              type="button"
              onClick={() => setMobileWorkspaceTab('preview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                mobileWorkspaceTab === 'preview'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Live Stage & QC
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              pushUndoSnapshot();
              setWordSyncEnabled((w) => !w);
            }}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${
              wordSyncEnabled
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                : isLight
                ? 'bg-white border-zinc-300 text-zinc-700'
                : 'bg-zinc-900 border-zinc-800 text-zinc-300'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Word-Level Karaoke: {wordSyncEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 max-w-full">
        <div
          className={`xl:col-span-7 rounded-2xl border p-3 sm:p-5 space-y-4 max-w-full overflow-hidden ${
            mobileWorkspaceTab === 'editor' ? 'block' : 'hidden xl:block'
          } ${
            isLight
              ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
              : 'bg-zinc-900/90 border-zinc-800 text-white'
          }`}
        >
          {studioMode === 'text' ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-black">Lyrics Text Editor</h3>
                  <p className="text-xs text-zinc-500">
                    Paste or type your exact song lyrics (one vocal line per row). AI Sync Assistant preserves every word verbatim without rewriting or translating.
                  </p>
                </div>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-300 text-zinc-900'
                      : 'bg-zinc-800 border-zinc-700 text-white'
                  }`}
                >
                  <option value="English">English</option>
                  <option value="Pidgin / Afrobeats">Pidgin / Afrobeats</option>
                  <option value="Hausa">Hausa</option>
                  <option value="Yoruba">Yoruba</option>
                  <option value="Igbo">Igbo</option>
                  <option value="French">French</option>
                  <option value="Multilingual">Multilingual Mix</option>
                </select>
              </div>

              <textarea
                rows={13}
                value={plainLyrics}
                onChange={(e) => setPlainLyrics(e.target.value)}
                placeholder="Paste or type your song lyrics here, one line per vocal phrase..."
                className={`w-full rounded-xl border p-3.5 text-xs sm:text-sm font-medium leading-relaxed focus:outline-none focus:border-amber-500 ${
                  isLight
                    ? 'bg-zinc-50 border-zinc-300 text-zinc-900'
                    : 'bg-zinc-950 border-zinc-800 text-white'
                }`}
              />

              <div
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  isLight
                    ? 'bg-amber-50/70 border-amber-200 text-zinc-700'
                    : 'bg-amber-500/10 border-amber-500/25 text-zinc-300'
                }`}
              >
                <p className="font-extrabold text-amber-400">
                  How AI Sync Assistant Works:
                </p>
                <p>
                  AI analyzes your song&apos;s actual audio stream to detect vocal entries, pauses, and phrasing, then estimates start/end timestamps for your exact lyrics. Results are saved as a Draft for you to audition and refine before submitting.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCleanNonLyricLines}
                  title="Remove non-sung structural lines (Chorus, Curus, Bridge, Verse headers) and blank spacing lines"
                  aria-label="Clean lyrics: remove non-sung lines and blank spaces"
                  className={`px-3.5 py-2.5 rounded-xl border font-extrabold text-xs inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                    isLight
                      ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Clean Lyrics (Remove Chorus/Bridge &amp; Spaces)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    pushUndoSnapshot();
                    const parsed = buildLinesFromPlainText(plainLyrics, lines);
                    setLines(parsed);
                    setActiveSyncIndex(0);
                    setStudioMode('tap');
                    pushToast(
                      `Prepared ${parsed.length} lyric lines for Tap-to-Sync!`,
                      'success'
                    );
                  }}
                  className={`px-3.5 py-2.5 rounded-xl border font-extrabold text-xs cursor-pointer ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-200'
                  }`}
                >
                  Parse Lines for Tap-to-Sync
                </button>

                <button
                  type="button"
                  disabled={aiProcessing || !plainLyrics.trim()}
                  onClick={() => {
                    pushUndoSnapshot();
                    const parsed = buildLinesFromPlainText(plainLyrics, lines);
                    setLines(parsed);
                    setActiveSyncIndex(0);
                    void handleRunAiSyncAssistant({ sourcePlainText: plainLyrics });
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-400 hover:opacity-95 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>AI Sync Assistant (Analyze Audio & Estimate Timestamps)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* MODE 1: AI AUTOMATIC SYNC DECK */}
              {studioMode === 'ai' && (
                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    isLight
                      ? 'bg-amber-50/70 border-amber-300 text-zinc-900'
                      : 'bg-gradient-to-br from-amber-500/10 via-zinc-900 to-cyan-500/10 border-amber-500/30 text-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                          Mode 1 • AI Sync Assistant
                        </span>
                        {aiQuota?.suspended && !isAdmin ? (
                          <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-400 text-[10px] font-extrabold">
                            AI Sync Paused by Admin
                          </span>
                        ) : aiQuota?.pricing?.shouldCharge && aiQuota.pricing.amountCoins > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[10px] font-extrabold font-mono tabular-nums">
                            {aiQuota.pricing.amountCoins} KM Coins ({aiQuota.pricing.chargeMode.replace(/_/g, ' ')})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-extrabold">
                            {aiQuota?.pricing?.reason === 'verified_artist_free'
                              ? 'Verified Artist Free'
                              : aiQuota?.pricing?.reason?.startsWith('free_trial')
                              ? `Free Trial (${aiQuota.pricing.reason.replace('free_trial_', '')})`
                              : aiQuota?.pricing?.reason === 'already_paid_for_song'
                              ? 'Song Already Unlocked'
                              : 'Free Artist Studio Tool'}
                          </span>
                        )}
                        {aiQuota && (
                          <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                            Hr:{' '}
                            {aiQuota.hourlyLimitEnabled === false
                              ? 'Unlimited'
                              : `${aiQuota.hourlyRemaining}/${aiQuota.hourlyLimit}`}{' '}
                            • Day:{' '}
                            {aiQuota.dailyLimitEnabled === false
                              ? 'Unlimited'
                              : `${aiQuota.dailyRemaining}/${aiQuota.dailyLimit}`}
                            {Number(aiQuota.bonusRemaining || 0) > 0
                              ? ` (+${aiQuota.bonusRemaining} bonus)`
                              : ''}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
                        AI analyzes your song&apos;s actual audio (up to{' '}
                        <span className="font-mono tabular-nums">
                          {aiQuota?.maxAudioMb || karaokeAiConfig.maxAudioMb}MB
                        </span>{' '}
                        /{' '}
                        <span className="font-mono tabular-nums">
                          {Math.round(
                            ((aiQuota?.maxDurationSec || karaokeAiConfig.maxDurationSec) / 60) * 10
                          ) / 10}
                          m
                        </span>
                        ) to detect vocal phrasing and estimate line
                        {wordSyncEnabled ? ' & word' : ''} timestamps while preserving your exact lyrics word-for-word. AI timestamps are an estimate — always audition and verify uncertain lines before submitting.
                      </p>
                    </div>

                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      aria-label="Lyrics language"
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border shrink-0 ${
                        isLight
                          ? 'bg-white border-zinc-300 text-zinc-900'
                          : 'bg-zinc-900 border-zinc-700 text-white'
                      }`}
                    >
                      <option value="English">English</option>
                      <option value="Pidgin / Afrobeats">Pidgin / Afrobeats</option>
                      <option value="Hausa">Hausa</option>
                      <option value="Yoruba">Yoruba</option>
                      <option value="Igbo">Igbo</option>
                      <option value="French">French</option>
                      <option value="Multilingual">Multilingual Mix</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={preserveManualLocks}
                        onChange={(e) => setPreserveManualLocks(e.target.checked)}
                        className="rounded accent-amber-500"
                      />
                      <span>
                        Preserve manually edited/locked lines ({confidenceCounts.locked} locked)
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedLineIds.size > 0 && (
                        <button
                          type="button"
                          disabled={aiProcessing}
                          onClick={() =>
                            void handleRunAiSyncAssistant({
                              targetIdsOverride: Array.from(selectedLineIds),
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 shadow disabled:opacity-40 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate Selected ({selectedLineIds.size})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={aiProcessing || lines.length === 0}
                        onClick={() => void handleRunAiSyncAssistant()}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 shadow-md disabled:opacity-40 cursor-pointer"
                      >
                        {aiProcessing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {lines.some((l) => typeof l.startMs === 'number')
                            ? 'Re-Run AI Sync Assistant'
                            : 'AI Sync Assistant'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Confidence Summary Strip */}
                  {(aiSummary ||
                    confidenceCounts.high + confidenceCounts.medium + confidenceCounts.low > 0) && (
                    <div
                      className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                        isLight
                          ? 'bg-white border-zinc-200 text-zinc-800'
                          : 'bg-zinc-950/80 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-emerald-400 font-extrabold">
                          ● High: {confidenceCounts.high}
                        </span>
                        <span className="text-amber-400 font-extrabold">
                          ● Medium: {confidenceCounts.medium}
                        </span>
                        <span className="text-rose-400 font-extrabold">
                          ● Low: {confidenceCounts.low}
                        </span>
                        {aiSummary && wordSyncEnabled && (
                          <span className="text-cyan-400 font-bold">
                            Word Karaoke: {aiSummary.wordSyncedCount} line(s)
                            {aiSummary.wordFallbackCount > 0
                              ? ` (${aiSummary.wordFallbackCount} fell back to line sync)`
                              : ''}
                          </span>
                        )}
                      </div>
                      {confidenceCounts.uncertain > 0 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleSelectUncertainLines}
                            className="px-2 py-1 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 font-bold cursor-pointer"
                          >
                            Select Uncertain ({confidenceCounts.uncertain})
                          </button>
                          <button
                            type="button"
                            onClick={handleJumpToNextUncertain}
                            className="px-2 py-1 rounded bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold cursor-pointer"
                          >
                            Audition Next Uncertain →
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* MODE 2: TAP-TO-SYNC DECK */}
              {studioMode === 'tap' && (
                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    isLight
                      ? 'bg-amber-50/80 border-amber-300'
                      : 'bg-amber-500/10 border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="space-y-1 min-w-0 flex-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-500 inline-flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Mode 2 • Live Tap-to-Sync (Line {Math.min(lines.length, activeSyncIndex + 1)} of {lines.length || 0})</span>
                      </span>
                      <p
                        className="text-sm sm:text-lg font-black truncate text-amber-300 transition-all duration-300 tracking-wide"
                        style={{
                          textShadow:
                            '0 0 16px rgba(251, 191, 36, 0.95), 0 0 32px rgba(245, 158, 11, 0.65), 0 0 48px rgba(245, 158, 11, 0.35)',
                        }}
                      >
                        {lines[activeSyncIndex]?.text || 'No line selected — add lyrics first'}
                      </p>
                      {activeSyncIndex + 1 < lines.length && (
                        <p className={`text-xs truncate ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                          <span className="font-extrabold uppercase text-[10px] text-zinc-500 mr-1.5">Up Next:</span>
                          <span className="font-semibold italic">&ldquo;{lines[activeSyncIndex + 1]?.text}&rdquo;</span>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={activeSyncIndex <= 0}
                        onClick={() => {
                          const prevIdx = Math.max(0, activeSyncIndex - 1);
                          setActiveSyncIndex(prevIdx);
                          scrollToLineIndex(prevIdx);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border disabled:opacity-40 cursor-pointer ${
                          isLight ? 'bg-white border-zinc-300' : 'bg-zinc-900 border-zinc-700'
                        }`}
                      >
                        ← Previous Line
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          playFromTimestampMs(lines[activeSyncIndex]?.startMs, 0.5)
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                          isLight ? 'bg-white border-zinc-300' : 'bg-zinc-900 border-zinc-700'
                        }`}
                      >
                        Preview Line
                      </button>
                      {activeSyncIndex + 1 < lines.length && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx = activeSyncIndex + 1;
                            setActiveSyncIndex(nextIdx);
                            scrollToLineIndex(nextIdx);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                            isLight ? 'bg-white border-zinc-300' : 'bg-zinc-900 border-zinc-700'
                          }`}
                        >
                          Skip to Next →
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleTapSyncCurrentLine}
                    className="w-full py-4 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-zinc-950 font-black text-sm sm:text-base shadow-lg transition cursor-pointer flex flex-col items-center justify-center gap-0.5"
                  >
                    <span>
                      TAP TO SET TIMESTAMP &amp; AUTO-SCROLL TO NEXT LINE •{' '}
                      {formatLyricTimestamp(Math.round(studioTimeSec * 1000))}
                    </span>
                    <span className="text-[11px] font-bold opacity-80">
                      Press spacebar or tap here • Next line automatically comes up and scrolls into view
                    </span>
                  </button>
                </div>
              )}

              {/* MODE 3: MANUAL EDITING BATCH OFFSET DECK */}
              {studioMode === 'manual' && (
                <div
                  className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                    isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-zinc-950 border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold">Shift Timestamps (ms):</span>
                    <select
                      value={batchScope}
                      onChange={(e) => setBatchScope(e.target.value as 'all' | 'selected')}
                      className={`px-2 py-1 rounded-lg border text-xs font-bold ${
                        isLight ? 'bg-white border-zinc-300' : 'bg-zinc-900 border-zinc-700'
                      }`}
                    >
                      <option value="all">All Lines ({lines.length})</option>
                      <option value="selected">Selected Lines ({selectedLineIds.size})</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setBatchOffsetMs('-250')}
                      className="px-2 py-1 rounded bg-zinc-800 text-zinc-200 text-[11px] font-mono cursor-pointer"
                    >
                      -250
                    </button>
                    <input
                      type="number"
                      step={50}
                      value={batchOffsetMs}
                      onChange={(e) => setBatchOffsetMs(e.target.value)}
                      className={`w-24 px-2.5 py-1.5 rounded-lg border text-xs font-mono ${
                        isLight ? 'bg-white border-zinc-300' : 'bg-zinc-900 border-zinc-700'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setBatchOffsetMs('250')}
                      className="px-2 py-1 rounded bg-zinc-800 text-zinc-200 text-[11px] font-mono cursor-pointer"
                    >
                      +250
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyBatchOffset}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-black cursor-pointer"
                    >
                      Apply Shift
                    </button>
                  </div>
                </div>
              )}

              {/* Filter & Multi-Select Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-zinc-500" />
                  {(
                    [
                      { id: 'all', label: `All (${lines.length})` },
                      {
                        id: 'uncertain',
                        label: `Needs Review (${confidenceCounts.uncertain + qcDiagnostics.missingCount})`,
                      },
                      { id: 'low', label: `Low Confidence (${confidenceCounts.low})` },
                      { id: 'locked', label: `Locked (${confidenceCounts.locked})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLineFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                        lineFilter === f.id
                          ? 'bg-amber-500 text-zinc-950 border-amber-400'
                          : isLight
                          ? 'bg-zinc-100 border-zinc-300 text-zinc-700'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Quick Scroll Physics Toggle */}
                  <div
                    className={`inline-flex items-center rounded-lg p-0.5 border text-[11px] font-extrabold ${
                      isLight
                        ? 'bg-zinc-100 border-zinc-300 text-zinc-700'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                    title="Lyric display smooth-scrolling mode: Linear (steady speed) vs Spring (physics-based deceleration)"
                  >
                    <span className="px-1.5 text-[10px] uppercase tracking-wider text-zinc-500 font-black">
                      Scroll:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSetScrollEasing('linear')}
                      className={`px-2 py-0.5 rounded transition cursor-pointer ${
                        scrollEasingMode === 'linear'
                          ? 'bg-amber-500 text-zinc-950 font-black shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Linear
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetScrollEasing('spring')}
                      className={`px-2 py-0.5 rounded transition cursor-pointer ${
                        scrollEasingMode === 'spring'
                          ? 'bg-amber-500 text-zinc-950 font-black shadow-sm'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Spring
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCleanNonLyricLines}
                    title="Remove non-sung lines (Chorus, Curus, Bridge, Verse headers) and blank spaces"
                    aria-label="Clean lyrics"
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border inline-flex items-center gap-1 cursor-pointer transition active:scale-95 ${
                      isLight
                        ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    <Wand2 className="w-3 h-3 text-amber-400" />
                    <span>Clean Lyrics</span>
                  </button>

                  {selectedLineIds.size > 0 ? (
                    <>
                      <button
                        type="button"
                        disabled={aiProcessing}
                        onClick={() =>
                          void handleRunAiSyncAssistant({
                            targetIdsOverride: Array.from(selectedLineIds),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[11px] font-extrabold cursor-pointer"
                      >
                        AI Re-sync ({selectedLineIds.size})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedLineIds(new Set())}
                        className="text-[11px] text-zinc-400 hover:text-white font-bold cursor-pointer"
                      >
                        Clear Selection
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedLineIds(new Set(visibleIndexedLines.map((x) => x.ln.id)))}
                      className="text-[11px] text-zinc-400 hover:text-amber-400 font-bold cursor-pointer"
                    >
                      Select Visible
                    </button>
                  )}
                </div>
              </div>

              {/* Line-by-Line Interactive List with Automatic Next-Line Spring Scrolling */}
              <div
                ref={lyricsListContainerRef}
                className="relative max-h-[460px] overflow-y-auto space-y-2 pr-1"
              >
                {visibleIndexedLines.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800/70 p-6 text-center text-xs text-zinc-400">
                    No lyric lines match this filter right now.
                  </div>
                ) : (
                  visibleIndexedLines.map(({ ln, idx }) => {
                    const isSelected = idx === activeSyncIndex;
                    const isCurrentlyPlaying = studioPlaying && activePlayingLineIndex === idx;
                    const isActive = isSelected || isCurrentlyPlaying;
                    const isChecked = selectedLineIds.has(ln.id);
                    const isWordOpen = expandedWordLineId === ln.id;
                    const confMeta = getConfidenceBadgeMeta(ln.confidence);

                    // Dynamic singing progress calculation within this active line
                    const lineStartMs = typeof ln.startMs === 'number' ? ln.startMs : 0;
                    const nextLineStartMs = lines[idx + 1]?.startMs;
                    const lineEndMs =
                      typeof ln.endMs === 'number'
                        ? ln.endMs
                        : typeof nextLineStartMs === 'number'
                        ? nextLineStartMs
                        : lineStartMs + 3500;
                    const lineDurationMs = Math.max(500, lineEndMs - lineStartMs);
                    const lineProgressPct = isCurrentlyPlaying
                      ? Math.min(100, Math.max(0, ((studioCurrentMs - lineStartMs) / lineDurationMs) * 100))
                      : 0;

                    const rowCls = isCurrentlyPlaying
                      ? isLight
                        ? 'border-amber-500 bg-gradient-to-r from-amber-100/95 via-amber-50/90 to-white shadow-[0_0_24px_rgba(245,158,11,0.35)] ring-2 ring-amber-400'
                        : 'border-amber-400 bg-gradient-to-r from-amber-500/25 via-amber-400/15 to-transparent shadow-[0_0_32px_rgba(245,158,11,0.4)] ring-2 ring-amber-400/80'
                      : isSelected
                      ? isLight
                        ? 'border-amber-400 bg-amber-50/90 shadow-sm ring-1 ring-amber-400/50'
                        : 'border-amber-500 bg-amber-500/15 shadow-[0_0_20px_rgba(245,158,11,0.2)] ring-1 ring-amber-500/50'
                      : confMeta
                      ? isLight
                        ? confMeta.rowBorderLight
                        : confMeta.rowBorderDark
                      : isLight
                      ? 'border-zinc-200 bg-zinc-50 hover:border-zinc-300'
                      : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700';

                    return (
                      <div
                        key={ln.id}
                        data-studio-line-idx={idx}
                        onClick={() => setActiveSyncIndex(idx)}
                        className={`rounded-xl border p-3 space-y-2 transition ${rowCls}`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleLineSelection(ln.id);
                              }}
                              aria-label={`Select line ${idx + 1}`}
                              className="text-zinc-400 hover:text-amber-400 shrink-0 cursor-pointer"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-amber-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveSyncIndex(idx);
                                if (typeof ln.startMs === 'number') {
                                  playFromTimestampMs(ln.startMs, 0.15);
                                }
                              }}
                              title="Replay song from this lyric line"
                              className={`px-1.5 py-1 rounded inline-flex items-center gap-1 text-[10px] font-mono font-bold shrink-0 cursor-pointer transition ${
                                isCurrentlyPlaying
                                  ? 'bg-amber-400 text-zinc-950 border border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.8)] font-black'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30'
                              }`}
                            >
                              <Play className="w-2.5 h-2.5" /> #{idx + 1}
                            </button>

                            {isCurrentlyPlaying && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/60 text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 animate-pulse shadow-[0_0_10px_rgba(245,158,11,0.4)] shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block" />
                                Singing
                              </span>
                            )}

                            <input
                              type="text"
                              value={ln.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setLines((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, text: val } : item))
                                );
                              }}
                              style={
                                isCurrentlyPlaying
                                  ? {
                                      textShadow:
                                        '0 0 16px rgba(251, 191, 36, 1), 0 0 32px rgba(245, 158, 11, 0.75), 0 0 48px rgba(245, 158, 11, 0.45)',
                                    }
                                  : isSelected
                                  ? {
                                      textShadow: '0 0 12px rgba(251, 191, 36, 0.55)',
                                    }
                                  : undefined
                              }
                              className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-bold transition-all duration-200 ${
                                isCurrentlyPlaying
                                  ? isLight
                                    ? 'bg-amber-100/80 border-amber-500 text-amber-950'
                                    : 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                                  : isSelected
                                  ? isLight
                                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                                    : 'bg-zinc-900 border-amber-500/60 text-amber-200'
                                  : isLight
                                  ? 'bg-white border-zinc-300 text-zinc-900'
                                  : 'bg-zinc-900 border-zinc-700 text-white'
                              }`}
                            />
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <input
                              type="text"
                              key={`${ln.id}_start_${ln.startMs ?? 'null'}`}
                              defaultValue={
                                typeof ln.startMs === 'number'
                                  ? formatLyricTimestamp(ln.startMs)
                                  : ''
                              }
                              placeholder="mm:ss.xx"
                              title="Line Start Timestamp (mm:ss.xx)"
                              onBlur={(e) => {
                                const parsed = parseFormattedTimeInput(e.target.value);
                                const clampedStart =
                                  parsed !== null
                                    ? clampSingleTimestampMs(parsed, effectiveAudioDurationMs, 60)
                                    : null;
                                if (clampedStart !== ln.startMs) {
                                  pushUndoSnapshot();
                                  setLines((prev) =>
                                    prev.map((item, i) => {
                                      if (i !== idx) return item;
                                      const adjustedEnd =
                                        clampedStart !== null &&
                                        typeof item.endMs === 'number' &&
                                        item.endMs <= clampedStart
                                          ? clampSingleTimestampMs(
                                              clampedStart + 1000,
                                              effectiveAudioDurationMs,
                                              0
                                            )
                                          : item.endMs;
                                      return {
                                        ...item,
                                        startMs: clampedStart,
                                        endMs: adjustedEnd,
                                        manuallyEdited: clampedStart !== null,
                                        confidence: clampedStart !== null ? 'high' : undefined,
                                        confidenceNote:
                                          clampedStart !== null
                                            ? 'Manually edited by artist'
                                            : undefined,
                                      };
                                    })
                                  );
                                }
                              }}
                              className={`w-22 px-2 py-1 rounded-lg border font-mono text-xs font-extrabold text-center ${
                                typeof ln.startMs === 'number'
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                                  : isLight
                                  ? 'bg-white border-zinc-300 text-zinc-500'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            />

                            <input
                              type="text"
                              key={`${ln.id}_end_${ln.endMs ?? 'null'}`}
                              defaultValue={
                                typeof ln.endMs === 'number'
                                  ? formatLyricTimestamp(ln.endMs)
                                  : ''
                              }
                              placeholder="end mm:ss"
                              title="Line End Timestamp (mm:ss.xx)"
                              onBlur={(e) => {
                                const parsed = parseFormattedTimeInput(e.target.value);
                                const clampedEnd =
                                  parsed !== null
                                    ? clampSingleTimestampMs(parsed, effectiveAudioDurationMs, 0)
                                    : null;
                                if (clampedEnd !== ln.endMs) {
                                  pushUndoSnapshot();
                                  setLines((prev) =>
                                    prev.map((item, i) => {
                                      if (i !== idx) return item;
                                      const safeEnd =
                                        clampedEnd !== null && typeof item.startMs === 'number'
                                          ? Math.max(
                                              Math.min(
                                                effectiveAudioDurationMs > 0
                                                  ? effectiveAudioDurationMs
                                                  : clampedEnd,
                                                item.startMs + 20
                                              ),
                                              clampedEnd
                                            )
                                          : clampedEnd;
                                      return { ...item, endMs: safeEnd, manuallyEdited: true };
                                    })
                                  );
                                }
                              }}
                              className={`w-22 px-2 py-1 rounded-lg border font-mono text-[11px] font-bold text-center ${
                                typeof ln.endMs === 'number'
                                  ? isLight
                                    ? 'bg-cyan-50 border-cyan-300 text-cyan-700'
                                    : 'bg-cyan-950/40 border-cyan-500/30 text-cyan-300'
                                  : isLight
                                  ? 'bg-white border-zinc-300 text-zinc-500'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            />

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNudgeLineMs(ln.id, -100);
                              }}
                              title="Shift 100ms earlier"
                              className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-200 text-[10px] font-mono font-bold hover:bg-zinc-700 cursor-pointer"
                            >
                              -100
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNudgeLineMs(ln.id, -50);
                              }}
                              title="Shift 50ms earlier"
                              className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-200 text-[10px] font-mono font-bold hover:bg-zinc-700 cursor-pointer"
                            >
                              -50
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNudgeLineMs(ln.id, 50);
                              }}
                              title="Shift 50ms later"
                              className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-200 text-[10px] font-mono font-bold hover:bg-zinc-700 cursor-pointer"
                            >
                              +50
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNudgeLineMs(ln.id, 100);
                              }}
                              title="Shift 100ms later"
                              className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-200 text-[10px] font-mono font-bold hover:bg-zinc-700 cursor-pointer"
                            >
                              +100
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetLineTimestampToPlayhead(idx);
                              }}
                              title="Set this line timestamp to current audio playhead and auto-advance to next line"
                              className="px-2.5 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-300 hover:text-white border border-amber-500/40 text-[10px] font-black inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <Clock className="w-2.5 h-2.5 text-amber-400" />
                              <span>Set Timestamp</span>
                            </button>
                          </div>
                        </div>

                        {/* Dynamic Glowing Singing Progress Bar */}
                        {isCurrentlyPlaying && (
                          <div className="w-full h-1 bg-zinc-800/80 rounded-full overflow-hidden shadow-inner">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 shadow-[0_0_14px_rgba(251,191,36,0.95)] transition-all duration-100 ease-out rounded-full"
                              style={{ width: `${lineProgressPct}%` }}
                            />
                          </div>
                        )}

                        {/* Per-Line Confidence Indicator + Manual Lock + Single-Line AI Re-Sync */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {confMeta && (
                              <span
                                title={ln.confidenceNote || confMeta.label}
                                className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${confMeta.cls}`}
                              >
                                {confMeta.shortLabel}
                                {typeof ln.confidenceScore === 'number'
                                  ? ` (${Math.round(ln.confidenceScore * 100)}%)`
                                  : ''}
                              </span>
                            )}
                            {ln.manuallyEdited && (
                              <span className="px-2 py-0.5 rounded border bg-indigo-500/15 border-indigo-500/35 text-indigo-300 text-[10px] font-extrabold inline-flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> Locked (Manual)
                              </span>
                            )}
                            {ln.confidenceNote && (
                              <span className="text-[10px] text-zinc-500 truncate max-w-[260px]">
                                {ln.confidenceNote}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={aiProcessing}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRunAiSyncAssistant({ targetIdsOverride: [ln.id] });
                              }}
                              title="Re-run AI Sync on this line only"
                              className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[10px] font-extrabold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                            >
                              <Wand2 className="w-2.5 h-2.5" /> AI Re-sync Line
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLines((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, manuallyEdited: !item.manuallyEdited }
                                      : item
                                  )
                                );
                              }}
                              title={
                                ln.manuallyEdited
                                  ? 'Unlock line so AI Sync can update it'
                                  : 'Lock line timestamp so AI Sync never overwrites it'
                              }
                              className="px-2 py-0.5 rounded bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {ln.manuallyEdited ? (
                                <>
                                  <Unlock className="w-2.5 h-2.5" /> Unlock
                                </>
                              ) : (
                                <>
                                  <Lock className="w-2.5 h-2.5" /> Lock
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSplitLine(idx);
                              }}
                              className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Scissors className="w-3 h-3" /> Split
                            </button>
                            {idx < lines.length - 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMergeWithNext(idx);
                                }}
                                className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Merge className="w-3 h-3" /> Merge Next
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                pushUndoSnapshot();
                                const copy = [...lines];
                                copy.splice(idx + 1, 0, {
                                  id: `ln_${Date.now()}_ins`,
                                  text: 'New lyric line',
                                  startMs: null,
                                  endMs: null,
                                });
                                setLines(copy);
                              }}
                              className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> Insert Below
                            </button>
                            {(wordSyncEnabled || (Array.isArray(ln.words) && ln.words.length > 0)) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isWordOpen) {
                                    setExpandedWordLineId(null);
                                  } else {
                                    setExpandedWordLineId(ln.id);
                                    setActiveWordTapIdx(0);
                                    if (!ln.words || ln.words.length === 0) {
                                      setLines((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? { ...item, words: initializeWordsForLine(item) }
                                            : item
                                        )
                                      );
                                    }
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold cursor-pointer"
                              >
                                {isWordOpen
                                  ? 'Hide Word Karaoke'
                                  : `Word Timing (${ln.words?.length || ln.text.trim().split(/\s+/).filter(Boolean).length})`}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                pushUndoSnapshot();
                                const copy = [...lines];
                                [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                setLines(copy);
                              }}
                              className="p-1 rounded hover:bg-zinc-800 text-zinc-400 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === lines.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                pushUndoSnapshot();
                                const copy = [...lines];
                                [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                setLines(copy);
                              }}
                              className="p-1 rounded hover:bg-zinc-800 text-zinc-400 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                pushUndoSnapshot();
                                setLines((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              className="p-1 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Word-Level Karaoke Review & Manual Editor */}
                        {isWordOpen && Array.isArray(ln.words) && (
                          <div className="mt-2 pt-2.5 border-t border-zinc-800 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[11px] font-extrabold text-emerald-400">
                                Word-Level Karaoke Editor (Word {activeWordTapIdx + 1} of{' '}
                                {ln.words.length})
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTapWordTiming(ln.id);
                                  }}
                                  className="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 font-black text-[11px] cursor-pointer"
                                >
                                  Tap Word &quot;{ln.words[activeWordTapIdx]?.word || ''}&quot; Now
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    pushUndoSnapshot();
                                    setLines((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, words: undefined } : item
                                      )
                                    );
                                    setExpandedWordLineId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-[10px] font-bold cursor-pointer"
                                >
                                  Use Line-Level Only
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {ln.words.map((w, wIdx) => (
                                <div
                                  key={`${ln.id}_wchip_${wIdx}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveWordTapIdx(wIdx);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] cursor-pointer ${
                                    wIdx === activeWordTapIdx
                                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                      : isLight
                                      ? 'bg-white border-zinc-300 text-zinc-800'
                                      : 'bg-zinc-900 border-zinc-700 text-zinc-200'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveWordTapIdx(wIdx);
                                      playFromTimestampMs(w.startMs, 0.1);
                                    }}
                                    className="font-extrabold truncate text-left hover:underline cursor-pointer"
                                    title="Click to audition this word"
                                  >
                                    {w.word}
                                  </button>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <input
                                      type="text"
                                      key={`${ln.id}_ws_${wIdx}_${w.startMs}`}
                                      defaultValue={formatLyricTimestamp(w.startMs)}
                                      onBlur={(e) =>
                                        handleUpdateSingleWordTiming(
                                          ln.id,
                                          wIdx,
                                          'startMs',
                                          e.target.value
                                        )
                                      }
                                      className="w-18 px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-amber-300 font-mono text-[10px] text-center"
                                    />
                                    <span className="text-zinc-500">→</span>
                                    <input
                                      type="text"
                                      key={`${ln.id}_we_${wIdx}_${w.endMs ?? 0}`}
                                      defaultValue={formatLyricTimestamp(w.endMs ?? w.startMs + 300)}
                                      onBlur={(e) =>
                                        handleUpdateSingleWordTiming(
                                          ln.id,
                                          wIdx,
                                          'endMs',
                                          e.target.value
                                        )
                                      }
                                      className="w-18 px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-cyan-300 font-mono text-[10px] text-center"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Live Synchronized Karaoke Preview + Quality Control */}
        <div
          className={`xl:col-span-5 space-y-4 ${
            mobileWorkspaceTab === 'preview' ? 'block' : 'hidden xl:block'
          }`}
        >
          <KaraokeLyricsViewer
            songTitle={selectedSong.title}
            artistName={selectedSong.artistName}
            coverUrl={selectedSong.coverUrl}
            lines={lines}
            currentTimeSec={studioPlayheadSec}
            isPlaying={studioPlaying}
            wordSyncEnabled={
              wordSyncEnabled || lines.some((l) => Array.isArray(l.words) && l.words.length > 0)
            }
            mode="normal"
            lightMode={isLight}
            scrollEasingMode={scrollEasingMode}
            onToggleScrollEasing={handleSetScrollEasing}
            onSeekSec={(sec) => {
              seekStudioSec(sec);
            }}
            onToggleFullscreen={() => setFullscreenPreview(true)}
            compactHeightClass="max-h-[340px]"
          />

          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              isLight
                ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
                : 'bg-zinc-900/90 border-zinc-800 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                {qcDiagnostics.warnings.length === 0 && lines.length > 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">Sync Quality Verified</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-400">
                      Quality Control ({qcDiagnostics.warnings.length} Notice
                      {qcDiagnostics.warnings.length === 1 ? '' : 's'})
                    </span>
                  </>
                )}
              </span>
              <span className="text-[11px] font-bold text-zinc-500 tabular-nums">
                {lines.length - qcDiagnostics.missingCount} / {lines.length} Timed
              </span>
            </div>

            {qcDiagnostics.warnings.length === 0 ? (
              <p className="text-xs text-zinc-400">
                Every lyric line has sequential start and end timestamps within the song duration. Play the song above to audition, export .LRC / .SRT, or click Submit Review!
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-amber-300/90">
                {qcDiagnostics.warnings.slice(0, 6).map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {qcDiagnostics.incompleteCount > 0 && !aiProcessing && (
                <button
                  type="button"
                  onClick={handleReSyncIncompleteLines}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-Sync Incomplete Lines ({qcDiagnostics.incompleteCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadLrcFile}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-200'
                }`}
              >
                <Download className="w-3.5 h-3.5" /> Export .LRC
              </button>
              <button
                type="button"
                onClick={handleDownloadSrtFile}
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  isLight
                    ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-200'
                }`}
              >
                <Download className="w-3.5 h-3.5" /> Export .SRT
              </button>
            </div>

            <p className="text-[11px] text-zinc-500 pt-1 border-t border-zinc-800/50">
              Tip: Click any lyric line in the live preview above or press the green Play button on any row to replay directly from its timestamp.
            </p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

// ADMIN LYRICS REVIEW QUEUE PANEL
export const AdminLyricsReviewPanel: React.FC = () => {
  const {
    songLyricsMap,
    tracks,
    reviewSongLyrics,
    effectiveColorMode,
    isPlaying: globalPlaying,
    togglePlayPause: toggleGlobal,
  } = usePlatform();

  const isLight = effectiveColorMode === 'light';
  const [filter, setFilter] = useState<'pending_review' | 'published' | 'rejected' | 'all'>(
    'pending_review'
  );
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [processing, setProcessing] = useState(false);
  const [fullscreenStage, setFullscreenStage] = useState(false);
  useRegisterBackOverlay(
    'karaoke_admin_review_fullscreen',
    fullscreenStage,
    () => setFullscreenStage(false),
    72
  );
  const [resolvedAudio, setResolvedAudio] = useState('');

  const reviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [reviewTimeSec, setReviewTimeSec] = useState(0);
  const [reviewPlaying, setReviewPlaying] = useState(false);

  const allRecords = useMemo(() => {
    const arr = Object.values(songLyricsMap) as SongLyricsRecord[];
    return arr.sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a));
  }, [songLyricsMap]);

  const filteredRecords = useMemo(() => {
    if (filter === 'all') return allRecords;
    return allRecords.filter((r) => r.status === filter);
  }, [allRecords, filter]);

  const activeRecord = useMemo(
    () =>
      allRecords.find((r) => r.songId === selectedSongId) ||
      filteredRecords[0] ||
      null,
    [allRecords, filteredRecords, selectedSongId]
  );

  const activeTrack = useMemo(
    () => (activeRecord ? tracks.find((t) => t.id === activeRecord.songId) || null : null),
    [activeRecord, tracks]
  );

  useEffect(() => {
    setReviewPlaying(false);
    setReviewTimeSec(0);
    setRejectionNote('');
    setResolvedAudio('');
    if (!activeTrack) return;
    let cancelled = false;
    void resolvePlayableMediaUrl(activeTrack.audioUrl, activeTrack.storagePath).then((url) => {
      if (!cancelled) setResolvedAudio(url);
    });
    return () => {
      cancelled = true;
    };
  }, [activeRecord?.songId, activeTrack?.audioUrl, activeTrack?.storagePath]);

  const handleDecision = async (decision: 'published' | 'rejected') => {
    if (!activeRecord) return;
    if (decision === 'rejected' && rejectionNote.trim().length < 3) {
      return;
    }
    setProcessing(true);
    try {
      reviewAudioRef.current?.pause();
      const ok = await reviewSongLyrics(activeRecord.songId, decision, rejectionNote.trim());
      if (ok) setRejectionNote('');
    } finally {
      setProcessing(false);
    }
  };

  const pendingCount = allRecords.filter((r) => r.status === 'pending_review').length;

  return (
    <div className="space-y-5">
      <div
        className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isLight
            ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-black">Karaoke Lyrics Review & Publishing</h2>
            {pendingCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-md bg-amber-500 text-zinc-950 text-xs font-black">
                {pendingCount} Pending
              </span>
            )}
          </div>
          <p className={`text-xs sm:text-sm ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
            Audition artist-synchronized karaoke lyrics with live audio playback before publishing to listeners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'pending_review', label: `Pending (${pendingCount})` },
              { id: 'published', label: 'Published' },
              { id: 'rejected', label: 'Needs Revision' },
              { id: 'all', label: `All (${allRecords.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                filter === tab.id
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : isLight
                  ? 'bg-zinc-100 border-zinc-300 text-zinc-700'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <div
          className={`rounded-2xl border p-10 text-center text-xs font-semibold ${
            isLight
              ? 'bg-white border-zinc-200 text-zinc-600'
              : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
          }`}
        >
          No synchronized lyrics submissions in this view right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-2.5">
            {filteredRecords.map((rec) => {
              const badge = getStatusBadgeMeta(rec.status);
              const selected = activeRecord?.songId === rec.songId;
              const recTrack = tracks.find((t) => t.id === rec.songId);
              return (
                <button
                  key={rec.songId}
                  type="button"
                  onClick={() => setSelectedSongId(rec.songId)}
                  className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                    selected
                      ? 'border-amber-500 bg-amber-500/10'
                      : isLight
                      ? 'bg-white border-zinc-200 hover:border-zinc-300 text-zinc-900'
                      : 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-700 text-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {recTrack?.coverUrl ? (
                      <ResilientImage
                        src={recTrack.coverUrl}
                        fallbackSrc={recTrack.originalCoverUrl}
                        storagePath={recTrack.coverStoragePath}
                        kind="cover"
                        alt={rec.trackTitle}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-400">
                        <Music className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="text-sm font-black truncate">{rec.trackTitle}</h4>
                      <p className="text-xs text-zinc-500 truncate">
                        {rec.artistName} • {rec.syncedLyrics.length} lines
                        {rec.synchronizationMethod === 'ai'
                          ? ' • AI Assisted'
                          : rec.synchronizationMethod === 'word'
                          ? ' • Word Sync'
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold border shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {activeRecord && (
              <>
                <audio
                  ref={reviewAudioRef}
                  src={resolvedAudio || undefined}
                  preload="auto"
                  onTimeUpdate={(e) => setReviewTimeSec(e.currentTarget.currentTime || 0)}
                  onPlay={() => setReviewPlaying(true)}
                  onPause={() => setReviewPlaying(false)}
                  onEnded={() => setReviewPlaying(false)}
                />

                {fullscreenStage && (
                  <KaraokeLyricsViewer
                    songTitle={activeRecord.trackTitle}
                    artistName={activeRecord.artistName}
                    coverUrl={activeTrack?.coverUrl}
                    lines={activeRecord.syncedLyrics}
                    currentTimeSec={reviewTimeSec}
                    wordSyncEnabled={
                      activeRecord.synchronizationMethod === 'word' ||
                      activeRecord.syncedLyrics.some(
                        (l) => Array.isArray(l.words) && l.words.length > 0
                      )
                    }
                    mode="fullscreen"
                    onSeekSec={(s) => {
                      if (reviewAudioRef.current) reviewAudioRef.current.currentTime = s;
                      setReviewTimeSec(s);
                    }}
                    onToggleFullscreen={() => setFullscreenStage(false)}
                    onClose={() => setFullscreenStage(false)}
                  />
                )}

                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    isLight
                      ? 'bg-white border-zinc-200 text-zinc-900 shadow-sm'
                      : 'bg-zinc-900/90 border-zinc-800 text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const el = reviewAudioRef.current;
                          if (!el) return;
                          if (el.paused) {
                            if (globalPlaying) toggleGlobal();
                            void el.play().catch(() => {});
                          } else {
                            el.pause();
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        {reviewPlaying ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                        <span>{reviewPlaying ? 'Pause Audition' : 'Play & Test Sync'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (reviewAudioRef.current) reviewAudioRef.current.currentTime = 0;
                          setReviewTimeSec(0);
                        }}
                        className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Restart
                      </button>
                    </div>
                    <span className="font-mono text-xs font-black text-amber-400">
                      {formatLyricTimestamp(Math.round(reviewTimeSec * 1000))}
                    </span>
                  </div>

                  <KaraokeLyricsViewer
                    songTitle={activeRecord.trackTitle}
                    artistName={activeRecord.artistName}
                    coverUrl={activeTrack?.coverUrl}
                    lines={activeRecord.syncedLyrics}
                    currentTimeSec={reviewTimeSec}
                    wordSyncEnabled={
                      activeRecord.synchronizationMethod === 'word' ||
                      activeRecord.syncedLyrics.some(
                        (l) => Array.isArray(l.words) && l.words.length > 0
                      )
                    }
                    lightMode={isLight}
                    onSeekSec={(s) => {
                      if (reviewAudioRef.current) reviewAudioRef.current.currentTime = s;
                      setReviewTimeSec(s);
                    }}
                    onToggleFullscreen={() => setFullscreenStage(true)}
                    compactHeightClass="max-h-[320px]"
                  />

                  <div className="pt-2 space-y-3 border-t border-zinc-800/50">
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={rejectionNote}
                        onChange={(e) => setRejectionNote(e.target.value)}
                        placeholder="Required reason for artist when rejecting / requesting corrections..."
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                          isLight
                            ? 'bg-zinc-50 border-zinc-300 text-zinc-900'
                            : 'bg-zinc-950 border-zinc-800 text-white'
                        }`}
                      />
                      <p className="text-[11px] text-zinc-500">
                        A clear feedback reason (at least 3 characters) is required when rejecting lyrics so the artist can correct and resubmit.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={processing || rejectionNote.trim().length < 3}
                        onClick={() => void handleDecision('rejected')}
                        title={
                          rejectionNote.trim().length < 3
                            ? 'Enter a rejection reason above first'
                            : 'Reject lyrics and send feedback to artist'
                        }
                        className="px-4 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject &amp; Send Feedback</span>
                      </button>
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => void handleDecision('published')}
                        className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve &amp; Publish Live</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
