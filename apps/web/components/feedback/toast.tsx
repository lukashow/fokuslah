export function Toast({ message }: { message: string }) {
  return <div className="p-4 bg-slate-900 text-white rounded shadow-lg">{message}</div>;
}
