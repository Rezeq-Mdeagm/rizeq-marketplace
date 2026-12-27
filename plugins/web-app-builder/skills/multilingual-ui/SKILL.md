---
name: multilingual-ui
description: Builds and checks interfaces and input handling for Hebrew, Arabic, Russian and English. Use when adding a language, right-to-left layout, translations, amount or phone fields, name search, or dates, and when text looks reversed, an amount is saved wrong, or a search misses a name.
---

# Multilingual interfaces

Most bugs here never show up in English. Test with the inputs below, not only with translated labels.

## Input

`${CLAUDE_SKILL_DIR}/scripts/text.mjs` has tested helpers. Copy it into the project and use it at every place that reads typed text, including the server.

| Typed | Without care | Helper |
|---|---|---|
| `10,5` on a phone keypad that has no dot | saved as 105 | `parseAmount` returns 1050 minor units |
| `٥٠` | rejected as not a number | `parseAmount`, `latinDigits` |
| `1.234` | guessed as 1.23 or 1234 | `parseAmount` returns null, so ask |
| `احمد` when the record says `أحمد` | not found, then added twice | compare `searchKey(a)` with `searchKey(b)` |
| `050…`, `+972 (0)50…`, `٠٥٠…` | broken WhatsApp link | `whatsappNumber` |
| only spaces as a name | saved as an empty name | trim, then require text, in the database too |

- Store money as whole minor units. Never as a floating-point number.
- Store what the person typed. Use `searchKey` only for comparing, never for display.
- Two people can share a name. Offer the existing person with a second detail, such as the phone number, instead of refusing.

## Layout

- Set `lang` and `dir` on `<html>`. Use logical CSS (`margin-inline-start`, `inset-inline-end`, `text-align: start`), so one stylesheet serves both directions.
- Mirror arrows, progress and slide-in panels. Do not mirror logos, media controls, clocks, charts of numbers or a chessboard.
- Put every email, phone number, code and Latin name inside `<bdi>`, or use `isolate()` where only plain text is possible, such as a message. Otherwise `-` and `@` jump to the wrong end of the line.
- Phone and amount fields stay `dir="ltr"`, aligned to the start of the page's own direction.
- Russian is often about a third longer than English. Let labels wrap, and check buttons at 360 pixels wide.

## Words, dates and numbers

- Write plurals with `Intl.PluralRules`. Arabic has six forms, Russian needs several, and "1 debts" is wrong in English too.
- Format with `Intl.DateTimeFormat` and `Intl.NumberFormat`. In Arabic, choose the digits on purpose: `ar-u-nu-latn` gives 0-9.
- "Today" belongs to the business's time zone, not to the server and not to UTC. Between midnight and 3 in the morning in Israel, UTC is still on yesterday.
- Never show a raw database error. Give every error a sentence in each language.
- Ask a native speaker to read new Arabic, Hebrew or Russian text, and say which texts nobody has checked yet.

## Before you finish

Open each changed screen in one right-to-left language and one left-to-right language, at 390 pixels and at desktop width. Look for text over text, cut-off amounts and sideways scrolling. Then type each input from the table. Report what you opened and what you could not check.
