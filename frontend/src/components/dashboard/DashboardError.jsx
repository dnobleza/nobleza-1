function DashboardError({ message, onRetry }) {
  return (
    <div className="flex flex-col items-start gap-4">
      {/* role="alert" makes screen readers read the message right away. */}
      <p
        role="alert"
        className="w-full rounded-lg border border-danger bg-surface px-4 py-3 text-sm font-medium text-danger"
      >
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="h-12 rounded-full bg-primary px-6 font-bold text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Try again
      </button>
    </div>
  );
}

export default DashboardError;
