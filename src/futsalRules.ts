export interface Team {
  id: string;
  name: string;
  streak: number;
}

export interface MatchState {
  court: {
    left: Team | null;
    right: Team | null;
  };
  score: {
    left: number;
    right: number;
  };
  queue: Team[];
}

export type MyTeamStatus =
  | { status: 'playing'; team: Team; queueNumber: 0; label: string }
  | { status: 'waiting_opponent'; team: Team; queueNumber: 0; label: string }
  | { status: 'next'; team: Team; queueNumber: 1; label: string }
  | { status: 'queued'; team: Team; queueNumber: number; label: string };

export function createEmptyState(): MatchState {
  return {
    court: { left: null, right: null },
    score: { left: 0, right: 0 },
    queue: [],
  };
}

export function clearSchedule(): MatchState {
  return createEmptyState();
}

export function normalizeState(raw: unknown): MatchState {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawCourt = s.court && typeof s.court === 'object' ? (s.court as Record<string, unknown>) : {};
  const rawScore = s.score && typeof s.score === 'object' ? (s.score as Record<string, unknown>) : {};
  const rawQueue = Array.isArray(s.queue)
    ? s.queue
    : s.queue && typeof s.queue === 'object'
      ? Object.values(s.queue as Record<string, unknown>)
      : [];

  const toTeam = (v: unknown): Team | null => {
    if (!v || typeof v !== 'object') return null;
    const obj = v as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;
    return {
      id: obj.id,
      name: obj.name,
      streak: Math.max(0, Number(obj.streak) || 0),
    };
  };

  return {
    court: {
      left: toTeam(rawCourt.left),
      right: toTeam(rawCourt.right),
    },
    score: {
      left: Math.max(0, Number(rawScore.left) || 0),
      right: Math.max(0, Number(rawScore.right) || 0),
    },
    queue: rawQueue.map(toTeam).filter((t): t is Team => t !== null),
  };
}

export function addTeam(state: MatchState, name: string, id: string): MatchState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  const next = normalizeState(state);
  next.queue.push({ id, name: trimmed, streak: 0 });
  if (!next.court.left && next.queue.length > 0) {
    next.court.left = next.queue.shift()!;
  }
  if (!next.court.right && next.queue.length > 0) {
    next.court.right = next.queue.shift()!;
  }
  return next;
}

export function adjustScore(state: MatchState, side: 'left' | 'right', delta: number): MatchState {
  const next = normalizeState(state);
  next.score[side] = Math.max(0, next.score[side] + delta);
  return next;
}

export function resolveWin(state: MatchState, winnerSide: 'left' | 'right'): MatchState {
  const next = normalizeState(state);
  if (!next.court.left || !next.court.right) return next;

  const loserSide = winnerSide === 'left' ? 'right' : 'left';
  const winner = next.court[winnerSide]!;
  const loser = next.court[loserSide]!;

  next.queue.push({ id: loser.id, name: loser.name, streak: 0 });
  const challenger = next.queue.shift() || null;

  next.court[winnerSide] = { id: winner.id, name: winner.name, streak: winner.streak + 1 };
  next.court[loserSide] = challenger;
  next.score = { left: 0, right: 0 };
  return next;
}

export function moveQueueTeam(state: MatchState, index: number, direction: -1 | 1): MatchState {
  const next = normalizeState(state);
  const target = index + direction;
  if (index < 0 || index >= next.queue.length || target < 0 || target >= next.queue.length) {
    return next;
  }
  const temp = next.queue[index];
  next.queue[index] = next.queue[target];
  next.queue[target] = temp;
  return next;
}

export function removeQueueTeam(state: MatchState, index: number): MatchState {
  const next = normalizeState(state);
  if (index < 0 || index >= next.queue.length) return next;
  next.queue.splice(index, 1);
  return next;
}

export function disbandTeam(state: MatchState, teamId: string): MatchState {
  const next = normalizeState(state);
  if (next.court.left?.id === teamId) {
    next.court.left = next.queue.shift() || null;
    if (!next.court.left && next.court.right) {
      next.court.left = next.court.right;
      next.court.right = null;
    }
    next.score = { left: 0, right: 0 };
    return next;
  }
  if (next.court.right?.id === teamId) {
    next.court.right = next.queue.shift() || null;
    next.score = { left: 0, right: 0 };
    return next;
  }
  const idx = next.queue.findIndex((t) => t.id === teamId);
  if (idx !== -1) {
    next.queue.splice(idx, 1);
  }
  return next;
}

export function getMyTeamStatus(state: MatchState, myTeamId: string | null): MyTeamStatus | null {
  if (!myTeamId) return null;
  const { court, queue } = state;
  if (court.left?.id === myTeamId || court.right?.id === myTeamId) {
    const team = (court.left?.id === myTeamId ? court.left : court.right)!;
    if (court.left && court.right) {
      return { status: 'playing', team, queueNumber: 0, label: 'กำลังลงแข่งอยู่ในสนาม!' };
    }
    return { status: 'waiting_opponent', team, queueNumber: 0, label: 'อยู่ในสนาม (รอคู่แข่งลงสนาม)' };
  }
  const idx = queue.findIndex((t) => t.id === myTeamId);
  if (idx === 0) {
    return {
      status: 'next',
      team: queue[0],
      queueNumber: 1,
      label: 'อยู่คิวที่ 1 (เตรียมลงสนามคู่ถัดไป!)',
    };
  }
  if (idx > 0) {
    return {
      status: 'queued',
      team: queue[idx],
      queueNumber: idx + 1,
      label: `อยู่คิวที่ ${idx + 1}`,
    };
  }
  return null;
}
