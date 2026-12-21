import { NextRequest, NextResponse } from "next/server";
import { desk, openDesk, redeem } from "../../../lib/store";
import { Fault } from "../../../lib/desk";
export const runtime = "nodejs";
const cookie = (client: boolean) => (client ? "rf_client" : "rf_staff");
export async function POST(req: NextRequest) {
  try {
    const host = req.headers.get("host");
    const origin = req.headers.get("origin");
    if (
      !origin ||
      new URL(origin).host !== host ||
      req.headers.get("content-type") !== "application/json" ||
      req.headers.get("x-desk") !== "1"
    )
      throw new Fault(403, "Use the demo page.");
    if (Number(req.headers.get("content-length")) > 1024)
      throw new Fault(413, "Request too large.");
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Fault(400, "Invalid request.");
    const client = body.portal === true;
    const name = cookie(client);
    let token = req.cookies.get(name)?.value;
    let fresh = false;
    if (
      body.action === "redeem" &&
      client &&
      typeof body.invite === "string" &&
      body.invite.length === 43
    ) {
      token = await redeem(body.invite);
      fresh = true;
    } else if (body.action === "open" && !client) {
      if (token) {
        try {
          return NextResponse.json(await desk(token, "staff"));
        } catch (e) {
          if (!(e instanceof Fault && e.status === 401)) throw e;
        }
      }
      token = await openDesk();
      fresh = true;
    }
    if (!token) throw new Fault(401, "Open your demo first.");
    const read = fresh || body.action === "read";
    if (
      !read &&
      (![
        "invite",
        "reset",
        "queue",
        "run",
        "approve",
        "return",
        "submit",
      ].includes(body.action) ||
        !Number.isSafeInteger(body.revision))
    )
      throw new Fault(400, "Invalid command.");
    const result = await desk(
      token,
      client ? "client" : "staff",
      read ? undefined : body,
      body.revision,
    );
    const response = NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
    if (fresh)
      response.cookies.set(name, token, {
        httpOnly: true,
        sameSite: "strict",
        secure: req.nextUrl.protocol === "https:" || process.env.VERCEL === "1",
        maxAge: 86400,
        path: "/",
      });
    if (body.action === "reset") response.cookies.delete(cookie(true));
    return response;
  } catch (e) {
    const f =
      e instanceof Fault
        ? e
        : new Fault(503, "Database unavailable. Please retry.");
    return NextResponse.json({ error: f.message }, { status: f.status });
  }
}
