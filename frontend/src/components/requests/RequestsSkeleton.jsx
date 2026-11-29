import { appCardClasses } from '../app/cardStyles';

const BAR = 'rounded-xl bg-surface-alt motion-safe:animate-pulse';

// Grey blocks shaped like the filter buttons and rows, shown while loading.
function RequestsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className={`${appCardClasses} flex flex-col gap-4 p-4 sm:p-6`}
    >
      <span className="sr-only">Loading your requests…</span>
      <div aria-hidden="true" className={`h-11 w-2/3 ${BAR}`} />
      {[1, 2, 3, 4].map((row) => (
        <div key={row} aria-hidden="true" className={`h-14 ${BAR}`} />
      ))}
    </div>
  );
}

export default RequestsSkeleton;
