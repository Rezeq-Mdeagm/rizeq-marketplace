---
name: weak-signal
description: Tests an app as if the phone had a bad connection, including the case where the server saves but the answer is lost, so people tap again. Use when something was saved, paid, booked or sent twice, before releasing a form that writes data, or when asked how an app behaves on a slow or broken network.
---

# Weak signal

Offline mode in a browser only shows the easy case. The dangerous one is this: the server did the work, the answer never arrived, and the person taps again.

Work on a local or test copy only. This creates duplicate data when the app has the bug.

## Run

```bash
node "${CLAUDE_SKILL_DIR}/scripts/weak-signal.mjs" http://localhost:3000
```

Keep it running in the background and open `http://localhost:8899`. If the browser talks to an API at another address, put the proxy in front of the **API** and point the app's API setting at the proxy.

By default the first write loses its answer and everything after it works. Change that with `--lose 1,3`, `--drop 1` (the request never arrives), `--delay 3000`, and `--match "^POST /api/payments"`.

## Four scenes

1. **Lost answer.** Save once, see the error, and save again the way an annoyed person would. Then count the rows in the database.
2. **Lost request.** The same with `--lose none --drop 1`. There must be one row in the end, not zero.
3. **Slow.** `--lose none --delay 4000`. Is there a sign that something is happening? What do five quick taps do?
4. **Lost answer, then refresh.** Does the screen show the truth after a reload?

Restart the proxy between scenes, because it counts from the start.

## What good looks like

- One intention gives one row, however often it is tapped
- The message says what is known: "We couldn't confirm the save. Trying again won't save it twice." Never "Failed" when nobody knows
- What the person typed is still there

## The usual repair

Make an id on the device when the form opens, and keep it for every retry. Send it with the save. Put a unique constraint on it in the database, and when the id already exists, return the first result as a success. A disabled button alone does not repair this, because a refresh or a second tab goes around it.

After the repair, run the four scenes again. Turn scene 1 into an automated test. Report the number of rows before and after.
