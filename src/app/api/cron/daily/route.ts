import { NextResponse } from "next/server";
import { runDaily } from "@/lib/daily";

// Call once a day (Vercel Cron, or any scheduler) with: Authorization: Bearer $CRON_SECRET
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const now = process.env.NODE_ENV !== "production" && new URL(req.url).searchParams.get("now");
  return NextResponse.json(await runDaily(now ? new Date(now) : new Date()));
}
