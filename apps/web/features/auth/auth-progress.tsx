export function AuthProgress({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex min-h-40 flex-col items-center justify-center gap-3 text-center"
    >
      <span
        aria-hidden="true"
        className="size-6 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
      />
      <p>{label}</p>
    </div>
  );
}
