import { NextResponse } from "next/server";
import { DesignError } from "./designs";

export const json = (data: unknown, status = 200, headers?: Record<string, string>) => NextResponse.json(data, { status, headers });

export function errorResponse(err: unknown) {
  if (err instanceof DesignError) return json({ error: { code: err.code, message: err.message } }, err.status);
  console.error(err);
  return json({ error: { code: "server_error", message: "Something went wrong on our side." } }, 500);
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new DesignError("Send a JSON body.");
  }
}
