export async function requestAccountFunction<T>(
  name: string,
  data: unknown,
  token: string | null,
): Promise<T> {
  let response;
  try {
    response = await fetch(`/api/functions/${encodeURIComponent(name)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ data }),
      credentials: "same-origin",
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error(
      "Unable to reach the account service. Check your connection and try again.",
    );
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(
      "The account service is unavailable. Please try again shortly.",
    );
  }
  if (!response.ok) {
    const error = new Error(
      body?.error?.message || "Unable to complete this account operation.",
    );
    Object.assign(error, {
      code: body?.error?.status?.toLowerCase().replaceAll("_", "-"),
    });
    throw error;
  }
  if (!body || !Object.hasOwn(body, "result"))
    throw new Error(
      "The account service is unavailable. Please try again shortly.",
    );
  return body.result as T;
}
