/**
 * Shown inside a dialog for the moment its form is still loading (forms load on first open,
 * performance audit PERF-25). Usually never seen: the form starts loading when the visitor points
 * at or focuses the button that opens it.
 */
export function FormLoading({ className = "h-64" }: { className?: string }) {
  return <div aria-busy="true" aria-label="Loading form" className={`w-full animate-pulse rounded-xl bg-rez-cloud ${className}`} />;
}
