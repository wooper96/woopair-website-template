import * as Tabs from "@radix-ui/react-tabs";
import { Check, Pin, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgeGroup, Division, Event, NumberedRound, Pairing, Player } from "./published-tournament";
import { combinedSwissPlacements } from "./public-tournament-schema.mjs";
import {
  ageGroupLabels as rosterAgeLabels, ageOrder, defaultDivision, hasStandings, hasTable, matchesName, numberedRounds, orderDivisions, orderPairings,
  pairedPlayerIds, recordsThrough, rosterDivisionLabels, tournamentFormat, type PlayerRecord,
} from "./tournament-view";

type Preferences = {
  division: string;
  view: string;
  pinnedPlayer: string | null;
  incompleteOnly: boolean;
  pairingsSort: "table" | "name";
  rosterSort: "asc" | "desc";
  rosterStatus: string;
  allPlayers: boolean;
  search: string;
};

const defaults: Preferences = {
  division: "", view: "", pinnedPlayer: null, incompleteOnly: false, pairingsSort: "table",
  rosterSort: "asc", rosterStatus: "", allPlayers: false, search: "",
};

const statusLabels = { ACTIVE: "Active", DROPPED: "Dropped", DISQUALIFIED: "Disqualified", UNKNOWN: "Unknown" };
const viewOfRound = (round: NumberedRound) => `round-${round.roundNumber}`;
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const byName = (a: Player, b: Player) => collator.compare(a.displayName, b.displayName) || collator.compare(a.eventCode ?? "", b.eventCode ?? "");

function roundTitle(round: NumberedRound, swissRounds?: number) {
  if (round.elimination) return round.label ?? `Round ${round.roundNumber}`;
  if (swissRounds && round.roundNumber <= swissRounds) return `Swiss round ${round.roundNumber} of ${swissRounds}`;
  return `Round ${round.roundNumber}`;
}

function readPreferences(key: string): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!stored || typeof stored !== "object") return defaults;
    return {
      division: typeof stored.division === "string" ? stored.division : "",
      view: typeof stored.view === "string" ? stored.view : "",
      pinnedPlayer: typeof stored.pinnedPlayer === "string" ? stored.pinnedPlayer : null,
      incompleteOnly: stored.incompleteOnly === true,
      pairingsSort: stored.pairingsSort === "name" ? "name" : "table",
      rosterSort: stored.rosterSort === "desc" ? "desc" : "asc",
      rosterStatus: Object.hasOwn(statusLabels, stored.rosterStatus) ? stored.rosterStatus : "",
      allPlayers: stored.allPlayers === true,
      search: typeof stored.search === "string" ? stored.search.slice(0, 80) : "",
    };
  } catch {
    return defaults;
  }
}

function PlayerName({ player, crossedOut = false }: { player: Player | undefined; crossedOut?: boolean }) {
  const name = player?.displayName ?? "Player unavailable";
  return <span className="player-name">
    {crossedOut ? <s>{name}</s> : name}
    {player?.eventCode && <span className="event-code">{player.eventCode}</span>}
  </span>;
}

function PinButton({ player, pinned, onPin }: { player: Player; pinned: boolean; onPin: (id: string) => void }) {
  const playerLabel = player.eventCode ? `${player.displayName}, code ${player.eventCode}` : player.displayName;
  return <button className="icon-button pin-button" type="button" aria-pressed={pinned}
    aria-label={`${pinned ? "Unpin" : "Pin"} ${playerLabel}`} onClick={() => onPin(player.id)}>
    <Pin size={17} aria-hidden="true" fill={pinned ? "currentColor" : "none"} />
  </button>;
}

function PlayerSearch({ value, onChange, pairings, hasDuplicates }: {
  value: string; onChange: (value: string) => void; pairings?: boolean; hasDuplicates: boolean;
}) {
  const id = useId();
  return <div className="player-search">
    <label htmlFor={id} className="field-label">{pairings ? "Find my table" : "Find a player"}</label>
    <div className="search-box">
      <Search size={17} aria-hidden="true" />
      <input id={id} type="search" placeholder="Search by name" value={value} maxLength={80}
        aria-describedby={hasDuplicates ? `${id}-hint` : undefined} onChange={(event) => onChange(event.target.value)} />
    </div>
    {hasDuplicates && <p className="muted small" id={`${id}-hint`}>Same name? Ask your organizer for your four-digit event code.</p>}
  </div>;
}

function containsDuplicateName(players: (Player | undefined)[], query: string) {
  return Boolean(query.trim() && !/^\d{4}$/.test(query.trim()) &&
    players.some((player) => player?.eventCode && matchesName(player, query)));
}

function RosterAgeSummary({ roster }: { roster: Player[] }) {
  if (!roster.length) return null;

  const counts = { MA: 0, SR: 0, JR: 0 };
  let unclassified = 0;
  for (const { ageGroup } of roster) {
    if (ageGroup) counts[ageGroup]++;
    else unclassified++;
  }

  return <div className="roster-summary">
    {unclassified < roster.length && <dl aria-label="Age divisions across the full roster">
      {(Object.keys(rosterAgeLabels) as AgeGroup[]).map((age) => <div key={age}>
        <dt>{rosterAgeLabels[age]}</dt><dd>{counts[age]}</dd>
      </div>)}
    </dl>}
    {unclassified > 0 && <p className="muted small">
      Age division unavailable for {unclassified} {unclassified === 1 ? "player" : "players"}.
    </p>}
  </div>;
}

function RosterView({ roster, gameType, division, divisions, preferences, change, onPin }: {
  roster: Player[]; gameType: Event["gameType"]; division: Division | undefined; divisions: Division[]; preferences: Preferences;
  change: (patch: Partial<Preferences>) => void; onPin: (id: string) => void;
}) {
  const playGroupFor = useMemo(() => rosterDivisionLabels(divisions), [divisions]);
  const members = division?.playerIds && new Set(division.playerIds);
  const divisionRoster = members ? roster.filter(({ id }) => members.has(id)) : roster;
  const scoped = preferences.allPlayers ? roster : divisionRoster;
  const players = scoped.filter((player) => (!preferences.rosterStatus || player.status === preferences.rosterStatus) &&
    matchesName(player, preferences.search)).sort((first, second) => preferences.rosterSort === "asc" ? byName(first, second) : byName(second, first));
  const id = useId();
  return <section aria-labelledby={`${id}-heading`} className="view-section">
    <h2 id={`${id}-heading`} className="view-title">Roster</h2>
    {gameType !== "GO" && <RosterAgeSummary roster={roster} />}
    <PlayerSearch value={preferences.search} onChange={(search) => change({ search })}
      hasDuplicates={containsDuplicateName(scoped, preferences.search)} />
    <div className="view-controls">
      <label className="select-field">Status
        <select value={preferences.rosterStatus} onChange={(event) => change({ rosterStatus: event.target.value })}>
          <option value="">All statuses</option>
          {Object.entries(statusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
        </select>
      </label>
      <label className="select-field">Sort
        <select value={preferences.rosterSort} onChange={(event) => change({ rosterSort: event.target.value === "desc" ? "desc" : "asc" })}>
          <option value="asc">Name A–Z</option>
          <option value="desc">Name Z–A</option>
        </select>
      </label>
      {divisionRoster.length < roster.length && <label className="check-field">
        <input type="checkbox" checked={preferences.allPlayers} onChange={(event) => change({ allPlayers: event.target.checked })} />
        Show full roster
      </label>}
    </div>
    {!players.length ? <p className="empty-state" role="status">{roster.length ? "No matching players." : "The roster has no players yet."}</p> :
      <ul className="item-list roster-list" aria-label="Players">
        {players.map((player) => {
          const playGroup = player.ageGroup === undefined ? playGroupFor(player.id) : undefined;
          return <li key={player.id}>
            <div>
              <PlayerName player={player} />
              {player.ageGroup && <span className="roster-age-group">{rosterAgeLabels[player.ageGroup]}</span>}
              <span className="roster-status">{playGroup && <>Playing in {playGroup} · </>}{playerStatusLabel(player)}</span>
            </div>
            <PinButton player={player} pinned={preferences.pinnedPlayer === player.id} onPin={onPin} />
          </li>;
        })}
      </ul>}
  </section>;
}

function MatchRecord({ record }: { record: PlayerRecord | undefined }) {
  if (!record) {
    return <span className="record">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Record unavailable</span>
    </span>;
  }
  const { wins, losses, ties } = record;
  const points = wins * 3 + ties;
  return <span className="record">
    <span aria-hidden="true">{wins}–{losses}–{ties} ({points})</span>
    <span className="sr-only">{wins} wins, {losses} losses, {ties} ties, {points} match points</span>
  </span>;
}

function withdrawalRound(player: Player | undefined) {
  if (player?.status !== "DROPPED" && player?.status !== "DISQUALIFIED") return undefined;
  const round = player.dropRound;
  return round !== undefined && Number.isSafeInteger(round) && round > 0 ? round : undefined;
}

function playerStatusLabel(player: Player) {
  const label = statusLabels[player.status];
  const round = withdrawalRound(player);
  return round === undefined ? label : `${label} in round ${round}`;
}

function PairingPlayer({ player, roundNumber, record, pinned, winner, onPin }: {
  player: Player | undefined; roundNumber: number; record: PlayerRecord | undefined; pinned: boolean; winner: boolean;
  onPin: (id: string) => void;
}) {
  const withdrawn = withdrawalRound(player) === roundNumber;
  return <div className={`pairing-player${winner ? " winner" : ""}`}>
    <div className="pairing-name-line">
      <PlayerName player={player} crossedOut={withdrawn} />
      {player && <PinButton player={player} pinned={pinned} onPin={onPin} />}
    </div>
    <MatchRecord record={record} />
    {withdrawn && player && <span className="roster-status">{statusLabels[player.status]}</span>}
    {winner && <span className="winner-label"><Check size={15} aria-hidden="true" /> Winner</span>}
  </div>;
}

function RoundView({ round, title, cutProgress, rounds, division, players, preferences, change, onPin }: {
  round: NumberedRound; title: string; cutProgress?: string; rounds: NumberedRound[]; division: Division | undefined;
  players: Map<string, Player>; preferences: Preferences;
  change: (patch: Partial<Preferences>) => void; onPin: (id: string) => void;
}) {
  const headingId = useId();
  const filterRef = useRef<HTMLInputElement>(null);
  const focusedPairing = useRef<string | null>(null);
  const getRecord = useMemo(() => recordsThrough(rounds, round.roundNumber), [rounds, round.roundNumber]);
  const showPlayer = (id: string) => (withdrawalRound(players.get(id)) ?? Infinity) >= round.roundNumber;
  const visiblePlayerIds = (pairing: Pairing) => pairedPlayerIds(pairing).filter(showPlayer);
  const visiblePairings = round.pairings.filter((pairing) => {
    const participants = pairedPlayerIds(pairing);
    const unsettled = pairing.result.outcome === "PENDING" || pairing.result.outcome === "UNKNOWN";
    // A pairing with a withdrawn opponent should only remain visible as a recorded result.
    return unsettled ? participants.every(showPlayer) : participants.some(showPlayer);
  });
  const filtered = visiblePairings.filter((pairing) =>
    (!preferences.incompleteOnly || (hasTable(pairing) && pairing.result.outcome === "PENDING")) &&
    visiblePlayerIds(pairing).some((id) => matchesName(players.get(id), preferences.search)));
  const byTable = (a: Pairing, b: Pairing) =>
    (hasTable(a) ? a.tableNumber! : Infinity) - (hasTable(b) ? b.tableNumber! : Infinity) || 0;
  const pinned = preferences.pinnedPlayer && showPlayer(preferences.pinnedPlayer) ? preferences.pinnedPlayer : null;
  const firstVisibleName = (pairing: Pairing) => players.get(visiblePlayerIds(pairing)[0])?.displayName ?? "";
  const ordered = orderPairings(filtered, pinned, (first, second) =>
    (preferences.pairingsSort === "name"
      ? collator.compare(firstVisibleName(first), firstVisibleName(second))
      : 0) || byTable(first, second));
  const assigned = new Set(round.pairings.flatMap(pairedPlayerIds));
  const divisionPlayers = new Set(division?.playerIds ?? rounds.flatMap(({ pairings }) => pairings.flatMap(pairedPlayerIds)));
  const unassignedWithdrawals = preferences.incompleteOnly ? [] : [...divisionPlayers].flatMap((id) => {
    const player = players.get(id);
    return player && !assigned.has(id) && withdrawalRound(player) === round.roundNumber &&
      matchesName(player, preferences.search) ? [player] : [];
  }).sort(byName);

  useEffect(() => {
    if (focusedPairing.current && !ordered.some(({ id }) => id === focusedPairing.current)) {
      if (document.activeElement === document.body) filterRef.current?.focus();
      focusedPairing.current = null;
    }
  }, [ordered]);

  return <section aria-labelledby={headingId} className="view-section">
    <h2 id={headingId} className="view-title">{title}</h2>
    {cutProgress && <p className="muted small">{cutProgress}</p>}
    <PlayerSearch value={preferences.search} onChange={(search) => change({ search })} pairings
      hasDuplicates={containsDuplicateName([...visiblePairings.flatMap(visiblePlayerIds).map((id) => players.get(id)),
        ...unassignedWithdrawals], preferences.search)} />
    <div className="view-controls round-controls">
      <label className="check-field">
        <input ref={filterRef} type="checkbox" role="switch" checked={preferences.incompleteOnly}
          onChange={(event) => change({ incompleteOnly: event.target.checked })} />
        Incomplete tables only
      </label>
      <label className="select-field">Sort
        <select value={preferences.pairingsSort} onChange={(event) => change({ pairingsSort: event.target.value === "name" ? "name" : "table" })}>
          <option value="table">Table number</option>
          <option value="name">Player name</option>
        </select>
      </label>
    </div>
    {!ordered.length && !unassignedWithdrawals.length ? <p className="empty-state" role="status">{preferences.search.trim()
      ? "No matching pairings." : preferences.incompleteOnly ? "No incomplete tables in this round." : "No pairings for this round."}</p> :
      <ul className="item-list pairing-list" aria-label={`${title} pairings`}>
        {ordered.map((pairing) => {
          const { player1Id, player2Id, result: { outcome } } = pairing;
          const bye = outcome === "BYE" && !player2Id;
          const numbered = hasTable(pairing) && !bye;
          const player1 = players.get(player1Id);
          const player2 = player2Id ? players.get(player2Id) : undefined;
          return <li key={pairing.id} className={`pairing-row${outcome === "TIE" ? " tied" : ""}`} onFocusCapture={() => { focusedPairing.current = pairing.id; }}>
            {showPlayer(player1Id) ? <PairingPlayer player={player1} roundNumber={round.roundNumber} record={player1 && getRecord(player1Id)}
              pinned={pinned === player1Id} winner={outcome === "PLAYER1_WIN" || bye} onPin={onPin} /> : <div aria-hidden="true" />}
            <div className="assignment">
              {numbered ? <><span className="assignment-caption">Table</span><strong>{pairing.tableNumber}</strong></> :
                <strong className="assignment-text">{bye ? "Bye" : "No table"}</strong>}
              {outcome === "TIE" && <span className="assignment-caption">Tie</span>}
              {outcome === "UNPAIRED_LOSS" && <span className="assignment-caption">Loss</span>}
            </div>
            {player2Id && showPlayer(player2Id) && <PairingPlayer player={player2} roundNumber={round.roundNumber} record={player2 && getRecord(player2Id)}
              pinned={pinned === player2Id} winner={outcome === "PLAYER2_WIN"} onPin={onPin} />}
          </li>;
        })}
        {unassignedWithdrawals.map((player) => <li key={`withdrawal:${player.id}`} className="pairing-row">
          <PairingPlayer player={player} roundNumber={round.roundNumber} record={getRecord(player.id)}
            pinned={pinned === player.id} winner={false} onPin={onPin} />
          <div className="assignment"><strong className="assignment-text">No table</strong></div>
        </li>)}
      </ul>}
  </section>;
}

function StandingsPlayer({ player }: { player: Player | undefined }) {
  return <>
    <PlayerName player={player} />
    {(player?.status === "DROPPED" || player?.status === "DISQUALIFIED") &&
      <span className="roster-status">{playerStatusLabel(player)}</span>}
  </>;
}

type TiebreakRow = NonNullable<Division["finalTiebreaks"]>[number];
const tiebreakColumns = [
  { key: "opponentsWinPercentage", label: "Opponents’ win percentage", heading: "Opp. win %" },
  { key: "opponentsOpponentsWinPercentage", label: "Opponents’ opponents’ win percentage", heading: "Opp. opp. win %" },
] as const;
type TiebreakColumn = (typeof tiebreakColumns)[number];

function displayPercentage(value: number | undefined) {
  return value === undefined ? "—" : `${value.toFixed(2)}%`;
}

function RankedStandingsTable({ title, hideCaption, placements, players, getRecord, tiebreaks, columns = [] }: {
  title: string; hideCaption?: boolean; placements: { playerId: string; place: number | null }[]; players: Map<string, Player>;
  getRecord?: (playerId: string) => PlayerRecord | undefined;
  tiebreaks?: Map<string, TiebreakRow>;
  columns?: TiebreakColumn[];
}) {
  return <table className={columns.length ? "standings-table standings-with-tiebreaks" : "standings-table"}>
    <caption className={hideCaption ? "sr-only" : undefined}>{title}</caption>
    <thead><tr>
      <th className="standings-place" scope="col">Place</th>
      <th scope="col">Player</th>
      <th className="standings-record" scope="col" aria-label="Wins, losses, ties and match points">W–L–T (Pts)</th>
      {columns.map(({ key, label, heading }) =>
        <th key={key} className="standings-percentage" scope="col" aria-label={label}>{heading}</th>)}
    </tr></thead>
    <tbody>
      {placements.map(({ place, playerId }) => {
        const player = players.get(playerId);
        const metrics = tiebreaks?.get(playerId);
        return <tr key={playerId}>
          <td className="standings-place">{place ?? "—"}</td>
          <td><StandingsPlayer player={player} /></td>
          <td className="standings-record"><MatchRecord record={player && getRecord?.(playerId)} /></td>
          {columns.map(({ key }) => <td key={key} className="standings-percentage">{displayPercentage(metrics?.[key])}</td>)}
        </tr>;
      })}
    </tbody>
  </table>;
}

function ProvisionalStandingsView({ label, standings, players, rounds }: {
  label: string; standings: NonNullable<Division["provisionalSwissStandings"]>;
  players: Map<string, Player>; rounds: NumberedRound[];
}) {
  const { roundNumber, groups } = standings;
  const getRecord = useMemo(() => recordsThrough(rounds, roundNumber), [rounds, roundNumber]);
  return <section className="view-section">
    <h2 className="view-title">{groups.length ? "Provisional Swiss standings" : "Swiss complete"}</h2>
    {groups.length > 0 && <p className="small">{label} · Swiss complete ({roundNumber} of {roundNumber})</p>}
    <p className="muted small">Official placements are pending in TOM.</p>
    {groups.some(({ placements }) => placements.some(({ place }) => place === null)) &&
      <p className="muted small">A dash means the exact place is uncertain.</p>}
    {groups.toSorted((a, b) => ageOrder[a.ageGroup] - ageOrder[b.ageGroup]).map(({ ageGroup, placements }) =>
      <RankedStandingsTable key={ageGroup} title={rosterAgeLabels[ageGroup]} hideCaption={label === rosterAgeLabels[ageGroup]}
        placements={placements} players={players} getRecord={getRecord} />)}
  </section>;
}

function StandingsView({ division, players, rounds }: {
  division: Division; players: Map<string, Player>; rounds: NumberedRound[];
}) {
  const lastRoundNumber = rounds.at(-1)?.roundNumber;
  const getRecord = useMemo(() => lastRoundNumber === undefined
    ? undefined : recordsThrough(rounds, lastRoundNumber), [rounds, lastRoundNumber]);
  const combined = combinedSwissPlacements(division, players);
  const tiebreaks = useMemo(() => new Map(division.finalTiebreaks?.map((row) => [row.playerId, row])), [division.finalTiebreaks]);
  const swissTotal = division.schedule?.swissRounds;
  const getSwissRecord = useMemo(() => {
    if (!combined) return;
    const swiss = rounds.filter(({ elimination, roundNumber }) => !elimination && (swissTotal === undefined || roundNumber <= swissTotal));
    const lastSwiss = swiss.at(-1)?.roundNumber;
    if (lastSwiss !== undefined) return recordsThrough(swiss, lastSwiss);
  }, [combined, rounds, swissTotal]);
  const groups = (division.finalStandings ?? []).filter(({ placements }) => placements.length)
    .map(({ placements }, index) => {
      const firstAge = players.get(placements[0].playerId)?.ageGroup;
      const age = firstAge && placements.every(({ playerId }) => players.get(playerId)?.ageGroup === firstAge) ? firstAge : undefined;
      const columns = tiebreakColumns.filter(({ key }) => placements.some(({ playerId }) => tiebreaks.get(playerId)?.[key] !== undefined));
      return { placements, index, age, columns };
    }).sort((first, second) => (first.age ? ageOrder[first.age] : 3) - (second.age ? ageOrder[second.age] : 3));
  const didNotFinish = division.finalStandings?.flatMap((group) => group.didNotFinish ?? []) ?? [];

  function recordFor(playerId: string) {
    return players.has(playerId) ? getRecord?.(playerId) : undefined;
  }

  return <section className="view-section">
    <h2 className="view-title">Final standings</h2>
    {groups.some(({ placements, columns }) => columns.some(({ key }) => placements.some(({ playerId }) =>
      tiebreaks.get(playerId)?.[key] === undefined))) && <p className="muted small">A dash means no verified TOM percentage is available.</p>}
    {groups.map(({ placements, age, index, columns }) => <RankedStandingsTable key={index}
      title={age ? rosterAgeLabels[age] : groups.length > 1 ? `Ranking group ${index + 1}` : `${division.label} final standings`}
      hideCaption={groups.length === 1 && (!age || rosterAgeLabels[age] === division.label)}
      placements={placements.toSorted((first, second) => first.place - second.place)} players={players} getRecord={getRecord}
      tiebreaks={tiebreaks} columns={columns} />)}
    {didNotFinish.length > 0 && <table className="standings-table">
      <caption>Did not finish (DNF)</caption>
      <thead><tr>
        <th scope="col">Player</th>
        <th className="standings-record" scope="col" aria-label="Wins, losses, ties and match points">W–L–T (Pts)</th>
      </tr></thead>
      <tbody>{didNotFinish.map((playerId) =>
        <tr key={playerId}>
          <td><StandingsPlayer player={players.get(playerId)} /></td>
          <td className="standings-record"><MatchRecord record={recordFor(playerId)} /></td>
        </tr>)}</tbody>
    </table>}
    {combined && <RankedStandingsTable title="Combined Swiss standings" placements={combined.toSorted((first, second) => first.place - second.place)}
      players={players} getRecord={getSwissRecord} />}
  </section>;
}

export function TournamentPage({ event }: { event: Event }) {
  const key = `woopair:${window.location.pathname}:${event.id}`;
  const [preferences, setPreferences] = useState(() => readPreferences(key));
  const divisions = useMemo(() => orderDivisions(event.divisions), [event.divisions]);
  const division = divisions.find(({ id }) => id === preferences.division) ?? defaultDivision(divisions);
  const rounds = useMemo(() => numberedRounds(division), [division]);
  const latest = rounds.at(-1);
  const standings = hasStandings(division);
  const previousLatest = useRef({ divisionId: division?.id, roundNumber: latest?.roundNumber });
  const players = useMemo(() => new Map(event.roster.map((player) => [player.id, player])), [event.roster]);
  const selectedRound = rounds.find((round) => viewOfRound(round) === preferences.view);
  const defaultView = event.phase === "COMPLETED" && standings ? "standings" :
    latest && rounds.some(({ pairings }) => pairings.length) ? viewOfRound(latest) : "roster";
  const view = preferences.view === "roster" || (preferences.view === "standings" && standings) || selectedRound
    ? preferences.view : defaultView;
  const round = rounds.find((item) => viewOfRound(item) === view);
  const { swissRounds, topCut: divisionCut } = division?.schedule ?? {};
  const topCut = divisionCut ?? Object.values(division?.topCutByAgeGroup ?? {}).find((cut) => cut != null);
  const cutRound = round?.elimination && swissRounds !== undefined ? round.roundNumber - swissRounds : 0;
  const cutProgress = topCut && cutRound > 0 && cutRound <= topCut.rounds ? `Top Cut round ${cutRound} of ${topCut.rounds}` : undefined;
  const format = tournamentFormat(event, division?.schedule, division?.topCutByAgeGroup);

  function change(patch: Partial<Preferences>) {
    setPreferences((previous) => ({ ...previous, ...patch }));
  }

  function chooseDivision(id: string) {
    const next = divisions.find((item) => item.id === id);
    const nextLatest = numberedRounds(next).at(-1);
    change({ division: id, view: view === "roster" ? "roster" : view === "standings" && hasStandings(next)
      ? "standings" : nextLatest ? viewOfRound(nextLatest) : "" });
  }

  function togglePin(id: string) {
    setPreferences((previous) => ({ ...previous, pinnedPlayer: previous.pinnedPlayer === id ? null : id }));
  }

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Browsing without storage still works. */ }
  }, [key, preferences]);

  useEffect(() => {
    const previous = previousLatest.current;
    previousLatest.current = { divisionId: division?.id, roundNumber: latest?.roundNumber };
    if (previous.divisionId === division?.id && previous.roundNumber !== undefined && latest &&
        latest.roundNumber > previous.roundNumber) {
      setPreferences((current) => current.view.startsWith("round-") ? { ...current, view: viewOfRound(latest) } : current);
    }
  }, [division?.id, latest]);

  const contents = <Tabs.Root value={view} onValueChange={(next) => change({ view: next })}>
    {format && <p className="tournament-format muted small">{format}</p>}
    <Tabs.List className="round-tabs" aria-label="Roster, rounds and standings">
      <Tabs.Trigger value="roster">Roster</Tabs.Trigger>
      {rounds.map((item) => {
        const title = roundTitle(item);
        const namedCut = item.elimination && item.elimination !== "ROUND";
        return <Tabs.Trigger value={viewOfRound(item)} key={item.id} aria-label={namedCut ? `Round ${item.roundNumber}, ${title}` : title}>
          {namedCut ? `${item.roundNumber} · ${title}` : item.roundNumber}
        </Tabs.Trigger>;
      })}
      {standings && <Tabs.Trigger value="standings">Standings</Tabs.Trigger>}
    </Tabs.List>
    <Tabs.Content value="roster">
      {view === "roster" && <RosterView roster={event.roster} gameType={event.gameType} division={division} divisions={divisions}
        preferences={preferences} change={change} onPin={togglePin} />}
    </Tabs.Content>
    {/* Keep the active RoundView mounted when a live update advances it. */}
    {rounds.filter((item) => item !== round).map((item) => <Tabs.Content key={item.id} value={viewOfRound(item)} />)}
    {round && <Tabs.Content value={view}>
      <RoundView round={round} title={roundTitle(round, swissRounds)} cutProgress={cutProgress}
        rounds={rounds} division={division} players={players} preferences={preferences} change={change} onPin={togglePin} />
    </Tabs.Content>}
    {standings && division && <Tabs.Content value="standings">
      {division.provisionalSwissStandings
        ? <ProvisionalStandingsView label={division.label} standings={division.provisionalSwissStandings} players={players} rounds={rounds} />
        : <StandingsView division={division} players={players} rounds={rounds} />}
    </Tabs.Content>}
  </Tabs.Root>;

  return <>
    {division ? <Tabs.Root value={division.id} onValueChange={chooseDivision}>
      <Tabs.List className="division-tabs" aria-label="Divisions">
        {divisions.map(({ id, label }) => <Tabs.Trigger value={id} key={id}>{label}</Tabs.Trigger>)}
      </Tabs.List>
      {divisions.filter(({ id }) => id !== division.id).map(({ id }) => <Tabs.Content key={id} value={id} />)}
      <Tabs.Content value={division.id}>{contents}</Tabs.Content>
    </Tabs.Root> : contents}
    <footer className="view-footer">
      <button type="button" className="quiet-button" onClick={() => setPreferences(defaults)}>Reset view preferences</button>
    </footer>
  </>;
}
