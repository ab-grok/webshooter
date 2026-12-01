//src/app/api/getCronSites/route.ts
// Endpoint for aws lambda

import { NextResponse } from "next/server";
import * as jose from "jose";
import { getCronSites, setNotification } from "@/lib/server";

export async function GET(req: Request) {
  let cronValue: any;
  try {
    console.log("In getCronSites. right before Authorization");
    const token = req.headers.get("Authorization")!;
    const secret = new TextEncoder().encode(process?.env?.JWT_SECRET);

    console.log("In getCronSites. right before jwtVerify");
    const { payload } = await jose.jwtVerify(token, secret);
    const { cron } = payload;
    cronValue = cron;
    console.log("In getCronSites. right after 'cronValue = cron' : ", cron);

    if (typeof cron !== "string" || !cron) throw new Error("Missing cronName");

    const p = { payload, cron };
    console.log("In getCronSites, right before function call: ", p);

    const { error: e, readySites, ids } = await getCronSites(cron);
    if (e) throw new Error(String(e));

    return NextResponse.json({ readySites, ids });
  } catch (e: any) {
    console.error("Error in api: ", e);

    // const err = JSON.stringify(e);
    const err = e;
    const msg = `Could not get readySites. ${err}`;
    const notiData = { msg, danger: true, cron: cronValue };

    await setNotification({ notiData, adminLog: true });
    return NextResponse.json(
      { error: "An error occured: " + err },
      { status: 401 },
    );
  }
}
