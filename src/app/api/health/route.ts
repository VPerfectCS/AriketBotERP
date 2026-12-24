import { isHealthy } from "~/server/health/is-healthy";

export const dynamic = "force-dynamic";

/** For Docker and monitoring. It says nothing more than yes or no, because anyone can open it. */
export async function GET() {
  const ok = await isHealthy();
  return Response.json({ ok }, { status: ok ? 200 : 503 });
}
