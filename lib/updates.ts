/*
 * История обновлений для служителей (окошко «Что нового» на главной + push-уведомление).
 *
 * Как добавить новое обновление: допиши новую запись В НАЧАЛО списка.
 * id должен быть больше предыдущего (дата, а если в один день два обновления — добавь букву: "2026-11-12b").
 * Окошко само покажет её каждому служителю один раз.
 * push: true — всем служителям, у кого включены уведомления, придёт push (его отправит ежедневный cron).
 */

export type UpdateItem = {
  title: { ru: string; de: string };
  text: { ru: string; de: string };
  soon?: boolean; // «в разработке»
};

export type UpdateEntry = {
  id: string;
  date: string; // ГГГГ-ММ-ДД
  push?: boolean;
  title: { ru: string; de: string };
  pushBody: { ru: string; de: string };
  items: UpdateItem[];
};

export const UPDATES: UpdateEntry[] = [
  {
    id: "2026-12-08",
    date: "2026-12-08",
    push: true,
    title: {
      ru: "Кабинет подростков: отметки, причины, протоколы",
      de: "Teens-Cabinet: Anwesenheit, Gründe, Protokolle",
    },
    pushBody: {
      ru: "Страница подростков и кабинет теперь вместе, а служитель получает сигнал отметить, кто был. Загляни.",
      de: "Teens-Seite und Cabinet sind jetzt vereint, und Mitarbeiter bekommen ein Signal zur Anwesenheit. Schau rein.",
    },
    items: [
      {
        title: { ru: "Важно: отмечайте, кто был", de: "Wichtig: Anwesenheit markieren" },
        text: {
          ru: "Подростки начали пользоваться приложением и нажимают «Я буду» на урок. Но серия посещений и награды засчитываются только после подтверждения лидером. Во время или после урока откройте «Кабинет подростков», найдите урок и отметьте тех, кто действительно пришёл. Без этой отметки у подростка серия не растёт. Пожалуйста, не забывайте это делать: за серию посещений ребята со временем получат награды.",
          de: "Die Teens nutzen jetzt die App und tippen „Ich komme“ für den Unterricht. Serie und Belohnungen zählen aber erst, wenn ein Leiter die Anwesenheit bestätigt. Öffne während oder nach dem Unterricht das „Teens-Cabinet“, such den Unterricht und markiere alle, die wirklich da waren. Ohne diese Markierung wächst die Serie nicht. Bitte nicht vergessen: Für ihre Serie bekommen die Teens mit der Zeit Belohnungen.",
        },
      },
      {
        title: { ru: "Одна страница «Кабинет подростков»", de: "Eine Seite „Teens-Cabinet“" },
        text: {
          ru: "Уроки, подростки и то, что видят подростки, теперь в одном месте. Отмечайте, кто был на уроке, одним касанием. Если никого не было, нажмите «Никто не пришёл». В списке видны только подростки нужного служения (10:00 или 12:30).",
          de: "Unterrichte, Teens und die Teens-Ansicht sind jetzt an einem Ort. Anwesenheit mit einem Tipp markieren. Wenn niemand da war, „Niemand war da“ wählen. Es erscheinen nur Teens des jeweiligen Gottesdienstes (10:00 oder 12:30).",
        },
      },
      {
        title: { ru: "Сигнал, если не отмечено", de: "Signal bei fehlender Anwesenheit" },
        text: {
          ru: "Если ты служишь на уроке и никого не отметил, на главной появится красная плашка, а на «Ещё» красная точка. Также придёт push.",
          de: "Wenn du im Unterricht dienst und niemand markiert ist, erscheint auf der Startseite ein rotes Banner und bei „Mehr“ ein roter Punkt. Dazu kommt eine Push-Nachricht.",
        },
      },
      {
        title: { ru: "Причины и серия подростков", de: "Gründe und Serie der Teens" },
        text: {
          ru: "Подросток может написать причину, почему не смог прийти. Если причина уважительная и ты это подтвердил, серия сохраняется. События вместо урока серию не сбивают.",
          de: "Teens können schreiben, warum sie nicht kommen konnten. Ist der Grund gültig und du bestätigst es, bleibt die Serie erhalten. Termine statt Unterricht unterbrechen die Serie nicht.",
        },
      },
      {
        title: { ru: "T-Camp: протоколы и просмотр файлов", de: "T-Camp: Protokolle und Dateivorschau" },
        text: {
          ru: "В лагере появилась вкладка «Протоколы» для записей встреч: что обсудили, к чему пришли, кто что делает. Материалы лагеря (фото, PDF, документы, таблицы) теперь открываются прямо в приложении.",
          de: "Im Camp gibt es den Reiter „Protokolle“ für Besprechungen: was besprochen wurde, was beschlossen ist, wer was macht. Camp-Materialien (Fotos, PDF, Dokumente, Tabellen) lassen sich jetzt direkt in der App öffnen.",
        },
      },
    ],
  },
];