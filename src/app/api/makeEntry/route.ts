//src/app/api/makeEntry/route.ts
// Endpoint for aws lambda

import { makeEntry, setNotification } from "@/lib/server";
import * as jose from "jose";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let shotData;
  try {
    const token = req.headers.get("Authorization")!;
    const secret = new TextEncoder().encode(process?.env?.JWT_SECRET);

    const { payload } = await jose.jwtVerify(token, secret);

    shotData = await req.json();

    console.log("In makeEntry, Got data from aws: \n", { shotData });
    if (!shotData.user || !shotData.site)
      throw new Error("Missing shotData params!");

    //shotData expects : {htmlKey, shotKey, user, site, cron, ids}
    const { error: e1 } = await makeEntry(shotData);
    if (e1) throw new Error(String(e1));

    //remove "failed attempt" notification that was set when retrieving users' siteData
    const noti = {
      notiData: { ...shotData },
      userLog: true,
      del: true,
    };
    const { error } = await setNotification(noti);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    const msg = `Error in makeEntry API: ${JSON.stringify(e?.error || e?.message || e)}`;

    // const {site, cron, user} = shotData || {};
    const notiData = { msg, ...shotData };
    await setNotification({ notiData, adminLog: true });
    return NextResponse.json({ error: msg, status: 500 });
  }
}
