import { NextResponse } from "next/server";
import webpush from "web-push";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getStaff } from "@/lib/bcStaff";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ICONS = ["star", "heart", "trophy", "flame", "shield", "crown", "sprout", "zap"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* Награды вручную: выдать и удалить. Выдавать может любой служитель, удалять — админ или тот, кто выдал. */
export async function POST(req: Request) {
  const staff = await getStaff(req);
  if (!staff) return NextResponse.json({ error: "auth" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.action) return NextResponse.json({ error: "bad" }, { status: 400 });

  const sb = getSupabaseAdmin();

  if (body.action === "give") {
    const pid = Number(body.participant_id);
    const titleRu = str(body.title_ru, 80);
    const titleDe = str(body.title_de, 80);

    if (!pid || (!titleRu && !titleDe)) return NextResponse.json({ error: "bad" }, { status: 400 });

    const { data: p } = await sb.from("bc_participants").select("id").eq("id", pid).maybeSingle();
    if (!p) return NextResponse.json({ error: "notfound" }, { status: 404 });

    let giverName: string | null = null;
    if (staff.memberId) {
      const { data: m } = await sb
        .from("team_members")
        .select("first_name, last_name")
        .eq("id", staff.memberId)
        .maybeSingle();
      if (m) giverName = `${m.first_name} ${m.last_name}`.trim();
    }

    const icon = ICONS.includes(String(body.icon)) ? String(body.icon) : "star";

    const { error } = await sb.from("teen_awards").insert({
      participant_id: pid,
      title_ru: titleRu || titleDe,
      title_de: titleDe || titleRu,
      note: str(body.note, 300) || null,
      icon,
      given_by: staff.userId,
      given_by_name: giverName,
    });

    if (error) {
      console.error("award give:", error.message);
      return NextResponse.json({ error: "db" }, { status: 500 });
    }

    /* push подростку: только если он включил уведомления в кабинете */
    try {
      const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      const priv = process.env.VAPID_PRIVATE_KEY;

      if (pub && priv) {
        webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:info@example.com", pub, priv);

        const { data: subs } = await sb
          .from("teen_push_subscriptions")
          .select("endpoint, p256dh, auth, lang")
          .eq("participant_id", pid);

        const expired: string[] = [];

        for (const sub of subs ?? []) {
          const ru = sub.lang === "ru";
          const title = ru ? "Новая награда" : "Neue Auszeichnung";
          const text = ru ? titleRu || titleDe : titleDe || titleRu;
          const bodyText = giverName
            ? ru
              ? `${text}. От: ${giverName}`
              : `${text}. Von: ${giverName}`
            : text;

          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              JSON.stringify({ title, body: bodyText, url: "/t", tag: "teen-award" }),
            );
          } catch (error) {
            const status = (error as { statusCode?: number })?.statusCode;
            if (status === 404 || status === 410) expired.push(sub.endpoint as string);
          }
        }

        if (expired.length) await sb.from("teen_push_subscriptions").delete().in("endpoint", expired);
      }
    } catch (error) {
      console.error("award push:", error);
    }

    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete") {
    const id = Number(body.id);
    const { data: award } = await sb.from("teen_awards").select("id, given_by").eq("id", id).maybeSingle();
    if (!award) return NextResponse.json({ error: "notfound" }, { status: 404 });

    if (!staff.isAdmin && award.given_by !== staff.userId) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const { error } = await sb.from("teen_awards").delete().eq("id", id);
    if (error) return NextResponse.json({ error: "db" }, { status: 500 });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "bad" }, { status: 400 });
}