/**
 * A short date for the night summary: "Tonight, 2026-12-03" becomes "Tonight, 3 Dec". Pure text
 * work on the ISO date inside the title, so no time zone can shift the day. A title without an
 * ISO date is returned unchanged.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE = /(\d{4})-(\d{2})-(\d{2})/;
export function shortNightTitle(title: string): string {
  const found = ISO_DATE.exec(title);
  if (!found) return title;
  const month = MONTHS[Number(found[2]) - 1];
  if (!month) return title;
  return title.replace(ISO_DATE, `${Number(found[3])} ${month}`);
}
