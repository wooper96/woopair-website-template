// Keep this module identical in WooPair and its standalone website template.
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const phases = new Set(["SETUP", "LIVE", "COMPLETED"]);
const ages = new Set(["JR", "SR", "MA"]);
const statuses = new Set(["ACTIVE", "DROPPED", "DISQUALIFIED", "UNKNOWN"]);
const outcomes = new Set([
  "PENDING", "PLAYER1_WIN", "PLAYER2_WIN", "TIE", "BYE", "UNPAIRED_LOSS", "UNKNOWN",
]);
const eliminationStages = new Set(["ROUND", "QUARTERFINALS", "SEMIFINALS", "FINAL"]);

export function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function text(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function date(value) {
  return text(value) && Number.isFinite(Date.parse(value));
}

function positiveInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isSummary(value) {
  return object(value) && text(value.id) && uuid.test(value.id) && text(value.revision) && uuid.test(value.revision) &&
    text(value.displayName) && phases.has(value.phase) && date(value.updatedAt) &&
    (value.revisionNumber === undefined || positiveInteger(value.revisionNumber)) &&
    (value.eventDate === undefined || date(value.eventDate));
}

function isPlayer(value) {
  return object(value) && text(value.id) && text(value.displayName) && statuses.has(value.status) &&
    (value.ageGroup === undefined || ages.has(value.ageGroup)) &&
    (value.eventCode === undefined || (typeof value.eventCode === "string" && /^\d{4}$/.test(value.eventCode)));
}

function isPairing(value) {
  return object(value) && text(value.id) && text(value.player1Id) &&
    (value.player2Id === undefined || text(value.player2Id)) &&
    (value.tableNumber === undefined || (typeof value.tableNumber === "number" && Number.isSafeInteger(value.tableNumber) &&
      value.tableNumber >= 0)) && object(value.result) && outcomes.has(value.result.outcome);
}

function isCut(value) {
  return value === null || (object(value) && positiveInteger(value.players) &&
    value.players >= 2 && positiveInteger(value.rounds));
}

function isSchedule(value) {
  return object(value) && (value.swissRounds !== undefined || value.topCut !== undefined) &&
    (value.swissRounds === undefined || positiveInteger(value.swissRounds)) &&
    (value.topCut === undefined || isCut(value.topCut));
}

function isAgeGroupCut(value) {
  return object(value) && Object.keys(value).length > 0 &&
    Object.entries(value).every(([age, cut]) => ages.has(age) && isCut(cut));
}

function isPlacement(value) {
  return object(value) && text(value.playerId) && positiveInteger(value.place);
}

function isProvisionalSwiss(value, division) {
  if (!object(value) || !positiveInteger(value.roundNumber) || value.roundNumber !== division.schedule?.swissRounds ||
      !Array.isArray(value.groups)) return false;
  const members = new Set(division.playerIds);
  const players = new Set();
  const groups = new Set();
  return value.groups.every((group) => {
    if (!object(group) || !ages.has(group.ageGroup) || groups.has(group.ageGroup) ||
        !Array.isArray(group.placements) || !group.placements.length) return false;
    groups.add(group.ageGroup);
    return group.placements.every((placement, index) => {
      if (!object(placement) || !text(placement.playerId) || (placement.place !== null && placement.place !== index + 1) ||
          !members.has(placement.playerId) || players.has(placement.playerId)) return false;
      players.add(placement.playerId);
      return true;
    });
  });
}

function isPercentage(value) {
  return typeof value === "number" && value >= 0 && value <= 100;
}

function isFinalTiebreaks(rows, groups) {
  if (!Array.isArray(rows) || !rows.length || !groups) return false;
  const ranked = new Set(groups.flatMap(({ placements }) => placements.map(({ playerId }) => playerId)));
  const players = new Set();
  return rows.every((row) => {
    if (!object(row) || !ranked.has(row.playerId) || players.has(row.playerId)) return false;
    const { opponentsWinPercentage, opponentsOpponentsWinPercentage } = row;
    players.add(row.playerId);
    return (opponentsWinPercentage !== undefined || opponentsOpponentsWinPercentage !== undefined) &&
      (opponentsWinPercentage === undefined || isPercentage(opponentsWinPercentage)) &&
      (opponentsOpponentsWinPercentage === undefined || isPercentage(opponentsOpponentsWinPercentage));
  });
}

export function combinedSwissPlacements(division, players) {
  const { combinedSwissStandings, finalStandings, playerIds } = division;
  if (!Array.isArray(combinedSwissStandings) || !combinedSwissStandings.length || !playerIds || !finalStandings) return;
  const members = new Set(playerIds);
  const placed = new Set();
  const groupAges = new Set(division.ageGroups);
  for (const placement of combinedSwissStandings) {
    if (!isPlacement(placement)) return;
    const { playerId } = placement;
    const player = players.get(playerId);
    if (!members.has(playerId) || !player || placed.has(playerId)) return;
    placed.add(playerId);
    if (player.ageGroup) groupAges.add(player.ageGroup);
  }
  if (groupAges.size < 2 || finalStandings.some(({ placements }) => placements.some(({ playerId }) => !placed.has(playerId)))) return;
  return combinedSwissStandings;
}

function isDivision(value) {
  return object(value) && text(value.id) && text(value.label) &&
    Array.isArray(value.ageGroups) && value.ageGroups.every((age) => ages.has(age)) &&
    (value.playerIds === undefined || (Array.isArray(value.playerIds) && value.playerIds.every(text))) &&
    (value.schedule === undefined || isSchedule(value.schedule)) &&
    (value.topCutByAgeGroup === undefined || (value.schedule?.topCut === undefined && isAgeGroupCut(value.topCutByAgeGroup))) &&
    Array.isArray(value.rounds) && value.rounds.every((round) => object(round) && text(round.id) &&
      (round.kind === "ROUND" || round.kind === "RESULTS") &&
      (round.roundNumber === undefined || positiveInteger(round.roundNumber)) &&
      (round.elimination === undefined || (round.kind === "ROUND" && eliminationStages.has(round.elimination) && text(round.label))) &&
      Array.isArray(round.pairings) && round.pairings.every(isPairing)) &&
    (value.combinedSwissStandings === undefined || (Array.isArray(value.combinedSwissStandings) &&
      value.combinedSwissStandings.every(isPlacement))) &&
    (value.finalStandings === undefined || (Array.isArray(value.finalStandings) &&
      value.finalStandings.every((group) => object(group) && Array.isArray(group.placements) &&
        group.placements.every(isPlacement) &&
        (group.didNotFinish === undefined || (Array.isArray(group.didNotFinish) && group.didNotFinish.every(text))))));
}

export function isEvent(value) {
  return object(value) && value.schemaVersion === 1 &&
    Array.isArray(value.roster) && value.roster.every(isPlayer) &&
    Array.isArray(value.divisions) && value.divisions.every((division) => isDivision(division) &&
      (division.provisionalSwissStandings === undefined ||
        (value.phase === "LIVE" && isProvisionalSwiss(division.provisionalSwissStandings, division))) &&
      (division.finalTiebreaks === undefined ||
        (value.phase === "COMPLETED" && isFinalTiebreaks(division.finalTiebreaks, division.finalStandings)))) &&
    isSummary(value);
}

export function isTournamentIndex(value) {
  return object(value) && value.schemaVersion === 1 && Array.isArray(value.tournaments) &&
    value.tournaments.every(isSummary) && new Set(value.tournaments.map(({ id }) => id)).size === value.tournaments.length;
}

export function matchesPublicationSummary(first, second) {
  return first.id === second.id && first.revision === second.revision && first.phase === second.phase &&
    first.revisionNumber === second.revisionNumber && first.displayName === second.displayName &&
    first.updatedAt === second.updatedAt;
}
