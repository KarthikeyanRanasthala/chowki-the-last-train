import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CASES } from "../src/lib/cases";
import { usageRows } from "../src/lib/desk";
import { createDossier } from "../src/lib/dossier";
import { createInitialState, gameReducer } from "../src/lib/gameReducer";

test("the screen and exported dossier use earned proof and distinguish skipped cases", () => {
  let state = gameReducer(createInitialState(), { type: "START" });
  state = gameReducer(state, { type: "JUMP", caseId: 5 });
  for (const fieldId of CASES[4].contradictions[0]) {
    state = gameReducer(state, { type: "PIN", caseId: 5, fieldId });
  }
  for (const verdict of ["CLEAR", "HOLD"] as const) {
    const final = gameReducer(state, { type: "VERDICT", caseId: 5, verdict });
    const dossier = createDossier(final.summary!, final.history, []);
    assert.equal(dossier.cases.filter(row => row.verdict === "Unresolved").length, 4);
    assert.equal(dossier.cases[4].proof, verdict === "HOLD");
    assert.equal(dossier.cases[4].points, verdict === "HOLD" ? "+400" : "-200");
    assert.equal(dossier.dispatch, null);
    if (verdict === "HOLD") {
      assert.equal(dossier.headline, "TEMPLE BELL MASTERMIND CAUGHT AT MIDNIGHT");
      assert.equal(dossier.deck, "Vigilance Desk Links #NP-417 & 64 kg Manifest Before Last Express Departs");
    } else {
      assert.equal(dossier.headline, "STOLEN TEMPLE BELL SLIPS OUT ON MIDNIGHT EXPRESS");
      assert.equal(dossier.deck, "Fake Relay Permit Clears Nandipur Junction in Driving Monsoon Rain");
    }
  }
});

test("a hold without proof makes the partial exposure edition and reports Kavya’s actual ruling", () => {
  const start = gameReducer(createInitialState(), { type: "START" });
  const fourth = gameReducer(start, { type: "JUMP", caseId: 4 });
  for (const verdict of ["CLEAR", "HOLD"] as const) {
    const fifth = gameReducer(fourth, { type: "VERDICT", caseId: 4, verdict });
    const final = gameReducer(fifth, { type: "VERDICT", caseId: 5, verdict: "HOLD" });
    const dossier = createDossier(final.summary!, final.history, []);
    assert.equal(dossier.headline, "LAST EXPRESS HELD — FREIGHT RING PARTIALLY EXPOSED");
    assert.equal(dossier.deck, "Supervisor Detained at Platform 4 Pending Morning Weighbridge Audit");
    assert.equal(dossier.dispatch, verdict === "CLEAR"
      ? "Platform 4 Note: Authorized coffee courier cleared on time — eloping pair boards the 00:00 Express."
      : "Platform 4 Note: Authorized Mysuru courier wrongly detained despite Station Master Seal #SR-88.");
  }
});

test("midnight with no final stamp reports the escape and leaves unresolved couriers out of the dispatch", () => {
  const start = gameReducer(createInitialState(), { type: "START" });
  const final = gameReducer(start, { type: "TICK", seconds: start.secondsRemaining });
  const dossier = createDossier(final.summary!, final.history, []);
  assert.equal(dossier.headline, "STOLEN TEMPLE BELL SLIPS OUT ON MIDNIGHT EXPRESS");
  assert.equal(dossier.deck, "Fake Relay Permit Clears Nandipur Junction in Driving Monsoon Rain");
  assert.equal(dossier.dispatch, null);
});

test("mean latency excludes local responses, cache hits and unavailable stages", () => {
  const rows = usageRows([
    { product: "document", mode: "live", ms: 301 },
    { product: "document", mode: "live", ms: 600 },
    { product: "document", mode: "cached", ms: 2 },
    { product: "document", mode: "fallback", ms: 12000 },
    { product: "tts", mode: "unavailable", ms: 900 },
  ]);
  assert.equal(rows.length, 6);
  assert.equal(rows.find(row => row.name === "Vision")?.ms, 451);
  assert.equal(rows.find(row => row.name === "Bulbul v4 Flash")?.ms, null);
});
