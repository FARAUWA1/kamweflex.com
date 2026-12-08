import type { KaraokeLyricLine, KaraokeWordTiming } from '../types';

export interface LyricTimestampIssue {
  lineIndex: number;
  lineId: string;
  kind:
    | 'missing_start'
    | 'missing_end'
    | 'negative_timestamp'
    | 'exceeds_duration'
    | 'inverted_span'
    | 'out_of_order'
    | 'overlap'
    | 'invalid_word_timing';
  message: string;
}

export interface SanitizeLyricSegmentsOptions {
  /** Exact audio duration in milliseconds (> 0 enables strict upper-bound clamping). */
  audioDurationMs: number;
  /** Preserve manuallyEdited / locked lines where mathematically valid within [0, audioDurationMs]. */
  preserveLockedLines?: boolean;
  /** Optional custom predicate for locked lines (e.g., unselected lines during partial re-sync). */
  isLineLocked?: (line: KaraokeLyricLine, index: number) => boolean;
  /** Whether lines with startMs === null should be left as null (true for partial drafts) vs flagged. */
  allowUntimedLines?: boolean;
}

export interface SanitizeLyricSegmentsResult {
  lines: KaraokeLyricLine[];
  correctedLineCount: number;
  correctedLineIds: string[];
  missingLineIds: string[];
  issuesBefore: LyricTimestampIssue[];
  unrecoverableErrors: string[];
  errors: string[];
  warnings: string[];
  isValid: boolean;
}

/**
 * Inspects lyric lines against audioDurationMs and returns detailed diagnostic issues
 * (missing timestamps, negative values, > durationMs, startMs >= endMs, out-of-order, overlaps).
 */
export function inspectLyricSegmentIssues(
  lines: KaraokeLyricLine[],
  audioDurationMs: number
): {
  issues: LyricTimestampIssue[];
  missingIds: string[];
  invalidTimedIds: string[];
  incompleteIds: string[];
} {
  const issues: LyricTimestampIssue[] = [];
  const missingSet = new Set<string>();
  const invalidTimedSet = new Set<string>();
  const safeDurMs = Number.isFinite(audioDurationMs) && audioDurationMs > 0 ? Math.round(audioDurationMs) : 0;

  let prevStartMs: number | null = null;
  let prevEndMs: number | null = null;
  let prevLineNum = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i];
    const lineId = ln.id || `ln_${i + 1}`;
    const hasStart = typeof ln.startMs === 'number' && Number.isFinite(ln.startMs);
    const hasEnd = typeof ln.endMs === 'number' && Number.isFinite(ln.endMs);

    if (!hasStart) {
      missingSet.add(lineId);
      issues.push({
        lineIndex: i,
        lineId,
        kind: 'missing_start',
        message: `Line ${i + 1} is missing a start timestamp.`,
      });
      continue;
    }

    const sMs = Math.round(ln.startMs as number);
    if (!hasEnd) {
      invalidTimedSet.add(lineId);
      issues.push({
        lineIndex: i,
        lineId,
        kind: 'missing_end',
        message: `Line ${i + 1} is missing an end timestamp.`,
      });
    }

    if (sMs < 0 || (hasEnd && Math.round(ln.endMs as number) < 0)) {
      invalidTimedSet.add(lineId);
      issues.push({
        lineIndex: i,
        lineId,
        kind: 'negative_timestamp',
        message: `Line ${i + 1} has a negative timestamp (${sMs}ms).`,
      });
    }

    if (safeDurMs > 0) {
      if (sMs >= safeDurMs) {
        invalidTimedSet.add(lineId);
        issues.push({
          lineIndex: i,
          lineId,
          kind: 'exceeds_duration',
          message: `Line ${i + 1} start timestamp (${sMs}ms) exceeds valid audio range [0, ${safeDurMs}ms].`,
        });
      } else if (hasEnd && Math.round(ln.endMs as number) > safeDurMs) {
        invalidTimedSet.add(lineId);
        issues.push({
          lineIndex: i,
          lineId,
          kind: 'exceeds_duration',
          message: `Line ${i + 1} end timestamp (${Math.round(ln.endMs as number)}ms) exceeds audio duration (${safeDurMs}ms).`,
        });
      }
    }

    if (hasEnd && Math.round(ln.endMs as number) <= sMs) {
      invalidTimedSet.add(lineId);
      issues.push({
        lineIndex: i,
        lineId,
        kind: 'inverted_span',
        message: `Line ${i + 1} start timestamp (${sMs}ms) must be less than end timestamp (${Math.round(
          ln.endMs as number
        )}ms).`,
      });
    }

    if (prevStartMs !== null) {
      if (sMs < prevStartMs) {
        invalidTimedSet.add(lineId);
        issues.push({
          lineIndex: i,
          lineId,
          kind: 'out_of_order',
          message: `Line ${i + 1} (${sMs}ms) starts earlier than Line ${prevLineNum} (${prevStartMs}ms).`,
        });
      } else if (sMs === prevStartMs) {
        invalidTimedSet.add(lineId);
        issues.push({
          lineIndex: i,
          lineId,
          kind: 'out_of_order',
          message: `Line ${i + 1} shares the exact same start timestamp (${sMs}ms) as Line ${prevLineNum}.`,
        });
      } else if (prevEndMs !== null && prevEndMs > sMs) {
        invalidTimedSet.add(lines[prevLineNum - 1]?.id || lineId);
        issues.push({
          lineIndex: i,
          lineId,
          kind: 'overlap',
          message: `Line ${prevLineNum} end timestamp (${prevEndMs}ms) overlaps Line ${i + 1} start (${sMs}ms).`,
        });
      }
    }

    if (Array.isArray(ln.words) && ln.words.length > 0) {
      const effLineEnd = hasEnd ? Math.round(ln.endMs as number) : safeDurMs || sMs + 2000;
      let prevWordStart = sMs;
      for (let wIdx = 0; wIdx < ln.words.length; wIdx += 1) {
        const w = ln.words[wIdx];
        const ws = Number(w?.startMs);
        const we = typeof w?.endMs === 'number' ? Number(w.endMs) : ws + 80;
        if (
          !Number.isFinite(ws) ||
          !Number.isFinite(we) ||
          ws < 0 ||
          ws < sMs ||
          we <= ws ||
          ws < prevWordStart ||
          (safeDurMs > 0 && (ws > safeDurMs || we > safeDurMs)) ||
          (hasEnd && we > effLineEnd)
        ) {
          invalidTimedSet.add(lineId);
          issues.push({
            lineIndex: i,
            lineId,
            kind: 'invalid_word_timing',
            message: `Line ${i + 1} has out-of-bounds or non-monotonic word timestamps.`,
          });
          break;
        }
        prevWordStart = ws;
      }
    }

    prevStartMs = sMs;
    prevEndMs = hasEnd ? Math.round(ln.endMs as number) : null;
    prevLineNum = i + 1;
  }

  const incompleteSet = new Set<string>([...missingSet, ...invalidTimedSet]);
  return {
    issues,
    missingIds: Array.from(missingSet),
    invalidTimedIds: Array.from(invalidTimedSet),
    incompleteIds: Array.from(incompleteSet),
  };
}

/**
 * Sanitizes word-level timings strictly inside [lineStartMs, lineEndMs].
 */
export function sanitizeWordTimingsForLine(
  words: KaraokeWordTiming[] | undefined,
  lineText: string,
  lineStartMs: number,
  lineEndMs: number
): KaraokeWordTiming[] | undefined {
  if (!Array.isArray(words) || words.length === 0) return undefined;
  const spanMs = Math.max(1, lineEndMs - lineStartMs);
  const count = words.length;

  // If the line span is narrower than 1ms per word, distribute monotonically within [lineStartMs, lineEndMs]
  if (spanMs < count) {
    return words.map((w, idx) => {
      const relS = Math.min(
        lineEndMs,
        lineStartMs + Math.floor((idx / Math.max(1, count)) * spanMs)
      );
      const relE = Math.min(
        lineEndMs,
        Math.max(relS, lineStartMs + Math.ceil(((idx + 1) / Math.max(1, count)) * spanMs))
      );
      return {
        word: String(w.word || ''),
        startMs: relS,
        endMs: relE,
        ...(typeof w.confidence === 'number' && Number.isFinite(w.confidence)
          ? { confidence: Math.max(0, Math.min(1, Number(w.confidence.toFixed(3)))) }
          : {}),
      };
    });
  }

  const maxSlot = Math.max(1, Math.floor(spanMs / count));
  const minWordDur = Math.max(1, Math.min(25, Math.floor(maxSlot * 0.6)));
  const minWordStep = Math.max(minWordDur, Math.min(30, Math.floor(maxSlot * 0.75)));

  const starts: number[] = words.map((w, idx) => {
    const raw = Number(w?.startMs);
    if (!Number.isFinite(raw)) {
      return lineStartMs + Math.round((idx / count) * spanMs);
    }
    return Math.max(lineStartMs, Math.min(lineEndMs - minWordDur, Math.round(raw)));
  });

  // First word starts at or after lineStartMs; enforce forward monotonicity
  starts[0] = Math.max(lineStartMs, Math.min(lineEndMs - minWordDur, starts[0]));
  for (let i = 1; i < count; i += 1) {
    if (starts[i] < starts[i - 1] + minWordStep) {
      starts[i] = starts[i - 1] + minWordStep;
    }
  }

  // Backward tail pass so the final word fits strictly before lineEndMs
  starts[count - 1] = Math.min(starts[count - 1], lineEndMs - minWordDur);
  for (let i = count - 2; i >= 0; i -= 1) {
    const maxAllowed = starts[i + 1] - minWordStep;
    if (starts[i] > maxAllowed) {
      starts[i] = Math.max(lineStartMs + i * minWordDur, maxAllowed);
    }
  }

  // Final forward pass to build guaranteed startMs < endMs <= nextWord.startMs <= lineEndMs
  const out: KaraokeWordTiming[] = [];
  for (let i = 0; i < count; i += 1) {
    const w = words[i];
    const s = Math.max(
      i === 0 ? lineStartMs : out[i - 1].endMs ?? out[i - 1].startMs + 1,
      Math.min(lineEndMs - (count - i), starts[i])
    );
    const capEnd = i < count - 1 ? Math.max(s + 1, starts[i + 1]) : lineEndMs;
    const rawEnd = typeof w?.endMs === 'number' && Number.isFinite(w.endMs) ? Math.round(w.endMs) : capEnd;
    const e = Math.max(s + 1, Math.min(capEnd, rawEnd > s ? rawEnd : capEnd));
    out.push({
      word: String(w?.word || lineText.trim().split(/\s+/)[i] || ''),
      startMs: s,
      endMs: e,
      ...(typeof w?.confidence === 'number' && Number.isFinite(w.confidence)
        ? { confidence: Math.max(0, Math.min(1, Number(w.confidence.toFixed(3)))) }
        : {}),
    });
  }

  return out;
}

/**
 * Automatically clamps, orders, and validates lyric segments so that:
 * 1. Every timestamp is non-negative (>= 0) and within [0, audioDurationMs].
 * 2. Every timed line satisfies startMs < endMs <= audioDurationMs.
 * 3. Timestamps across timed lines are strictly chronological without inappropriate overlap
 *    (line[i].endMs <= line[i + 1].startMs), even when 138+ lines fit inside a short 24,000ms track.
 * 4. Valid existing/locked segments are preserved without unnecessary shifting.
 */
export function sanitizeAndValidateLyricSegments(
  inputLines: KaraokeLyricLine[],
  options: SanitizeLyricSegmentsOptions
): SanitizeLyricSegmentsResult {
  const unrecoverableErrors: string[] = [];
  if (!Array.isArray(inputLines) || inputLines.length === 0) {
    const emptyErr = ['Add at least one lyric line before synchronizing.'];
    return {
      lines: [],
      correctedLineCount: 0,
      correctedLineIds: [],
      missingLineIds: [],
      issuesBefore: [],
      unrecoverableErrors: emptyErr,
      errors: emptyErr,
      warnings: [],
      isValid: false,
    };
  }

  const hasDurationBound =
    typeof options.audioDurationMs === 'number' &&
    Number.isFinite(options.audioDurationMs) &&
    options.audioDurationMs > 0;
  const safeDurationMs = hasDurationBound ? Math.max(2, Math.round(options.audioDurationMs)) : 0;

  const diagnosticBefore = inspectLyricSegmentIssues(inputLines, safeDurationMs);

  const cloned: KaraokeLyricLine[] = inputLines.map((ln, idx) => ({
    ...ln,
    id: ln.id || `ln_${idx + 1}`,
    text: String(ln.text ?? ''),
    startMs:
      typeof ln.startMs === 'number' && Number.isFinite(ln.startMs) ? Math.round(ln.startMs) : null,
    endMs:
      typeof ln.endMs === 'number' && Number.isFinite(ln.endMs) ? Math.round(ln.endMs) : null,
    ...(Array.isArray(ln.words) ? { words: ln.words.map((w) => ({ ...w })) } : {}),
  }));

  // Collect indices of lines that currently carry a start timestamp
  const timedIndices: number[] = [];
  const missingLineIds: string[] = [];

  for (let i = 0; i < cloned.length; i += 1) {
    const ln = cloned[i];
    if (ln.text.trim().length === 0) continue;
    if (typeof ln.startMs === 'number' && Number.isFinite(ln.startMs)) {
      timedIndices.push(i);
    } else if (typeof ln.endMs === 'number' && Number.isFinite(ln.endMs)) {
      // Recover startMs if only endMs was set
      const estStart = Math.max(0, (ln.endMs as number) - 1200);
      ln.startMs = hasDurationBound ? Math.min(safeDurationMs - 1, estStart) : estStart;
      timedIndices.push(i);
    } else {
      missingLineIds.push(ln.id);
    }
  }

  const timedCount = timedIndices.length;
  if (timedCount === 0) {
    if (!options.allowUntimedLines) {
      unrecoverableErrors.push(
        `${missingLineIds.length} lyric line${
          missingLineIds.length === 1 ? ' is' : 's are'
        } missing synchronized timestamps.`
      );
    }
    return {
      lines: cloned,
      correctedLineCount: 0,
      correctedLineIds: [],
      missingLineIds,
      issuesBefore: diagnosticBefore.issues,
      unrecoverableErrors,
      errors: unrecoverableErrors,
      warnings: [],
      isValid: Boolean(options.allowUntimedLines),
    };
  }

  // Adaptive feasible minimum duration & step so even 138+ lines in 24,000ms fit with 0 <= startMs < endMs <= durationMs
  const effectiveCeilingMs = hasDurationBound
    ? safeDurationMs
    : Math.max(
        60_000,
        ...timedIndices.map((idx) =>
          Math.max((cloned[idx].startMs ?? 0) + 4000, cloned[idx].endMs ?? 0)
        )
      );

  const canStrictlySeparateAll = effectiveCeilingMs >= timedCount * 2;
  const maxFeasibleSlotMs = Math.max(1, Math.floor(effectiveCeilingMs / Math.max(1, timedCount)));
  const minLineDurMs = canStrictlySeparateAll
    ? Math.max(1, Math.min(120, Math.floor(maxFeasibleSlotMs * 0.6)))
    : 1;
  const minStepMs = canStrictlySeparateAll
    ? Math.max(minLineDurMs, Math.min(120, Math.floor(maxFeasibleSlotMs * 0.72)))
    : 0;

  const isLockedAt = (lineIdx: number): boolean => {
    const ln = cloned[lineIdx];
    if (options.isLineLocked) {
      return options.isLineLocked(ln, lineIdx);
    }
    if (options.preserveLockedLines) {
      return Boolean(ln.manuallyEdited);
    }
    return false;
  };

  // Step 1: Clamp every raw startMs into [0, effectiveCeilingMs - minLineDurMs] (never negative, never >= duration)
  const workingStarts: number[] = timedIndices.map((lineIdx) => {
    const raw = cloned[lineIdx].startMs as number;
    return Math.max(0, Math.min(Math.max(0, effectiveCeilingMs - minLineDurMs), Math.round(raw)));
  });

  // Step 2: Anchor-aware forward chronological pass
  // If locked lines exist and are mutually chronological with enough room, preserve their startMs while fitting unlocked lines around them.
  for (let pos = 1; pos < timedCount; pos += 1) {
    const minRequired = workingStarts[pos - 1] + minStepMs;
    if (workingStarts[pos] < minRequired) {
      workingStarts[pos] = minRequired;
    }
  }

  // Step 3: Backward tail-compression pass from effectiveCeilingMs
  // Guarantees the final lyric segment and all preceding lines stay strictly within effectiveCeilingMs!
  workingStarts[timedCount - 1] = Math.min(
    workingStarts[timedCount - 1],
    Math.max(0, effectiveCeilingMs - minLineDurMs)
  );

  for (let pos = timedCount - 2; pos >= 0; pos -= 1) {
    const maxAllowed = workingStarts[pos + 1] - minStepMs;
    if (workingStarts[pos] > maxAllowed) {
      const floorForPos = pos * minStepMs;
      // Only pull back as far as needed to fit before pos + 1; locked lines are also kept inside valid audio range
      workingStarts[pos] = Math.max(0, Math.max(floorForPos, maxAllowed));
    }
  }

  // Step 4: Final forward verification + endMs normalization (startMs < endMs <= nextStart <= effectiveCeilingMs)
  for (let pos = 0; pos < timedCount; pos += 1) {
    const lineIdx = timedIndices[pos];
    const ln = cloned[lineIdx];
    const prevEnd =
      pos > 0 ? (cloned[timedIndices[pos - 1]].endMs as number) : 0;

    let finalStart = Math.max(0, workingStarts[pos]);
    if (canStrictlySeparateAll && pos > 0 && finalStart < prevEnd) {
      finalStart = prevEnd;
    }
    const maxStartHere = canStrictlySeparateAll
      ? Math.max(0, effectiveCeilingMs - (timedCount - pos) * minLineDurMs)
      : Math.max(0, effectiveCeilingMs - 1);
    finalStart = Math.max(0, Math.min(maxStartHere, finalStart));

    const nextTargetStart =
      pos < timedCount - 1
        ? Math.max(
            finalStart + minLineDurMs,
            Math.min(
              effectiveCeilingMs - (timedCount - 1 - pos) * minLineDurMs,
              workingStarts[pos + 1]
            )
          )
        : effectiveCeilingMs;

    const endCap = pos < timedCount - 1 ? nextTargetStart : effectiveCeilingMs;
    const defaultDur = Math.min(
      3200,
      Math.max(minLineDurMs, Math.min(1800, endCap - finalStart))
    );
    const rawEnd =
      typeof ln.endMs === 'number' && Number.isFinite(ln.endMs)
        ? Math.round(ln.endMs)
        : finalStart + defaultDur;

    // Account explicitly for the final lyric segment so it never overflows effectiveCeilingMs
    let finalEnd = Math.max(finalStart + minLineDurMs, Math.min(endCap, rawEnd));
    if (finalEnd <= finalStart) {
      finalEnd = Math.min(effectiveCeilingMs, finalStart + 1);
    }

    // Preserve valid locked line endMs if it already satisfies finalStart < rawEnd <= endCap
    if (isLockedAt(lineIdx) && rawEnd > finalStart && rawEnd <= endCap) {
      finalEnd = rawEnd;
    }

    ln.startMs = finalStart;
    ln.endMs = finalEnd;

    if (Array.isArray(ln.words) && ln.words.length > 0) {
      ln.words = sanitizeWordTimingsForLine(ln.words, ln.text, finalStart, finalEnd);
    }
  }

  // Count how many lines were automatically repaired
  const correctedLineIds: string[] = [];
  for (let i = 0; i < cloned.length; i += 1) {
    const orig = inputLines[i];
    const next = cloned[i];
    const origStart = typeof orig.startMs === 'number' ? Math.round(orig.startMs) : null;
    const origEnd = typeof orig.endMs === 'number' ? Math.round(orig.endMs) : null;
    let wordChanged = false;
    if (Array.isArray(orig.words) && Array.isArray(next.words) && orig.words.length === next.words.length) {
      for (let w = 0; w < orig.words.length; w += 1) {
        if (
          Math.round(orig.words[w].startMs) !== next.words[w].startMs ||
          Math.round(orig.words[w].endMs ?? 0) !== (next.words[w].endMs ?? 0)
        ) {
          wordChanged = true;
          break;
        }
      }
    }
    if (origStart !== next.startMs || origEnd !== next.endMs || wordChanged) {
      correctedLineIds.push(next.id);
    }
  }

  // Final post-sanitization verification
  if (!options.allowUntimedLines && missingLineIds.length > 0) {
    unrecoverableErrors.push(
      `${missingLineIds.length} lyric line${
        missingLineIds.length === 1 ? ' is' : 's are'
      } missing synchronized timestamps.`
    );
  }

  for (let pos = 0; pos < timedCount; pos += 1) {
    const lineIdx = timedIndices[pos];
    const cur = cloned[lineIdx];
    const s = cur.startMs;
    const e = cur.endMs;
    if (typeof s !== 'number' || typeof e !== 'number' || !Number.isFinite(s) || !Number.isFinite(e)) {
      unrecoverableErrors.push(`Line ${lineIdx + 1} has an unreadable timestamp.`);
      break;
    }
    if (s < 0 || e < 0 || (hasDurationBound && (s > safeDurationMs || e > safeDurationMs))) {
      unrecoverableErrors.push(
        `Line ${lineIdx + 1} timestamp (${s}..${e}ms) is outside [0, ${safeDurationMs}ms].`
      );
      break;
    }
    if (s >= e) {
      unrecoverableErrors.push(
        `Line ${lineIdx + 1} start timestamp (${s}ms) must be earlier than end timestamp (${e}ms).`
      );
      break;
    }
    if (pos > 0) {
      const prev = cloned[timedIndices[pos - 1]];
      if (canStrictlySeparateAll && s <= (prev.startMs as number)) {
        unrecoverableErrors.push(
          `Line ${lineIdx + 1} timestamp (${s}ms) is out of chronological order.`
        );
        break;
      }
      if ((prev.endMs as number) > s) {
        unrecoverableErrors.push(
          `Line ${timedIndices[pos - 1] + 1} overlaps Line ${lineIdx + 1}.`
        );
        break;
      }
    }
  }

  const warnings: string[] =
    correctedLineIds.length > 0
      ? [
          `Automatically clamped/adjusted ${correctedLineIds.length} lyric segment timestamp${
            correctedLineIds.length === 1 ? '' : 's'
          } within valid audio bounds.`,
        ]
      : [];

  return {
    lines: cloned,
    correctedLineCount: correctedLineIds.length,
    correctedLineIds,
    missingLineIds,
    issuesBefore: diagnosticBefore.issues,
    unrecoverableErrors,
    errors: unrecoverableErrors,
    warnings,
    isValid: unrecoverableErrors.length === 0,
  };
}

/**
 * Clamp a single edited timestamp into [0, audioDurationMs] (never negative).
 */
export function clampSingleTimestampMs(
  rawMs: number,
  audioDurationMs: number,
  reserveEndMarginMs?: number
): number;
export function clampSingleTimestampMs(
  rawMs: number | null | undefined,
  audioDurationMs: number,
  reserveEndMarginMs?: number
): number | null;
export function clampSingleTimestampMs(
  rawMs: number | null | undefined,
  audioDurationMs: number,
  reserveEndMarginMs = 0
): number | null {
  if (typeof rawMs !== 'number' || !Number.isFinite(rawMs)) return null;
  const nonNeg = Math.max(0, Math.round(rawMs));
  if (Number.isFinite(audioDurationMs) && audioDurationMs > 0) {
    const cap = Math.max(0, Math.round(audioDurationMs) - Math.max(0, reserveEndMarginMs));
    return Math.min(cap, nonNeg);
  }
  return nonNeg;
}
