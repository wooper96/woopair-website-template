import type { Event, EventSummary } from "./published-tournament";

export function object(value: unknown): value is Record<string, unknown>;
export function text(value: unknown): value is string;
export function isEvent(value: unknown): value is Event;
export function isTournamentIndex(value: unknown): value is { schemaVersion: 1; tournaments: EventSummary[] };
export function matchesPublicationSummary(first: EventSummary, second: EventSummary): boolean;
