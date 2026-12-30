import { useTour } from '../tour/Tour';
import { CompassIcon } from '../ui/Icons';

/** Replays the welcome tour. */
export default function TourCard() {
  const tour = useTour();
  return (
    <section className="card" aria-labelledby="tour-heading">
      <div className="card-header">
        <div>
          <h2 id="tour-heading">Welcome tour</h2>
          <p className="card-subtitle">A one-minute look at the main parts of Life Admin and where to find them.</p>
        </div>
      </div>
      <div className="notify-status">
        <span className="notify-status-icon" aria-hidden="true">
          <CompassIcon width={18} height={18} />
        </span>
        <div className="notify-status-text">
          <strong>Take the tour again</strong>
          <span className="muted">It starts on the dashboard.</span>
        </div>
        <div className="notify-actions">
          <button type="button" className="button secondary" onClick={tour.start}>
            Start tour
          </button>
        </div>
      </div>
    </section>
  );
}
