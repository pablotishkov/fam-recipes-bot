# bot — обработчик команд бота (webhook)

Supabase Edge Function, которую Telegram вызывает при апдейтах бота (например,
когда пользователь нажимает `/start`). Отправляет три приветственных сообщения.

## Зачем

Бот без вебхука не знает о командах пользователя. Эта функция служит endpoint'ом,
который Telegram дёргает при каждом апдейте (`/start` и т.п.), и шлёт сообщения
через Bot API.

## Настройка

1. Задеплойте функцию (без JWT — её вызывает Telegram, а не приложение):

   ```bash
   cd supabase
   supabase functions deploy bot --no-verify-jwt
   ```

2. Задайте секреты:

   ```bash
   supabase secrets set BOT_TOKEN=<токен_бота>          # от @BotFather
   supabase secrets set MINI_APP_URL=<url_мини-аппа>    # напр. https://<ваш-frontend>.onrender.com
   ```

   `MINI_APP_URL` — URL развёрнутого фронтенда. Нужен для inline-кнопки
   «Открыть рецепты» на первом сообщении. Если не задан — кнопки не будет,
   придёт только текст.

3. Укажите Telegram, куда слать апдейты (URL функции):

   ```bash
   curl "https://api.telegram.org/bot$BOT_TOKEN/setWebhook?url=https://<ref>.supabase.co/functions/v1/bot"
   ```

   Ответ должен быть `{"ok":true,...}`. Проверить:
   `curl "https://api.telegram.org/bot$BOT_TOKEN/getWebhookInfo"`.

## Локальный запуск

```bash
supabase functions serve bot --env-file .env.local
```

Локально задайте `BOT_TOKEN` и `MINI_APP_URL` в `.env.local`.

## Примечания

- Обрабатывается только команда `/start`; прочие апдейты игнорируются.
- Тексты трёх сообщений — в `index.ts` (`MSG_START`, `MSG_FIRST`, `MSG_JOIN`).
- Функция быстро отвечает `200`, чтобы Telegram не повторял доставку апдейта.