// Grey bars shaped like what is coming, shown while loading.
function TableSkeleton({ label = 'Loading requests…' }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      {[1, 2, 3, 4, 5].map((row) => (
        <div
          key={row}
          aria-hidden="true"
          className="h-12 rounded-xl bg-surface-alt motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}

export default TableSkeleton;
