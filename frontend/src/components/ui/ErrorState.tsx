export function ErrorState({ message = "We can't reach the server. Trying again every 3 seconds." }: { message?: string }) {
  return <p role="alert" className="rounded-panel bg-lost-soft p-4 text-lost">{message}</p>;
}
