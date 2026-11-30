import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getCampManager } from "@/lib/campsServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Ссылки-приглашения и гости лагеря: только админ или служитель с правом «T-Camp» */
const FAR = () => new Date(Date.now() + 10 * 365 * 86400000).toISOString();

/* Одна постоянная ссылка на лагерь + список тех, кто уже вошёл */
export async function GET(req: Request) {
  const staff = await getCampManager(req);
  if (!staff) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const campId = Number(new URL(req.url).searchParams.get("camp_id"));
  if (!campId) return NextResponse.json({ error: "bad" }, { status: 400 });
  const sb = getSupabaseAdmin();

  let { data: invite } = await sb
    .from("camp_invites")
    .select("id, code, revoked, expires_at")
    .eq("camp_id", campId)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!invite) {
    const created = await sb
      .from("camp_invites")
      .insert({ camp_id: campId, code: randomBytes(9).toString("base64url"), expires_at: FAR(), created_by: staff.userId })
      .select("id, code, revoked, expires_at")
      .single();
    invite = created.data;
  }
  if (!invite) return NextResponse.json({ error: "db" }, { status: 500 });

  const { data: access } = await sb.from("camp_access").select("user_id, created_at").eq("camp_id", campId);
  const ids = (access ?? []).map((a) => a.user_id as string);
  const { data: profiles } = ids.length
    ? await sb.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  return NextResponse.json({
    code: invite.code,
    active: !invite.revoked && new Date(invite.expires_at as string).getTime() > Date.now(),
    guests: (access ?? []).map((a) => ({
      user_id: a.user_id,
      name: names.get(a.user_id as string) || "—",
      created_at: a.created_at,
    })),
  });
}

export async function POST(req: Request) {
  if (!(await getCampManager(req))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "bad" }, { status: 400 });
  const sb = getSupabaseAdmin();

  /* закрыть ссылку или открыть снова */
  if (body.action === "set_active") {
    const campId = Number(body.camp_id);
    if (!campId) return NextResponse.json({ error: "bad" }, { status: 400 });
    const active = body.active === true;
    const { error } = await sb
      .from("camp_invites")
      .update(active ? { revoked: false, expires_at: FAR() } : { revoked: true })
      .eq("camp_id", campId);
    return error ? NextResponse.json({ error: "db" }, { status: 500 }) : NextResponse.json({ ok: true });
  }

  if (body.action === "remove_guest") {
    const { error } = await sb
      .from("camp_access")
      .delete()
      .eq("camp_id", Number(body.camp_id))
      .eq("user_id", String(body.user_id));
    return error ? NextResponse.json({ error: "db" }, { status: 500 }) : NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "bad" }, { status: 400 });
}