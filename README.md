# Rizeq's marketplace

A plugin marketplace for [Claude Code](https://code.claude.com/docs/en/overview) with the skills and agents I need in my own projects: web apps in Hebrew and Arabic, WhatsApp bots, browser games, testing, and getting a repository ready for visitors.

It has 5 plugins with 15 skills, 7 agents, 1 hook and 7 scripts. The scripts have no dependencies, except for the frame probe, which uses your project's Playwright.

![The commit guard stops a commit that contains an environment file and an AWS key, and the migration checker finds a table without row level security](docs/images/checks.png)

## Install

In Claude Code:

```
/plugin marketplace add Rezeq-Mdeagm/rizeq-marketplace
/plugin install web-app-builder@rizeq-marketplace
```

Replace `web-app-builder` with any plugin below. The scripts need Node.js 20 or newer.

## Plugins

### web-app-builder

| | |
|---|---|
| `multilingual-ui` | Hebrew, Arabic, Russian and English: layout, plurals, and input such as `10,5` and `٥٠`. Comes with [tested helpers](plugins/web-app-builder/skills/multilingual-ui/scripts/text.mjs) |
| `booking-flow` | Appointments and seats that two people can't take at once |
| `whatsapp-bot` | Webhook checks, repeated messages, button and list limits, the 24-hour rule |
| `supabase-safety` | Access rules that hold when someone skips the app. Comes with a [migration checker](plugins/web-app-builder/skills/supabase-safety/scripts/check-migrations.mjs) |
| `release-check` | A yes or no before going live. Runs only when you type it |
| `security-reviewer` agent | Asks what a stranger, a customer and an employee could each do |

### code-quality

| | |
|---|---|
| `code-reviewer` agent | Reports only bugs it can explain with a real input |
| `bug-hunter` agent | Uses the running app and reports what it can reproduce |
| `playwright-author` agent | Writes tests, then breaks the feature to prove they fail |
| `pipeline-analyst` agent | Finds the first real error in a Jenkins or GitHub Actions failure |
| `commit-and-pr` | Clean commits and pull requests that are quick to review |
| Commit guard hook | [Stops commits](plugins/code-quality/scripts/commit-guard.mjs) that contain keys, `.env` files or build output |

### browser-game-dev

| | |
|---|---|
| `game-architecture` | Rules that run without graphics, so they can be tested and moved to a server |
| `game-performance` | Measure first, then fix. Comes with a [frame probe](plugins/browser-game-dev/skills/game-performance/scripts/frame-probe.mjs) |
| `playtester` agent | Plays on desktop and phone sizes and checks balance with simulated matches |

### repo-showcase

| | |
|---|---|
| `showcase-readme` | READMEs that say what is true. Comes with a [repository checker](plugins/repo-showcase/skills/showcase-readme/scripts/check-repo.mjs) |
| `recruiter-review` agent | Reads a repository like a recruiter, then like the engineer who interviews you |

### idea-lab

| | |
|---|---|
| `weak-signal` | The server saves, the answer gets lost, and the person taps again. Comes with a [proxy](plugins/idea-lab/skills/weak-signal/scripts/weak-signal.mjs) that makes it happen on purpose |
| `code-detective` | Finds out why a strange line exists before anyone deletes it. Comes with a [history reader](plugins/idea-lab/skills/code-detective/scripts/hotspots.mjs) |
| `never-again` | Turns a fixed bug into a test, a guard and one short rule |
| `people-panel` | Four invented people, four phones, four languages: where does each one give up? |
| `interview-me` | A practice interview about your own code, one question at a time |
| `game-jam` | One word in, one tiny finished game out |

## How it is built

- **Scripts for facts, skills for judgment.** Whether a table has row level security is a question for a script, which gives the same answer every time. Whether a rule is the right one is a question for the model.
- **Agents that only need to look have no tools for editing files.** The code reviewer, security reviewer, pipeline analyst and recruiter can read and run commands, and are told not to change anything.
- **The guard never repeats a secret.** It names the file and the kind of key. If it can't run, it lets the commit through.
- **Reports must say what was not tested.** A clean report that hides a gap is worse than a short one.

Where the rules come from:

| Skill | Project |
|---|---|
| `whatsapp-bot`, `booking-flow`, `multilingual-ui` | [whatsapp-booking-bot](https://github.com/Rezeq-Mdeagm/whatsapp-booking-bot) |
| `game-architecture` | [ultimate-football-27](https://github.com/Rezeq-Mdeagm/ultimate-football-27), [market-street-fps](https://github.com/Rezeq-Mdeagm/market-street-fps) |
| `game-performance` | [island-survival](https://github.com/Rezeq-Mdeagm/island-survival) |
| `supabase-safety` | [boxwood-chess](https://github.com/Rezeq-Mdeagm/boxwood-chess) |

## Test

```bash
npm test                            # the scripts
claude plugin validate --strict .   # the marketplace file
```

Both also run on GitHub for every push, along with a check of each plugin.

## Known limits

- The tests cover the scripts. How well the skills and agents steer Claude has not been measured yet.
- The commit guard knows common key formats, not every secret. It checks commits that Claude makes, not the ones you type in your own terminal.
- The migration checker reads SQL as text and can miss rules that are created by dynamic SQL.
- WhatsApp and Supabase change their limits. The skills say so, and ask Claude to check the current documentation when something is refused.

## License

[MIT](LICENSE)
