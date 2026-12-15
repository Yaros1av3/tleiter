import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";
import { pushToTeens } from "@/lib/teenNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Служитель отвечает на сообщение подростка: ответ виден в его кабинете + push */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: number; reply?: string } | null;
  const id = Number(body?.id);
  const reply = String(body?.reply ?? "").replace(/\s+/g, " ").trim().slice(0, 1500);

  if (!id || reply.length < 1) return NextResponse.json({ error: "bad" }, { status: 400 });

  const sb = getSupabaseAdmin();

  const { data: row } = await sb.from("teen_feedback").select("id, participant_id").eq("id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "notfound" }, { status: 404 });

  const { error } = await sb
    .from("teen_feedback")
    .update({ reply, replied_at: new Date().toISOString(), reply_seen: false, status: "done" })
    .eq("id", id);

  if (error) {
    console.error("teens-reply:", error.message);
    return NextResponse.json({ error: "db" }, { status: 500 });
  }

  let pushed = 0;
  if (row.participant_id != null) {
    try {
      const short = reply.length > 120 ? reply.slice(0, 117) + "..." : reply;
      pushed = await pushToTeens(
        Number(row.participant_id),
        {
          ru: { title: "Ответ от команды", body: short },
          de: { title: "Antwort vom Team", body: short },
        },
        "teen-reply",
      );
    } catch (e) {
      console.error("teens-reply push:", e);
    }
  }

  return NextResponse.json({ ok: true, pushed });
}