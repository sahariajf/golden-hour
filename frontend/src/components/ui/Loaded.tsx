import { errorMessage } from "@/lib/api";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { Skeleton } from "./Skeleton";

const OFFLINE = "We can't reach the server. Trying again every 3 seconds.";

type Props<T> = {
  query: { data?: T; error?: Error };
  /** What will appear here, shown when there is nothing yet. */
  empty?: string;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => React.ReactNode;
};

/** Loading, error and empty in one place. After an error, the last data stays on the page. */
export function Loaded<T>({ query: { data, error }, empty, isEmpty, children }: Props<T>) {
  if (data === undefined && !error) return <Skeleton />;
  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorState message={errorMessage(error, OFFLINE)} />}
      {data !== undefined && (isEmpty?.(data) ? <EmptyState>{empty}</EmptyState> : children(data))}
    </div>
  );
}
