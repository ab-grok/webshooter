//src/app/api/setNotification/route.ts
// Endpoint for aws lambda

import { setNotification } from "@/lib/server";
import * as jose from "jose";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const token = req.headers.get("Authorization")!;
    const secret = new TextEncoder().encode(process?.env?.JWT_SECRET);

    const { payload } = await jose.jwtVerify(token, secret);

    //  { msg, title, site, cron, users, danger, userLog } -- assumes adminLog = true if !userLog
    const notiData = await req.json();
    const { msg, userLog } = notiData || {};

    const log = userLog ? { userLog } : { adminLog: true };

    if (!msg) throw new Error("Worker sent empty 'msg' to setNotification.");

    const noti = { notiData, ...{ log } };

    const { error } = await setNotification(noti);
    if (error) throw new Error(String(error));

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("Error in setNotification (API). data: ", e);
    return NextResponse.json({ error: e?.message, status: 500 });
  }
}
