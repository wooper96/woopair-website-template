const assert = require("node:assert/strict");
const test = require("node:test");

const view = import("../src/tournament-view.ts");
const cup = { gameType: "TCG", eventType: "LEAGUE_CUP", structure: "SWISS_PLUS_FINALS" };
const topCut = { players: 4, rounds: 2 };

test("Cup headers show the selected division's known total", async () => {
  const { tournamentFormat } = await view;
  assert.equal(tournamentFormat(cup, { swissRounds: 3, topCut: null }), "TCG Cup · 3 total rounds");
  assert.equal(tournamentFormat(cup, { swissRounds: 4, topCut }), "TCG Cup · 6 total rounds (4 Swiss + 2 Top Cut) · Top 4");
});

test("Cup headers show only the verified part of an incomplete plan", async () => {
  const { tournamentFormat } = await view;
  assert.equal(tournamentFormat(cup, undefined), "TCG Cup");
  assert.equal(tournamentFormat(cup, { topCut: null }), "TCG Cup");
  assert.equal(tournamentFormat(cup, { topCut }), "TCG Cup · Top 4 (2 rounds)");
  assert.equal(tournamentFormat(cup, { swissRounds: 4 }), "TCG Cup · 4 Swiss rounds");
});

test("Challenge headers still show the planned Swiss rounds", async () => {
  const { tournamentFormat } = await view;
  const challenge = { ...cup, eventType: "LEAGUE_CHALLENGE", structure: "SWISS" };
  assert.equal(tournamentFormat(challenge, { swissRounds: 4 }), "TCG Challenge · 4 Swiss rounds");
  assert.equal(tournamentFormat(challenge, undefined), "TCG Challenge");
});

test("shared Cup headers show the cut only for the eligible age group", async () => {
  const { tournamentFormat } = await view;
  assert.equal(tournamentFormat(cup, { swissRounds: 4 }, { JR: null, SR: null, MA: topCut }),
    "TCG Cup · 4 shared Swiss rounds · Juniors / Seniors 4 total rounds · Masters 6 total rounds, Top 4 (2 rounds)");
  assert.equal(tournamentFormat(cup, undefined, { SR: null, MA: topCut }), "TCG Cup · Seniors no cut · Masters Top 4 (2 rounds)");
  assert.equal(tournamentFormat(cup, { swissRounds: 4 }, { MA: topCut }),
    "TCG Cup · 4 shared Swiss rounds · Masters 6 total rounds, Top 4 (2 rounds)");
});

test("VGC Premier headers show planned totals for Cups and Challenges", async () => {
  const { tournamentFormat } = await view;
  const premier = { gameType: "VGC", eventType: "PREMIER", structure: "SWISS_PLUS_FINALS" };
  assert.equal(tournamentFormat(premier, { swissRounds: 3, topCut: null }), "Pokémon VGC · 3 total rounds");
  assert.equal(tournamentFormat(premier, { swissRounds: 4, topCut }),
    "Pokémon VGC · 6 total rounds (4 Swiss + 2 Top Cut) · Top 4");
  assert.equal(tournamentFormat(premier, { swissRounds: 4 }), "Pokémon VGC · 4 Swiss rounds");
});
