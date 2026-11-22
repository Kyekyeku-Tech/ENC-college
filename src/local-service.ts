export function isLocalDevelopment() {
  return (
    import.meta.env.DEV &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
  );
}

export async function localServiceRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    signal: AbortSignal.timeout(30000),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(
      "The local account service is unavailable. Restart the development server and try again.",
    );
  }
  if (!response.ok) {
    const error = new Error(
      result.error?.message || "Unable to complete this request.",
    );
    Object.assign(error, { code: result.error?.code });
    throw error;
  }
  return result as T;
}
