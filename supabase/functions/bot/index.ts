// Обработчик команд бота (webhook). Telegram вызывает эту функцию при каждом
// апдейте (например, когда пользователь нажимает /start). Отвечаем 200 быстро,
// а исходящие сообщения шлём через Bot API.
//
// Настройка: см. README.md рядом с этим файлом.

/** Приветственное сообщение №1 — прикладывается inline-кнопка «Открыть рецепты». */
const MSG_START =
  'Приветствую, я бот - Хранитель рецептов! Чтобы начать пользоваться - нажми Открыть рецепты (Open)';

/** Приветственное сообщение №2 — для первого члена семьи (каждый пункт с новой строки). */
const MSG_FIRST = [
  'Если вы первый человек в семье, кто пользуется этим приложением, то после входа в приложение:',
  '1. Нажмите Создать семью',
  '2. Введите фамилию семьи, например "Ивановых", чтобы получилось "Семья Ивановых"',
  '3. Нажмите Создать семью и начать',
].join('\n');

/** Приветственное сообщение №3 — для вступления в существующую семью по коду. */
const MSG_JOIN = [
  'Если у вас уже есть родственник, который создал в приложении вашу семью, то:',
  '1. Попросите его скопировать и прислать код семьи (кликнув на главном экране по "Семья Ивановых", далее скопировать код, кликнув по нему)',
  '2. Нажмите Войти по коду',
  '3. Вставьте код семьи в поле Код-приглашение',
  '4. Нажмите Присоединиться',
].join('\n');

/** Отправить одно сообщение через Bot API. */
async function sendMessage(
  token: string,
  chatId: number,
  text: string,
  webAppUrl?: string,
): Promise<void> {
  const body: Record<string, unknown> = { chat_id: chatId, text };
  // Если задан URL мини-аппа — добавляем кнопку «Открыть рецепты».
  if (webAppUrl) {
    body.reply_markup = {
      inline_keyboard: [
        [{ text: 'Открыть рецепты', web_app: { url: webAppUrl } }],
      ],
    };
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error('sendMessage failed', res.status, await res.text());
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'GET') {
    // Простой healthcheck (webhook-у Telegram нужен только POST).
    return new Response('ok');
  }
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 });
  }

  const token = Deno.env.get('BOT_TOKEN');
  if (!token) {
    console.error('BOT_TOKEN not configured');
    return new Response('BOT_TOKEN not configured', { status: 500 });
  }

  let update: { message?: { chat?: { id?: number }; text?: string } };
  try {
    update = await req.json();
  } catch {
    return new Response('bad json', { status: 400 });
  }

  const chatId = update?.message?.chat?.id;
  const text = update?.message?.text;
  // Обрабатываем только команду /start (в т.ч. /start@ИмяБота).
  if (!chatId || typeof text !== 'string' || !text.startsWith('/start')) {
    return new Response('ok');
  }

  const appUrl = Deno.env.get('MINI_APP_URL');

  await sendMessage(token, chatId, MSG_START, appUrl);
  await sendMessage(token, chatId, MSG_FIRST);
  await sendMessage(token, chatId, MSG_JOIN);

  return new Response('ok');
});