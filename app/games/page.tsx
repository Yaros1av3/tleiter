"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";

/* Игры теперь живут во вкладке «Игры» в кабинете подростков */
export default function GamesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/rsvp?tab=games");
  }, [router]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf8f3]">
      <Loader2 className="animate-spin text-[#1b2431]" />
    </main>
  );
}