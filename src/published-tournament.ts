import { isEvent, isTournamentIndex, matchesPublicationSummary, object, text } from "./public-tournament-schema.mjs";

export type AgeGroup = "JR" | "SR" | "MA";
export type Phase = "SETUP" | "LIVE" | "COMPLETED";
export type PlayerStatus = "ACTIVE" | "DROPPED" | "DISQUALIFIED" | "UNKNOWN";
type Outcome = "PENDING" | "PLAYER1_WIN" | "PLAYER2_WIN" | "TIE" | "BYE" | "UNPAIRED_LOSS" | "UNKNOWN";

export type Player = {
  id: string;
  displayName: string;
  status: PlayerStatus;
  ageGroup?: AgeGroup;
  dropRound?: number;
  eventCode?: string;
};

export type Pairing = {
  id: string;
  player1Id: string;
  player2Id?: string;
  tableNumber?: number;
  result: { outcome: Outcome };
};

type Round = {
  id: string;
  kind: "ROUND" | "RESULTS";
  roundNumber?: number;
  label?: string;
  elimination?: "ROUND" | "QUARTERFINALS" | "SEMIFINALS" | "FINAL";
  pairings: Pairing[];
};

export type NumberedRound = Round & { roundNumber: number };
export type Placement = { playerId: string; place: number };

export type Division = {
  id: string;
  label: string;
  ageGroups: AgeGroup[];
  playerIds?: string[];
  rounds: Round[];
  finalStandings?: { placements: Placement[]; didNotFinish?: string[] }[];
  combinedSwissStandings?: Placement[];
  schedule?: { swissRounds?: number; topCut?: { players: number; rounds: number } | null };
  topCutByAgeGroup?: Partial<Record<AgeGroup, { players: number; rounds: number } | null>>;
  provisionalSwissStandings?: {
    roundNumber: number;
    groups: { ageGroup: AgeGroup; placements: { playerId: string; place: number | null }[] }[];
  };
  finalTiebreaks?: {
    playerId: string;
    opponentsWinPercentage?: number;
    opponentsOpponentsWinPercentage?: number;
  }[];
};

export type EventSummary = {
  id: string;
  revision: string;
  revisionNumber?: number;
  displayName: string;
  phase: Phase;
  updatedAt: string;
  eventDate?: string;
};

export type Event = EventSummary & {
  gameType?: "TCG" | "VGC" | "GO" | "UNKNOWN";
  eventType?: "LEAGUE_CUP" | "LEAGUE_CHALLENGE" | "PREMIER" | "CHAMPIONSHIP_SERIES" | "PRERELEASE" | "CUSTOM" | "UNKNOWN";
  structure?: "SINGLE_ELIMINATION" | "SWISS" | "SWISS_PLUS_FINALS" | "UNKNOWN";
  roster: Player[];
  divisions: Division[];
};

export type Site = { leagueName: string; tournaments: EventSummary[]; event?: Event };
async function readJson(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(new URL(path, window.location.href), { cache: "no-store", signal });
  if (!response.ok) throw new Error("Website data is unavailable");
  return response.json();
}

function canAdvanceRevision(current: EventSummary, next: EventSummary): boolean {
  if (current.revisionNumber !== undefined || next.revisionNumber !== undefined) {
    return (next.revisionNumber ?? 0) > (current.revisionNumber ?? 0);
  }
  // Legacy publishes only have timestamps to compare.
  return Date.parse(next.updatedAt) >= Date.parse(current.updatedAt);
}

export async function loadSite(eventId: string | null, previous: Site | null, signal: AbortSignal): Promise<Site> {
  const [league, index] = await Promise.all([readJson("./league.json", signal), readJson("./data/tournaments/index.json", signal)]);
  if (!object(league) || league.templateVersion !== 1 || !(league.displayName === null || text(league.displayName)) ||
      !isTournamentIndex(index)) {
    throw new Error("Website data is invalid");
  }

  const site = { leagueName: league.displayName ?? "WooPair league", tournaments: index.tournaments };
  if (!eventId) {
    const nextById = new Map(index.tournaments.map((entry) => [entry.id, entry]));
    const outdated = previous?.tournaments.some((current) => {
      const next = nextById.get(current.id);
      return !next || (next.revision === current.revision ? !matchesPublicationSummary(current, next) : !canAdvanceRevision(current, next));
    });
    if (outdated) throw new Error("Tournament index is outdated");
    return site;
  }

  const summary = index.tournaments.find(({ id }) => id === eventId);
  const current = previous?.event?.id === eventId ? previous.event : undefined;
  if (!summary) {
    if (current) throw new Error("Tournament revision is unavailable");
    return site;
  }
  if (current && matchesPublicationSummary(current, summary)) {
    return { ...site, event: current };
  }
  const event = await readJson(`./data/tournaments/${summary.id}.json`, signal);
  if (!isEvent(event) || event.id !== summary.id || !matchesPublicationSummary(summary, event) ||
      (current && !canAdvanceRevision(current, event))) {
    throw new Error("Tournament revision is unavailable");
  }

  return { ...site, event };
}
