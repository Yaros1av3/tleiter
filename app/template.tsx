import "./motion.css";

import UiLayer from "@/components/UiLayer";

/*
 * template.tsx пересоздаётся при каждом переходе между страницами:
 * отсюда плавное появление страницы. Заставка, уведомления и окно
 * подтверждения подключаются здесь же, менять layout.tsx не нужно.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="pt-page">{children}</div>
      <UiLayer />
    </>
  );
}