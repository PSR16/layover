/**
 * Saved-slots format (spec 4 R6). Versioned JSON, `{ version: 1, slots: Slot[] }`. Parsing treats
 * the text as untrusted: it never throws, keeps only well-formed coordinator slots rebuilt from
 * known fields, and reports `damaged` when anything was dropped or the text could not be read.
 * Pure, no DOM, network or storage.
 */
import { MAX_SAVED_CHARACTERS } from './claim-serialize.ts';
import type { Slot } from './patrol-types.ts';

export const SLOTS_FORMAT_VERSION = 1;
export const MAX_SAVED_SLOTS = 500;
const MAX_TEXT_LENGTH = 200;

export interface ParsedSlots {
  slots: Slot[];
  damaged: boolean;
}

type Loose = Record<string, unknown>;

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT_LENGTH;
}

function isInstant(value: unknown): value is string {
  return isText(value) && !Number.isNaN(Date.parse(value));
}

function isOptional(value: unknown, test: (item: unknown) => boolean): boolean {
  return value === undefined || test(value);
}

function hasGoodWindow(entry: Loose): boolean {
  return (
    isInstant(entry.startsAt) &&
    isInstant(entry.endsAt) &&
    Date.parse(entry.endsAt) > Date.parse(entry.startsAt)
  );
}

function hasGoodCounts(entry: Loose): boolean {
  const { needed, kind } = entry;
  return (
    Number.isInteger(needed) &&
    (needed as number) >= 1 &&
    (kind === 'regular' || kind === 'surge') &&
    entry.source === 'coordinator'
  );
}

function hasGoodFields(entry: Loose): boolean {
  return (
    isText(entry.id) &&
    isText(entry.routeId) &&
    isText(entry.nightOf) &&
    hasGoodWindow(entry) &&
    hasGoodCounts(entry)
  );
}

function hasGoodOptionals(entry: Loose): boolean {
  return (
    isOptional(entry.createdBy, isText) &&
    isOptional(entry.cancelledAt, isInstant) &&
    isOptional(entry.updatedAt, isInstant)
  );
}

function toSlot(entry: unknown): Slot | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const loose = entry as Loose;
  if (!hasGoodFields(loose) || !hasGoodOptionals(loose)) return null;
  const slot = loose as unknown as Slot;
  const rebuilt: Slot = {
    id: slot.id,
    routeId: slot.routeId,
    nightOf: slot.nightOf,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    needed: slot.needed,
    kind: slot.kind,
    source: 'coordinator',
  };
  if (slot.createdBy !== undefined) rebuilt.createdBy = slot.createdBy;
  if (slot.cancelledAt !== undefined) rebuilt.cancelledAt = slot.cancelledAt;
  if (slot.updatedAt !== undefined) rebuilt.updatedAt = slot.updatedAt;
  return rebuilt;
}

function cleanEntries(entries: unknown[]): ParsedSlots {
  const seen = new Set<string>();
  const slots: Slot[] = [];
  for (const entry of entries) {
    const slot = toSlot(entry);
    if (!slot || seen.has(slot.id) || slots.length >= MAX_SAVED_SLOTS) continue;
    seen.add(slot.id);
    slots.push(slot);
  }
  return { slots, damaged: slots.length !== entries.length };
}

function readEnvelope(raw: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { version, slots } = value as Record<string, unknown>;
    return version === SLOTS_FORMAT_VERSION && Array.isArray(slots) ? slots : null;
  } catch {
    return null;
  }
}

/** `null` means nothing was saved yet, which is not damage. Never throws. */
export function parseSlots(raw: unknown): ParsedSlots {
  if (raw === null || raw === undefined) return { slots: [], damaged: false };
  const entries =
    typeof raw === 'string' && raw.length <= MAX_SAVED_CHARACTERS ? readEnvelope(raw) : null;
  return entries ? cleanEntries(entries) : { slots: [], damaged: true };
}

export function serializeSlots(slots: readonly Slot[]): string {
  return JSON.stringify({ version: SLOTS_FORMAT_VERSION, slots });
}
