/**
 * Slot settings (spec 3 R5). The window offsets are an assumption: dawn patrols follow the sun,
 * from 90 minutes before sunrise to 30 minutes after. Dawn search timing evidence belongs to spec 6.
 */
export const WINDOW_MINUTES_BEFORE_SUNRISE = 90;
export const WINDOW_MINUTES_AFTER_SUNRISE = 30;

/** Tonight and the next two nights (assumption, R5). */
export const NIGHTS_OFFERED = 3;

/** People wanted on an ordinary sample slot (assumption). */
export const SAMPLE_NEEDED_DEFAULT = 2;

/** The offsets in the shape `slotWindow` takes. */
export const WINDOW_OFFSETS = {
  minutesBefore: WINDOW_MINUTES_BEFORE_SUNRISE,
  minutesAfter: WINDOW_MINUTES_AFTER_SUNRISE,
};
