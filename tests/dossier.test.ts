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
  }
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
