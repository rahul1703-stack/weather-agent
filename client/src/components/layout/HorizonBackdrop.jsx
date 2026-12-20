/**
 * HorizonBackdrop — Multi-layer atmospheric horizon synced with live sky state
 * (day, dawn, dusk, night) and weather conditions across Light & Dark themes.
 */
export default function HorizonBackdrop({ isDay = true, ambientKey = 'clear', skyState }) {
  const skyPhase = skyState?.phase || (isDay ? 'day' : 'night');

  return (
    <div
      className="horizon-backdrop"
      data-sky={ambientKey}
      data-time={isDay ? 'day' : 'night'}
      data-sky-phase={skyPhase}
      aria-hidden="true"
    >
      <div className="horizon-sky-layer is-dawn" />
      <div className="horizon-sky-layer is-dusk" />
      <div className="horizon-sky-layer is-night" />
    </div>
  );
}
