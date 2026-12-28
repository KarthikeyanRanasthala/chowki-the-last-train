import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CASES, isContradiction, TOPICS, type CaseId } from "../src/lib/cases";
import { createInitialState, gameReducer, shiftClock, type GameState } from "../src/lib/gameReducer";

function playing(id: CaseId = 1) {
  let state = gameReducer(createInitialState(), { type: "START" });
  for (const courier of CASES.slice(0, id - 1)) {
    state = gameReducer(state, { type: "VERDICT", caseId: courier.id, verdict: courier.verdict });
  }
  return state;
}

function press(state: GameState, requestId: string) {
  const caseId = CASES[state.caseIndex].id;
  const asked = gameReducer(state, { type: "ASK", caseId, requestId });
  return gameReducer(asked, { type: "ANSWER", caseId, requestId, prism: { topic: "PERSONAL", specificity: 4, offTopic: false } });
}

test("all dossiers contain the required choices, translations, and only the authorized contradictions", () => {
  assert.deepEqual(CASES.map(c => c.verdict), ["CLEAR", "HOLD", "HOLD", "CLEAR", "HOLD"]);
  assert.deepEqual(CASES.map(c => c.contradictions), [
    [], [["permit.origin", "slip.origin"], ["permit.date", "slip.date"]],
    [["permit.cargo", "telegram.cargo"], ["permit.weight", "telegram.weight"]], [],
    [["permit.number", "case2.number"], ["permit.weight", "memo.cargo"]],
  ]);
  for (const courier of CASES) {
    assert.equal(courier.chips.filter(c => c.kind === "sharp").length, 2);
    assert.equal(new Set(courier.pressurePoints.map(p => p.topic)).size, 3);
    const fields = courier.documents.flatMap(doc => doc.fields);
    const ids = new Set(fields.map(f => f.id));
    assert.equal(ids.size, fields.length);
    assert.ok(fields.every(f => f.label.native && f.label.english && f.value.native && f.value.english));
    for (const [a, b] of courier.contradictions) {
      assert.ok(ids.has(a) && ids.has(b));
      assert.ok(isContradiction(courier, [b, a]));
      assert.ok(!isContradiction(courier, [a, a]));
    }
    for (const topic of TOPICS) assert.ok(courier.replies[topic].nativeReply.split(/\s+/).length <= 22);
  }
});

test("a fully linked shift awards the time bonus once, regardless of which valid pair was used", () => {
  for (const index of [0, 1]) {
    let state = gameReducer(playing(), { type: "TICK", seconds: 302 });
    for (const courier of CASES) {
      const caseId = courier.id;
      for (const fieldId of courier.contradictions[index] ?? []) {
        state = gameReducer(state, { type: "PIN", caseId, fieldId });
      }
      const stamp = { type: "VERDICT" as const, caseId, verdict: courier.verdict };
      state = gameReducer(state, stamp);
      assert.equal(gameReducer(state, stamp), state);
    }
    assert.equal(state.status, "finished");
    assert.equal(state.caseIndex, 4);
    assert.equal(state.score, 500 + 150 + 250 + 58);
    assert.equal(state.summary?.correct, 5);
    assert.equal(state.summary?.contradictions, 3);
    assert.equal(state.summary?.conspiracyLinked, true);
    assert.equal(gameReducer(state, { type: "TICK" }), state);
    assert.deepEqual(gameReducer(state, { type: "RESET" }), createInitialState());
  }
});

test("incorrect stamps incur their respective penalties and cannot earn evidence or conspiracy credit", () => {
  let state = gameReducer(playing(), { type: "VERDICT", caseId: 1, verdict: "HOLD" });
  state = gameReducer(state, { type: "VERDICT", caseId: 2, verdict: "CLEAR" });
  assert.equal(state.score, -350);
  state = gameReducer(state, { type: "TICK", seconds: 999 });
  assert.equal(state.summary?.missedFrauds, 1);
  assert.equal(state.summary?.wrongfulHolds, 1);
  assert.equal(state.summary?.unresolved, 3);
  assert.equal(state.summary?.timeBonus, 0);
  const unlinked = gameReducer(playing(5), { type: "VERDICT", caseId: 5, verdict: "HOLD" });
  assert.equal(unlinked.history[4].points, 100);
  assert.equal(unlinked.summary?.conspiracyLinked, false);
  let linked = playing(5);
  for (const fieldId of CASES[4].contradictions[0]) linked = gameReducer(linked, { type: "PIN", caseId: 5, fieldId });
  assert.equal(gameReducer(linked, { type: "VERDICT", caseId: 5, verdict: "CLEAR" }).history[4].points, -200);
});

test("midnight expires the active case without inventing verdicts", () => {
  assert.equal(shiftClock(360), "23:54:00");
  assert.equal(shiftClock(1), "23:59:59");
  assert.equal(shiftClock(0), "00:00:00");
  const state = gameReducer(playing(), { type: "TICK", seconds: 360 });
  assert.equal(state.summary?.reason, "timeout");
  assert.equal(state.history.length, 0);
  assert.equal(gameReducer(state, { type: "VERDICT", caseId: 1, verdict: "CLEAR" }), state);
});

test("Kavya's nerves can hit 100 without changing her authorized seal or verdict", () => {
  let state = playing(4);
  state = gameReducer(state, { type: "DECODE", caseId: 4, documentId: "telegram" });
  assert.ok(state.inspected.telegram && state.decoded.telegram);
  state = press(press(press(state, "1"), "2"), "3");
  assert.equal(state.nerve, 100);
  assert.equal(state.questionsRemaining, 0);
  assert.equal(press(state, "4"), state);
  state = gameReducer(state, { type: "VERDICT", caseId: 4, verdict: "CLEAR" });
  assert.equal(state.history[3].correct, true);
  assert.equal(state.nerve, 0);
  assert.equal(state.questionsRemaining, 3);
  assert.deepEqual(state.decoded, {});
});

test("invalid pins, stale responses and duplicate in-flight questions do not change the desk", () => {
  const state = playing(2);
  assert.equal(gameReducer(state, { type: "PIN", caseId: 2, fieldId: "memo.cargo" }), state);
  const asked = gameReducer(state, { type: "ASK", caseId: 2, requestId: "one" });
  assert.equal(gameReducer(asked, { type: "ASK", caseId: 2, requestId: "two" }), asked);
  assert.deepEqual(gameReducer(asked, { type: "CANCEL_QUESTION", caseId: 2, requestId: "one" }), state);
  const next = gameReducer(asked, { type: "VERDICT", caseId: 2, verdict: "HOLD" });
  const prism = { topic: "ORIGIN" as const, specificity: 4, offTopic: false };
  assert.equal(gameReducer(next, { type: "ANSWER", caseId: 2, requestId: "one", prism }), next);
  assert.equal(gameReducer(asked, { type: "ANSWER", caseId: 2, requestId: "one", prism: { ...prism, offTopic: true } }).nerve, 0);
});

test("judge jumps never fabricate scores, proof, verdicts or completion bonuses", () => {
  const jump = gameReducer(playing(2), { type: "JUMP", caseId: 5 });
  assert.equal(jump.score, 100);
  const end = gameReducer(jump, { type: "VERDICT", caseId: 5, verdict: "HOLD" });
  assert.equal(end.summary?.unresolved, 3);
  assert.equal(end.score, 200);
  assert.equal(end.summary?.timeBonus, 0);
  assert.equal(end.summary?.contradictions, 0);
  const rewind = gameReducer(jump, { type: "JUMP", caseId: 1 });
  assert.equal(rewind.score, 0);
  assert.deepEqual(rewind.history, []);
});
