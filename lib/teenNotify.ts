import "server-only";

import webpush from "web-push";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

type Texts = { title: string; body: string };

/*
 * Push подросткам, которые включили уведомления в кабинете.
 * participantId = конкретный подросток, иначе все подписанные.
 * Текст выбирается по языку подписки.
 */
export async function pushToTeens(
  participantId: number | null,
  texts: { ru: Texts; de: Texts },
  tag: string,
): Promise<number> {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return 0;

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:info@example.com", pub, priv);

  const sb = getSupabaseAdmin();
  let query = sb.from("teen_push_subscriptions").select("endpoint, p256dh, auth, lang");
  if (participantId != null) query = query.eq("participant_id", participantId);

  const { data: subs } = await query;
  const expired: string[] = [];
  let sent = 0;

  for (const sub of subs ?? []) {
    const t = sub.lang === "ru" ? texts.ru : texts.de;
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: t.title, body: t.body, url: "/t", tag }),
      );
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) expired.push(sub.endpoint as string);
      else console.error("teen push error:", error);
    }
  }

  if (expired.length) await sb.from("teen_push_subscriptions").delete().in("endpoint", expired);
  return sent;
}