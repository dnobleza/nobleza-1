import { appCardClasses } from '../app/cardStyles';

// One grey bar. "className" sets its size.
function Block({ className }) {
  return <div className={`rounded-lg bg-surface-alt ${className}`} />;
}

// Grey shapes in the same layout as the real cards.
function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading your dashboard…</span>
      {/* motion-safe: no pulsing for people who turned animations off. */}
      <div
        aria-hidden="true"
        className="flex flex-col gap-6 motion-safe:animate-pulse"
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {[1, 2, 3, 4].map((number) => (
            <div
              key={number}
              className={`${appCardClasses} flex items-center gap-4 p-5`}
            >
              <Block className="size-12 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Block className="h-7 w-12" />
                <Block className="h-4 w-24" />
              </div>
            </div>
          ))}
        </div>

        <div className={`${appCardClasses} flex flex-col gap-4 p-6`}>
          <Block className="h-6 w-48" />
          <Block className="h-4 w-32" />
          <Block className="h-16 w-full" />
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
          {[1, 2].map((number) => (
            <div
              key={number}
              className={`${appCardClasses} flex flex-col gap-4 p-6`}
            >
              <Block className="h-6 w-40" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default DashboardSkeleton;
