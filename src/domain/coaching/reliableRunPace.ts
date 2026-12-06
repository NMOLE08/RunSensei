import type { ActivityLog, Id, SessionResolution } from '@/domain/training/entities';
import { isDateOnly, type DateOnly } from '@/domain/calendar/dateOnly';

/**
 * Draft reliable-run pace evidence selector.
 *
 * Distance plans may update pace only from reliable completed runs. This module
 * drafts that evidence: it screens owned activity logs against a conservative,
 * documented set of trust criteria and derives a seconds-per-km pace plus the
 * source log ids that produced it. It is a draft evidence selector, not a medical
 * or release decision; the caller decides whether to use it later.
 */

/** Lower plausibility bound for an easy-run pace, in seconds per kilometre (3:00 min/km). */
export const RELIABLE_PACE_MIN_SECONDS_PER_KM = 180;
/** Upper plausibility bound for an easy-run pace, in seconds per kilometre (20:00 min/km). */
export const RELIABLE_PACE_MAX_SECONDS_PER_KM = 1200;
/** Maximum relative disagreement tolerated between two independent easy runs. */
export const RELIABLE_PACE_TOLERANCE_RATIO = 0.15;
/** Easy runs must be no older than this many days at evaluation time. */
export const RELIABLE_EASY_RUN_MAX_AGE_DAYS = 30;
const EASY_EFFORT = 'easy';

export interface ReliableRunPace {
  /** Draft seconds-per-kilometre pace derived from the reliable pair of runs. */
  secondsPerKm: number;
  /** Log ids that contributed to the selected pace, ordered by id. */
  sourceLogIds: Id[];
  /** Independent logical sessions behind the selected source logs. */
  sessionIds: Id[];
}

export type ReliableRunPaceResult = ReliableRunPace | null;

interface ReliablePaceCandidate {
  logId: Id;
  sessionId: Id;
  secondsPerKm: number;
  actualDate: DateOnly;
  recordedAt: string;
}

/**
 * Screens owned logs for conservative easy-effort pace evidence and returns the
 * derived draft pace, or null when the evidence is not sufficient.
 */
export function selectReliableRunPace(logs: readonly ActivityLog[], resolutions: readonly SessionResolution[], evaluationDate: DateOnly): ReliableRunPaceResult {
  const candidates = reliablePaceCandidates(logs, resolutions, evaluationDate);
  const pair = selectReliablePacePair(candidates);
  if (!pair) return null;
  // The median of two independent sessions is their mean.
  const secondsPerKm = (pair[0].secondsPerKm + pair[1].secondsPerKm) / 2;
  return {
    secondsPerKm,
    sourceLogIds: [pair[0].logId, pair[1].logId].sort(compareIds),
    sessionIds: [pair[0].sessionId, pair[1].sessionId].sort(compareIds),
  };
}

function reliablePaceCandidates(logs: readonly ActivityLog[], resolutions: readonly SessionResolution[], evaluationDate: DateOnly): ReliablePaceCandidate[] {
  const supersededIds = new Set<string>();
  for (const log of logs) if (log.previousVersionId) supersededIds.add(log.previousVersionId);
  const latestResolutions = new Map<Id, SessionResolution>();
  for (const resolution of resolutions) {
    const previous = latestResolutions.get(resolution.sessionId);
    if (!previous || compareCreated(resolution, previous) > 0) latestResolutions.set(resolution.sessionId, resolution);
  }
  const latestLogs = new Map<Id, ActivityLog>();
  for (const log of logs) {
    if (!log.sessionId || supersededIds.has(log.id)) continue;
    const previous = latestLogs.get(log.sessionId);
    if (!previous || compareCreated(log, previous) > 0) latestLogs.set(log.sessionId, log);
  }
  const candidates: ReliablePaceCandidate[] = [];
  for (const log of latestLogs.values()) {
    if (latestResolutions.get(log.sessionId!)?.kind !== 'completed') continue;
    if (!isDateOnly(log.actualDate)) continue;
    const ageDays = calendarDaysBetween(log.actualDate, evaluationDate);
    // Only runs inside the prior 30 days, and not dated in the future, are fresh.
    if (ageDays < 0 || ageDays > RELIABLE_EASY_RUN_MAX_AGE_DAYS) continue;
    // Only GPS logs carry measured duration and distance; manual, timer-only and
    // skipped logs are never assumed reliable here.
    if (log.source !== 'gps') continue;
    if (!isPositive(log.durationSeconds) || !isPositive(log.distanceMeters)) continue;
    // Unparseable or active concern flags must block the run, never read as clear.
    if (!hasClearConcerns(log) || !isEasyEffort(log.intendedEffort)) continue;
    const secondsPerKm = (log.durationSeconds * 1000) / log.distanceMeters;
    // Plausible easy-run pace only: 3:00 to 20:00 min/km.
    if (!Number.isFinite(secondsPerKm) || secondsPerKm < RELIABLE_PACE_MIN_SECONDS_PER_KM || secondsPerKm > RELIABLE_PACE_MAX_SECONDS_PER_KM) continue;
    candidates.push({ logId: log.id, sessionId: log.sessionId!, secondsPerKm, actualDate: log.actualDate, recordedAt: log.createdAt });
  }
  return candidates;
}

function compareCreated(left: { createdAt: string; id: Id }, right: { createdAt: string; id: Id }): number {
  return compareIds(left.createdAt, right.createdAt) || compareIds(left.id, right.id);
}

function selectReliablePacePair(candidates: readonly ReliablePaceCandidate[]): [ReliablePaceCandidate, ReliablePaceCandidate] | null {
  // Prefer the newest consistent pair so older runs do not hold pace guidance
  // at a stale value after the runner has completed newer easy sessions.
  const ordered = [...candidates].sort((a, b) => compareIds(b.actualDate, a.actualDate) || compareIds(b.recordedAt, a.recordedAt) || compareIds(b.logId, a.logId));
  for (let i = 0; i < ordered.length; i += 1) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const first = ordered[i];
      const second = ordered[j];
      if (first.sessionId === second.sessionId) continue;
      if (pacesWithinTolerance(first.secondsPerKm, second.secondsPerKm)) return [first, second];
    }
  }
  return null;
}

function pacesWithinTolerance(first: number, second: number): boolean {
  const slower = Math.max(first, second);
  const faster = Math.min(first, second);
  return slower - faster <= RELIABLE_PACE_TOLERANCE_RATIO * slower;
}

function hasClearConcerns(log: ActivityLog): boolean {
  const flags = safeStringArray(log.concernFlagsJson);
  // Unparseable flags are unresolved, so the run cannot be treated as clear.
  return flags !== null && flags.length === 0;
}

function safeStringArray(value: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === 'string')) return null;
    return parsed as string[];
  } catch {
    return null;
  }
}

function isEasyEffort(intendedEffort: string | null): boolean {
  return typeof intendedEffort === 'string' && intendedEffort.trim().toLowerCase() === EASY_EFFORT;
}

function isPositive(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function calendarDaysBetween(start: DateOnly, end: DateOnly): number {
  const [yearStart, monthStart, dayStart] = start.split('-').map(Number);
  const [yearEnd, monthEnd, dayEnd] = end.split('-').map(Number);
  const startMs = Date.UTC(yearStart, monthStart - 1, dayStart);
  const endMs = Date.UTC(yearEnd, monthEnd - 1, dayEnd);
  return Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
