import { project, verify } from "../../../lib/billing";
import { Fault } from "../../../lib/desk";
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 404 });
  try {
    const event = verify(
      await req.text(),
      req.headers.get("stripe-signature") ?? "",
      secret,
    );
    return Response.json({
      result: event ? await project(event) : "unhandled",
    });
  } catch (e) {
    return new Response(null, { status: e instanceof Fault ? e.status : 503 });
  }
}
