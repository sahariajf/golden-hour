export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The only way the pages talk to the backend. The path starts after /api. */
export async function api<T>(path: string, options: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown } = {}): Promise<T> {
  const { method = "GET", body } = options;
  // The first check removes the made-up data from every production build.
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_FAKE === "1") {
    return (await import("./fake")).fakeResponse(path, method, body) as Promise<T>;
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const data = parseJson(text);

  if (!response.ok) {
    const error = data as { error?: string; message?: string } | undefined;
    throw new ApiError(response.status, error?.error ?? "UNKNOWN", error?.message ?? "The request failed.");
  }
  return data as T;
}

function parseJson(text: string): unknown {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

/** What to tell the person. Never a technical text. */
export function errorMessage(error: unknown, offline = "We can't reach the server. Please try again."): string {
  if (!(error instanceof ApiError) || error.status >= 500) return offline;
  if (error.status === 404 || error.code === "FORBIDDEN") return "This page doesn't exist, or you can't see it.";
  return error.message;
}
