/**
 * Saved-claims format (spec 3 R18). Versioned JSON, `{ version: 1, claims: Claim[] }`. Parsing
 * treats the text as untrusted: it never throws, keeps only well-formed claims rebuilt from three
 * known fields, and reports `damaged` when anything was dropped or the text could not be read.
 * Only slot ID, person ID and claim time are stored, no other personal data (R21).
 * Pure, no DOM, network or storage.
 */
import type { Claim } from './patrol-types.ts';

export const CLAIMS_FORMAT_VERSION = 1;
/** Limits that keep a hostile or runaway value from being parsed or kept (assumptions). */
export const MAX_SAVED_CHARACTERS = 500_000;
export const MAX_SAVED_CLAIMS = 2000;
const MAX_ID_LENGTH = 200;
const MAX_INSTANT_LENGTH = 40;

export interface ParsedClaims {
  claims: Claim[];
  damaged: boolean;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

function isInstant(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_INSTANT_LENGTH &&
    !Number.isNaN(Date.parse(value))
  );
}

/** Rebuilds a claim from the three known fields, or returns null. */
function toClaim(entry: unknown): Claim | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { slotId, personId, claimedAt } = entry as Record<string, unknown>;
  if (!isId(slotId) || !isId(personId) || !isInstant(claimedAt)) return null;
  return { slotId, personId, claimedAt };
}

function claimKey(claim: Claim): string {
  return `${claim.slotId}\u0000${claim.personId}`;
}

function cleanEntries(entries: unknown[]): ParsedClaims {
  const seen = new Set<string>();
  const claims: Claim[] = [];
  for (const entry of entries) {
    const claim = toClaim(entry);
    if (!claim || seen.has(claimKey(claim)) || claims.length >= MAX_SAVED_CLAIMS) continue;
    seen.add(claimKey(claim));
    claims.push(claim);
  }
  return { claims, damaged: claims.length !== entries.length };
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** The claim list inside a valid, versioned envelope, or null when the text is not one. */
function readEnvelope(raw: string): unknown[] | null {
  const value = parseJson(raw);
  if (typeof value !== 'object' || value === null) return null;
  const { version, claims } = value as Record<string, unknown>;
  if (version !== CLAIMS_FORMAT_VERSION || !Array.isArray(claims)) return null;
  return claims;
}

/** `null` means nothing was saved yet, which is not damage. Never throws. */
export function parseClaims(raw: unknown): ParsedClaims {
  if (raw === null || raw === undefined) return { claims: [], damaged: false };
  const entries =
    typeof raw === 'string' && raw.length <= MAX_SAVED_CHARACTERS ? readEnvelope(raw) : null;
  return entries ? cleanEntries(entries) : { claims: [], damaged: true };
}

export function serializeClaims(claims: readonly Claim[]): string {
  const saved = claims.map(({ slotId, personId, claimedAt }) => ({ slotId, personId, claimedAt }));
  return JSON.stringify({ version: CLAIMS_FORMAT_VERSION, claims: saved });
}
