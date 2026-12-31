export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-4">
      <span className="sr-only">Loading</span>
      <div className="h-9 w-56 rounded-lg bg-line" /><div className="h-40 rounded-2xl bg-line/70" /><div className="h-64 rounded-2xl bg-line/50" />
    </div>
  );
}
