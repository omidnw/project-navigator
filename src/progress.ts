// In-memory progress tracking for sessions that finished after running and remain unread.

import { sessionKeyOf } from "./format";
import { isBusy, isError, isNeeds } from "./sessions";

export interface SessionProgress {
  wasRunning: boolean;
  finishedUnread: boolean;
  finishedWithError: boolean;
}

export type SessionProgressMap = Record<string, SessionProgress>;

const EMPTY: SessionProgress = { wasRunning: false, finishedUnread: false, finishedWithError: false };

/** Advances the per-session progress map from the current top-level session list and routed session. */
export function updateSessionProgress(
  previous: SessionProgressMap,
  sessions: Session[],
  routed: Session | null,
): SessionProgressMap {
  const routedKey = routed ? sessionKeyOf(routed) : null;
  const next: SessionProgressMap = {};
  for (const session of sessions) {
    if (!session || session.parentId) continue;
    const key = sessionKeyOf(session);
    const prev = previous[key] || EMPTY;
    const needs = isNeeds(session);
    const running = !needs && isBusy(session);
    const error = isError(session);
    let finishedUnread = prev.finishedUnread;
    let finishedWithError = prev.finishedWithError;

    if (running) {
      finishedUnread = false;
      finishedWithError = false;
    } else if (!needs) {
      if (prev.wasRunning && !prev.finishedUnread && routedKey !== key) {
        finishedUnread = true;
        finishedWithError = error;
      } else if (finishedUnread) {
        if (routedKey === key) {
          finishedUnread = false;
          finishedWithError = false;
        } else if (error) {
          finishedWithError = true;
        }
      }
    } else if (!prev.finishedUnread) {
      finishedWithError = false;
    }

    next[key] = { wasRunning: running, finishedUnread, finishedWithError };
  }
  return next;
}

/** Clears the finished-unread marker for one session (used when the user opens it). */
export function clearSessionProgress(map: SessionProgressMap, key: string): SessionProgressMap {
  const entry = map[key];
  if (!entry || (!entry.finishedUnread && !entry.finishedWithError)) return map;
  return {
    ...map,
    [key]: { ...entry, finishedUnread: false, finishedWithError: false },
  };
}
