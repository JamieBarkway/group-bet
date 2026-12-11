This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Telegram notifications

Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the deployment environment.
For local development, put them in `.env.local` (not `env.local`) and restart
the server. Never commit tokens. The standalone `send-season-summary.js` script
also requires these variables in its process environment.

To replace a bot:

1. Revoke any exposed token with Telegram's [@BotFather](https://t.me/BotFather)
   and generate a new token. Keep it private.
2. Add the new bot to the group and send a message such as
   `/start@YourBotUsername` in the group. Grant any group permissions it needs
   to send messages.
3. If you need the group chat ID, call Telegram's `getUpdates` method with the
   new token and find the group's `message.chat.id` in the response. Group IDs
   are negative. Keep the token and response private; `getUpdates` does not
   work while a webhook is configured.
4. Update both variables in Vercel for the appropriate environment and redeploy.
   Update `.env.local` separately for local development. Remove the old bot
   from the group if it is no longer needed.

For step 3, you can run this in PowerShell; it prompts for the token without
displaying it and prints group IDs and titles:

```powershell
$token = [System.Net.NetworkCredential]::new('', (Read-Host 'Bot token' -AsSecureString)).Password
$updates = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/getUpdates"
$updates.result | ForEach-Object {
  if ($_.message.chat.type -in @('group', 'supergroup')) {
    $_.message.chat | Select-Object id, title
  }
}
```

Do not use `getUpdates` if another application is already polling this bot,
as concurrent polling can interfere with it.

Prediction and result notifications are triggered by their respective actions.
Worst Pick reminders are sent only when their scheduled time and voting
conditions are met; see Vercel function logs for errors.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
