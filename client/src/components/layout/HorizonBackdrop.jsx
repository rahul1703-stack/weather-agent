/**
 * HorizonBackdrop — CSS-only atmospheric horizon keyed to live sky state & day/night.
 */
export default function HorizonBackdrop({ isDay = true, ambientKey = 'clear' }) {
  return (
    <div
      className="horizon-backdrop"
      data-sky={ambientKey}
      data-time={isDay ? 'day' : 'night'}
      aria-hidden="true"
    />
  );
}
