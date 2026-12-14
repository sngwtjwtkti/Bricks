import { json } from "@/lib/http";
import { openapi } from "@/lib/openapi";

export function GET() {
  return json(openapi());
}
