/*
 * Когда урок считается начавшимся (можно и нужно отмечать, кто был).
 * Урок идёт после богослужения, поэтому берём время служения + 60 минут.
 * Чтобы сдвинуть, поменяйте LESSON_OFFSET_MIN.
 */
export const LESSON_OFFSET_MIN = 60;

export function berlinNowHm() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

function toMinutes(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function lessonStarted(date: string, service: string, today: string, nowHm = berlinNowHm()) {
  if (date < today) return true;
  if (date > today) return false;
  return toMinutes(nowHm) >= toMinutes(service.slice(0, 5)) + LESSON_OFFSET_MIN;
}