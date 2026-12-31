export class CatchmentRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function catchmentCall<T>(action: "submission" | "tracking" | "approval" | "zone" | "invoice", body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/catchment-v2/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  } catch { throw new CatchmentRequestError(0, "Connection lost. The outcome may be unknown."); }
  const data: unknown = await response.json().catch(() => null);
  const message = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : "Request unavailable.";
  if (!response.ok || !data) throw new CatchmentRequestError(response.status, message);
  return data as T;
}
