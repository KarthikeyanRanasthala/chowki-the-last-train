import {
  CASES, isContradiction, type CaseId, type DocumentId, type EvidenceId, type GameCase, type Topic, type Verdict,
} from "./cases";

export const SHIFT_SECONDS = 360;
export const QUESTIONS_PER_COURIER = 3;
export const POINTS = { correct: 100, evidence: 50, wrongfulHold: -150, missedFraud: -200, conspiracy: 250, perSecond: 1 };

export type PrismSignal = { topic: Topic; specificity: number; offTopic: boolean };
export type VerdictRecord = {
  caseId: CaseId;
  verdict: Verdict;
  correct: boolean;
  pinned: readonly EvidenceId[];
  validPair: boolean;
  conspiracyLinked: boolean;
  points: number;
  secondsRemaining: number;
  questionsAsked: number;
  nerve: number;
};
export type ShiftSummary = {
  reason: "completed" | "timeout";
  correct: number;
  wrongfulHolds: number;
  missedFrauds: number;
  unresolved: number;
  contradictions: number;
  conspiracyLinked: boolean;
  questionsAsked: number;
  timeBonus: number;
  score: number;
};
export type GameState = {
  status: "ready" | "playing" | "finished";
  secondsRemaining: number;
  caseIndex: number;
  score: number;
  questionsRemaining: number;
  pendingQuestion: string | null;
  nerve: number;
  pinned: readonly EvidenceId[];
  inspected: Partial<Record<DocumentId, true>>;
  decoded: Partial<Record<DocumentId, true>>;
  history: readonly VerdictRecord[];
  summary: ShiftSummary | null;
};

type CaseAction = { caseId: CaseId } & (
  | { type: "INSPECT" | "DECODE"; documentId: DocumentId }
  | { type: "PIN"; fieldId: EvidenceId }
  | { type: "CLEAR_PINS" }
  | { type: "ASK"; requestId: string }
  | { type: "ANSWER"; requestId: string; prism: PrismSignal }
  | { type: "CANCEL_QUESTION"; requestId: string }
  | { type: "VERDICT"; verdict: Verdict }
);

export type GameAction = CaseAction | { type: "START" } | { type: "RESET" } | { type: "TICK"; seconds?: number }
  | { type: "JUMP"; caseId: CaseId };

function freshDesk() {
  return {
    inspected: {}, decoded: {}, pinned: [], questionsRemaining: QUESTIONS_PER_COURIER, pendingQuestion: null, nerve: 0,
  };
}

export function createInitialState(): GameState {
  return {
    ...freshDesk(), status: "ready", secondsRemaining: SHIFT_SECONDS, caseIndex: 0, score: 0, history: [], summary: null,
  };
}

export function shiftClock(secondsRemaining: number) {
  const seconds = (86400 - Math.max(0, Math.min(SHIFT_SECONDS, Math.ceil(secondsRemaining)))) % 86400;
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(unit => String(unit).padStart(2, "0")).join(":");
}

export function nerveDelta(courier: GameCase, signal: PrismSignal) {
  const point = courier.pressurePoints.find(({ topic }) => topic === signal.topic);
  if (!point || signal.offTopic || !Number.isFinite(signal.specificity)) return 0;
  const specificity = Math.max(0, Math.min(4, Math.round(signal.specificity)));
  return Math.round(point.strength * (specificity + 1) / 5);
}

function finish(state: GameState, reason: ShiftSummary["reason"]): GameState {
  const { history } = state;
  const timeBonus = history.length === CASES.length ? state.secondsRemaining * POINTS.perSecond : 0;
  const score = state.score + timeBonus;
  const unfinishedQuestions = reason === "timeout" ? QUESTIONS_PER_COURIER - state.questionsRemaining : 0;
  const summary: ShiftSummary = {
    reason, score, timeBonus,
    correct: history.filter(row => row.correct).length,
    wrongfulHolds: history.filter(row => !row.correct && row.verdict === "HOLD").length,
    missedFrauds: history.filter(row => !row.correct && row.verdict === "CLEAR").length,
    unresolved: CASES.length - history.length,
    contradictions: history.filter(row => row.correct && row.validPair).length,
    conspiracyLinked: history.some(row => row.conspiracyLinked),
    questionsAsked: history.reduce((count, row) => count + row.questionsAsked, unfinishedQuestions),
  };
  return { ...state, status: "finished", score, summary, pendingQuestion: null };
}

function stamp(state: GameState, courier: GameCase, verdict: Verdict): GameState {
  const correct = verdict === courier.verdict;
  const validPair = isContradiction(courier, state.pinned);
  const conspiracyLinked = courier.id === 5 && correct && validPair;
  const points = correct
    ? POINTS.correct + (validPair ? POINTS.evidence : 0) + (conspiracyLinked ? POINTS.conspiracy : 0)
    : verdict === "HOLD" ? POINTS.wrongfulHold : POINTS.missedFraud;
  const record: VerdictRecord = {
    caseId: courier.id, verdict, correct, pinned: state.pinned, validPair, conspiracyLinked, points,
    questionsAsked: QUESTIONS_PER_COURIER - state.questionsRemaining, nerve: state.nerve, secondsRemaining: state.secondsRemaining,
  };
  const next = { ...state, history: [...state.history, record], score: state.score + points };
  return state.caseIndex === CASES.length - 1
    ? finish(next, "completed")
    : { ...next, ...freshDesk(), caseIndex: state.caseIndex + 1 };
}

// The UI supplies elapsed whole seconds. No wall clock, model text, or random values enter the reducer.
export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === "RESET") return createInitialState();
  if (action.type === "START") return state.status === "ready" ? { ...state, status: "playing" } : state;
  if (state.status !== "playing") return state;
  if (action.type === "JUMP") {
    // Preview mode leaves skipped couriers unresolved. Rewind discards later rulings.
    const history = state.history.filter(row => row.caseId < action.caseId);
    return {
      ...state, ...freshDesk(), caseIndex: action.caseId - 1, history,
      score: history.reduce((sum, row) => sum + row.points, 0),
    };
  }
  if (action.type === "TICK") {
    const elapsed = action.seconds ?? 1;
    if (!Number.isSafeInteger(elapsed) || elapsed < 1) return state;
    const next = { ...state, secondsRemaining: Math.max(0, state.secondsRemaining - elapsed) };
    return next.secondsRemaining === 0 ? finish(next, "timeout") : next;
  }

  const courier = CASES[state.caseIndex];
  if (action.caseId !== courier.id) return state;

  switch (action.type) {
    case "INSPECT":
    case "DECODE": {
      const id = action.documentId;
      if (!courier.documents.some(doc => doc.id === id)) return state;
      return {
        ...state, inspected: { ...state.inspected, [id]: true },
        decoded: action.type === "DECODE" ? { ...state.decoded, [id]: true } : state.decoded,
      };
    }
    case "PIN": {
      const id = action.fieldId;
      if (!courier.documents.some(doc => doc.fields.some(field => field.id === id))) return state;
      const pinned = state.pinned.includes(id) ? state.pinned.filter(pin => pin !== id) : [...state.pinned.slice(-1), id];
      return { ...state, pinned };
    }
    case "CLEAR_PINS":
      return { ...state, pinned: [] };
    case "ASK":
      if (!action.requestId || state.pendingQuestion || !state.questionsRemaining) return state;
      return { ...state, pendingQuestion: action.requestId, questionsRemaining: state.questionsRemaining - 1 };
    case "ANSWER":
      if (action.requestId !== state.pendingQuestion) return state;
      return { ...state, pendingQuestion: null, nerve: Math.min(100, state.nerve + nerveDelta(courier, action.prism)) };
    case "CANCEL_QUESTION":
      if (action.requestId !== state.pendingQuestion) return state;
      return { ...state, pendingQuestion: null, questionsRemaining: state.questionsRemaining + 1 };
    case "VERDICT":
      return stamp(state, courier, action.verdict);
  }
}
