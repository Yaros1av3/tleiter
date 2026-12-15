import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { cleanText, getParticipant, rateLimit } from "@/lib/bcAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Мои сообщения с ответами + новости от команды */
export async function GET() {
  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const sb = getSupabaseAdmin();

  const [{ data: mine }, { data: news }] = await Promise.all([
    sb
      .from("teen_feedback")
      .select("id, kind, message, created_at, reply, replied_at, reply_seen")
      .eq("participant_id", p.id)
      .order("created_at", { ascending: false })
      .limit(30),
    sb.from("teen_announcements").select("id, title, body, created_at").order("created_at", { ascending: false }).limit(20),
  ]);

  return NextResponse.json({ mine: mine ?? [], news: news ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

/* Вошедший подросток пишет служителям: идея, ошибка или вопрос */
export async function POST(request: Request) {
  const p = await getParticipant();
  if (!p) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { kind?: string; message?: string; seen?: boolean } | null;

  /* подросток открыл ответы: отмечаем прочитанными */
  if (body?.seen) {
    await getSupabaseAdmin()
      .from("teen_feedback")
      .update({ reply_seen: true })
      .eq("participant_id", p.id)
      .eq("reply_seen", false);
    return NextResponse.json({ ok: true });
  }

  const kind = body?.kind === "bug" || body?.kind === "question" ? body.kind : "idea";
  const message = cleanText(body?.message, 1500);

  if (message.length < 3) return NextResponse.json({ error: "empty" }, { status: 422 });

  // не больше 5 сообщений в час от одного подростка
  if (!rateLimit(`feedback:${p.id}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  const { error } = await getSupabaseAdmin().from("teen_feedback").insert({
    participant_id: p.id,
    teen_id: p.teen_id,
    first_name: p.first_name,
    last_name: p.last_name,
    kind,
    message,
  });

  if (error) {
    console.error("teen feedback insert error:", error);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}