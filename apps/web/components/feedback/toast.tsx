export function Toast({ message }: { message: string }) {
  return <div className="p-4 bg-ink text-white rounded shadow-lg">{message}</div>;
}
