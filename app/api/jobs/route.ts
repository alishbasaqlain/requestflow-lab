import { sweep } from "../../../lib/store";
export async function GET(req: Request) {
  const key = process.env.CRON_SECRET;
  if (!key || req.headers.get("authorization") !== "Bearer " + key)
    return new Response(null, { status: 401 });
  return Response.json({ processed: await sweep() });
}
