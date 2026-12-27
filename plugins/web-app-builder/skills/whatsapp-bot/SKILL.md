---
name: whatsapp-bot
description: Builds, tests and debugs bots on the WhatsApp Cloud API, including webhooks, buttons, lists and message limits. Use when working on a WhatsApp bot or webhook, when messages arrive twice, when Meta rejects a message, or when replies stop after a day.
---

# WhatsApp bot

Limits and rules below can change. Check Meta's Cloud API documentation when a message is rejected, and say if you could not check.

## Webhook

1. **GET** is the setup check. Compare `hub.verify_token` with your own value and return `hub.challenge` as plain text. Otherwise answer 403.
2. **POST** carries messages. Before reading it, compute HMAC-SHA256 of the **raw body** with the app secret and compare it with `X-Hub-Signature-256` in constant time. Parsing first and turning it back into text changes the bytes and breaks the check.
3. Save each message id under a unique key before you act. Meta repeats deliveries, and a repeat must not book twice.
4. Answer 200 quickly. If you answer with an error, the same message comes again, so do that only when a retry can help.
5. The same webhook also gets delivery reports (`statuses`) and message types you don't handle. Skip the first and answer the second politely.

## Message limits

| Part | Limit |
|---|---|
| Reply buttons | 3, each title up to 20 characters |
| List | 10 rows in total, title 24, description 72 |
| Button that opens the list | 20 characters |
| Free text | only within 24 hours of the person's last message |

- Count characters as `[...text].length` and shorten there, so an emoji is never cut in half.
- Up to three short choices become buttons, more become a list. If there are more than ten, make the last row "Later times" or "More".
- After 24 hours only an approved template can be sent. This also applies to messages to the owner. Plan reminders around it.

## Conversation

- Put the whole choice in the button id, such as `t:2:2026-12-24:600`, so an old button still makes sense. Then check it on the server as if a stranger typed it.
- Recognize the language from the letters, remember it per chat, and let people switch.
- Accept typed words as well as buttons, in every supported language.
- Always offer a person. When someone asks for one, tell the owner and stop guessing.
- If you don't understand, show the menu once. Don't repeat the same question forever.

## Secrets

The access token, app secret and verify token come from environment variables. Commit an `.env.example` with empty values. Never log tokens or whole messages, because they hold names and phone numbers.

## Test without WhatsApp

Write the bot as a function that takes its settings and clock, `makeBot(env, now)`. A test can then replace `fetch` with a fake WhatsApp and a fake database. Let the fake refuse what the real one refuses: a title that is too long, an eleventh row, duplicate ids. Cover a wrong signature, a repeated message, every language, two people taking the same slot, and a button id that someone made up.

Say clearly whether the bot has been tried with a real number or only with the fake one.
