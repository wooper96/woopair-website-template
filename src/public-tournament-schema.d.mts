import type { Division, Event, EventSummary, Placement, Player } from "./published-tournament";

export function object(value: unknown): value is Record<string, unknown>;
export function text(value: unknown): value is string;
export function combinedSwissPlacements(division: Division, players: ReadonlyMap<string, Player>): Placement[] | undefined;
export function isEvent(value: unknown): value is Event;
export function isTournamentIndex(value: unknown): value is { schemaVersion: 1; tournaments: EventSummary[] };
export function matchesPublicationSummary(first: EventSummary, second: EventSummary): boolean;
