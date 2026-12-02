/** A unique ID for a coordinator slot (spec 4 R21). Uses the browser's random UUID source. */
let fallbackCount = 0;
export function randomSlotId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function') return `slot-${cryptoApi.randomUUID()}`;
  fallbackCount += 1;
  return `slot-${Date.now()}-${fallbackCount}`;
}
