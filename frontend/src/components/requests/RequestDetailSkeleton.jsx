import { appCardClasses } from '../app/cardStyles';

const BAR = 'rounded-xl bg-surface-alt motion-safe:animate-pulse';

// Grey blocks shaped like the header, stepper and details cards.
function RequestDetailSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Loading request…</span>
      {['h-20', 'h-16', 'h-32'].map((height) => (
        <div
          key={height}
          aria-hidden="true"
          className={`${appCardClasses} p-6`}
        >
          <div className={`${height} ${BAR}`} />
        </div>
      ))}
    </div>
  );
}

export default RequestDetailSkeleton;
