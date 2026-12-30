import type { z } from "zod";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function apiSuccess(data: unknown, status = 200) {
  return Response.json({ success: true, data }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function respond(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ success: false, message: error.message }, {
        status: error.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error("Geekathon API request failed", name);
    return Response.json({ success: false, message: "The service is temporarily unavailable. Please try again." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "Send the request as JSON.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Send a valid JSON request.");
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 128 * 1024) {
        await reader.cancel();
        throw new ApiError(413, "The request is too large.");
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new ApiError(400, "Send a valid JSON request.");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = String(issue.path.at(-1) ?? "");
    const label = field.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
    throw new ApiError(400, label ? `${label}: ${issue.message}` : issue.message);
  }
  return result.data;
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const url = new URL(request.url);
  // Next.js can normalize a loopback hostname in request.url. The Host header
  // is the authority the browser actually addressed.
  const host = request.headers.get("host") ?? url.host;
  const forwardedScheme = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedScheme === "https" || forwardedScheme === "http" ? `${forwardedScheme}:` : url.protocol;
  if (origin !== new URL(`${protocol}//${host}`).origin) {
    throw new ApiError(403, "The request origin is not allowed.");
  }
}

export function requireObjectId(id: string) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(400, "Invalid record ID.");
}

export function hasMongoCode(error: unknown, code: number) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
