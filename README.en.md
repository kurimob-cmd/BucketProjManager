# BucketProjManager

[![CI](https://github.com/kurimob-cmd/BucketProjManager/actions/workflows/ci.yml/badge.svg)](https://github.com/kurimob-cmd/BucketProjManager/actions/workflows/ci.yml)

[日本語](README.md) | English

A prototype of the bucket-style project management tool.

A team project management tool where work is managed in units of 1 day = 1 bucket (6 hours, with administrative time subtracted in advance). All estimates and actuals are recorded in 0.5-bucket steps.

## Article series: bucket-style project management (Zenn, in Japanese)

The thinking behind this tool is explained in an eight-part Zenn article series (in Japanese), also collected as a free book.

- 📖 Free book: [Project management with 1 day = 1 bucket](https://zenn.dev/kuri_cmd/books/688417f020e95f)
- Part 1: [Why I stopped estimating in hours — project management with 1 day = 1 bucket](https://zenn.dev/kuri_cmd/articles/ddc18aceba194b)
- Part 2: [The seven things we decided *not* to do in project management](https://zenn.dev/kuri_cmd/articles/92bce3e131c7c8)
- Part 3: [Why newcomers can't estimate — moving between the abstract and the concrete](https://zenn.dev/kuri_cmd/articles/17a99896a29f32)
- Part 4: [A mechanism for saying "this can't be estimated" — managing uncertain work by budget](https://zenn.dev/kuri_cmd/articles/9098eaa9b4a0b1)
- Part 5: [Not carrying unfinished work over](https://zenn.dev/kuri_cmd/articles/48d772ad3b160d)
- Part 6: [Why "90% done" is the most dangerous status — computing EVM in buckets](https://zenn.dev/kuri_cmd/articles/a5d84c8106c2ce)
- Part 7: ["Isn't this too rough?" "Isn't EVM outdated?" — answering every question about the bucket method](https://zenn.dev/kuri_cmd/articles/771e090e9937b1)
- Part 8: [What is happening in an SPI 0.82 project? Reading the bucket method through demo data](https://zenn.dev/kuri_cmd/articles/15249c56ce046f)

The series is also being reposted on Qiita (in Japanese): https://qiita.com/kuri-cmd

## How it works

- **Tasks**: Split to at most 1 bucket each. Three values are recorded and compared: the pre-estimate (by the leader), the re-estimate just before starting (by the member), and the actual. Work volume and difficulty are kept as separate fields from the bucket estimate. A task can carry optional "completion criteria" (what must hold for it to count as done).
- **Packs**: Containers organized by deliverable. The leader first sets a total-bucket "frame" and a due date; the tasks inside are broken down jointly by the leader and members. If the sum of the contents exceeds the frame, it is shown as a signal. Packs can also have predecessor relations (one starts after another finishes). Frame changes are kept as history, and changing a frame requires a reason kind (scope growth / estimate overrun / other) plus a comment — separating "the deliverable itself grew" from "the same scope costs more than estimated", so why the baseline moved stays traceable. A pack can also carry an optional "category" (e.g. Detailed Design Documents): the pack screen groups packs by category with summaries, and the project screen aggregates EVM by category (the category itself has no frame, due date, or gate semantics). A pack can also carry optional "acceptance criteria" (what must hold for the deliverable to count as done).
- **Uncertain work**: Not estimated; budget-capped instead (maximum 3 buckets). It is kept out of the EVM progress calculation (LOE) and only its budget consumption is tracked. When the budget runs out it is never extended automatically — you choose to graduate, extend, or quit (the tool only provides the trigger; the conditions are the team's, with guideposts shown as examples: "enough material to decide", "reproduction conditions are known", "it can now be split into tasks of 1 bucket or less"). Graduating leaves a one-line finding and converts the work into a regular task (the LOE item and the converted task stay linked), and the remaining budget is recorded as handed back. Extending adds budget and stays in the history — who added how much, and when (extending is the leader's call). Quitting is recorded as finished, with an optional one-line finding.
- **Pull-based operation**: The leader prepares tasks in a pool, and members pull them into their own "1 bucket per day" container and proceed autonomously. Each person has a single bucket shared across all projects. A task that does not finish is closed for that day, and the remainder is cut as a new linked follow-up task.
- **No pack restriction on pulling**: Members can pull any task regardless of pack. Early starts are normal work, not exceptions, so the pullable range is not restricted per pack. Pulling is reversible (a task can be returned to the pool), who pulled what and when is recorded, and a day's container can hold at most 1 bucket — the constraint is concentrated there. Adding new work, on the other hand, is guarded by approval.
- **Waiting**: A task can be marked as waiting (on whom — review / customer / other team, free text — plus the start date). Waiting consumes no bucket; the wait length is shown and alerted after 3 days. Waiting tasks and tasks whose predecessor is unfinished cannot be pulled.
- **Interruptions**: Recorded after the fact with actuals only, no estimate. Excluded from EVM; the monthly interruption rate (interruption actuals / total actuals) is shown instead. An interrupted task is closed for the day and re-cut as before.
- **Due-date forecast**: Each pack shows a forecast landing date — remaining buckets (unfinished tasks at re-estimate / initial estimate, plus the unbroken part of the frame) divided by the team's daily capacity (the sum of all members' daily capacities, honoring exception days of 0 / 0.5 and non-working days) — with the difference to the due date shown in red when negative. The calculation basis (remaining breakdown, headcount, working days) is shown alongside. It assumes the whole team's capacity goes to this pack, so it is an optimistic bound that does not deduct competing packs.
- **Rework**: Work that comes back after completion (review bounce, a defect found later, ...) is recorded against the original task with just the reason and the actuals. By the same judgment as interruptions and LOE it is excluded from EVM (the original task already earned its EV under the 0/100 rule; folding bounce cost into AC would rewrite CPI with cost the estimate never covered, mixing estimate accuracy with the quality of the definition of done). Instead, the rework rate (rework actuals / total actuals, the total including the rework itself) is shown per project and per pack.
- **Skill tags**: Tasks can carry required skills and members held skills, as free-form tags (multiple). They are entered on task creation/edit, approval requests (including resubmission), and member creation/edit, and carry onto the task when a request is approved. The pool orders tasks matching your skills first (full match, then partial, then no skill required, then unmatched), but pulling is never restricted.
- **Pool order**: Pullable tasks first, then skill match, least pack slack and longest stagnation (choice stays free). Stagnation over 3 days is highlighted.
- **Approval workflow**: Adding a new task requires leader approval. Request and decision comments and their history are kept, and a rejected request can be revised and resubmitted. The days a request has been awaiting approval (from the current round's submission) are shown, turning red and raising an alert after 3 days.
- **EVM**: BAC / PV / EV / AC / SPI / CPI are computed in bucket units. EV counts the pre-estimates of completed tasks under the 0/100 rule (100% when done, 0 until then).
- **Lightning line**: A Gantt-style progress line shown at two levels: per pack and for the whole project. Against a chosen reference date, you can see what is ahead and what is behind.
- **Alerts instead of retrospectives**: There are no regular retrospectives; alerts flag only items whose deviation *trend* keeps growing.
- **How numbers are shown**: Project status (pack progress, EVM, lightning lines) is visible to all members. An individual's estimation accuracy is visible only to that person and the leaders, intended for spotting future leader candidates rather than negative evaluation (no ranking display).
- **Display language**: The toggle at the top of the screen switches between Japanese and English (the choice is stored in the browser). Server error messages are also returned in the selected language.

## Screens

- Leader: Pack management / Approvals / Lightning line / Week view (how full everyone's week is) / Project management (including EVM) / Members / Calendar / My Bucket (leaders can also take on tasks themselves)
- Member: Bucket management (with a week strip for pulling into any day of the current week; pulling from the pool, re-estimating, entering actuals) + read-only project status

## Screenshots

The app with the sample data loaded (`bun run seed:demo`).

### Project management: EVM and the lightning line

<img src="docs/screenshots/project.png" width="800" alt="Project management screen, showing EVM (BAC 31.5 / SPI 0.82 / CPI 0.90) and the project-wide lightning line">

### Pack management: pre-estimate, re-estimate, and actual side by side

<img src="docs/screenshots/packs.png" width="800" alt="Pack management screen. Each task shows its pre-estimate, re-estimate, and actual">

### Member's bucket management: today's bucket and pulling from the pool

<img src="docs/screenshots/member.png" width="800" alt="Member's bucket management screen, showing today's bucket, the uncertain-work budget, and the list for pulling from the pool">

## Getting started

Bun is required.

```sh
bun install
bun run build   # build the client into client/dist
bun run start   # serves at http://localhost:3000
```

With Docker:

```sh
docker compose up --build   # serves at http://localhost:3000
```

Data is stored in a SQLite file (default: `./data/app.db`, changeable via the `DATABASE_PATH` environment variable). The port can be changed with the `PORT` environment variable (default: 3000). Migrations under `drizzle/` are applied automatically at startup.

## Sample data

A tool for loading sample data into an empty database is included. Use it to see how each screen looks and behaves right after starting.

```sh
bun run seed:demo
```

It loads a fictional project, "EC Site Renewal" (4 packs linked by predecessor relations, 4 members, 36 tasks, 1 uncertain work item). Completed, in-progress, and pooled tasks are mixed in, so EVM (SPI 0.82 / CPI 0.90), the lightning line, and trend alerts are all populated. Dates are generated relative to the day you run it, so it always looks like a project in flight.

If the database already contains a project, the seed aborts to prevent accidental loading. Add `--force` only when you want to delete all existing data and load fresh.

```sh
bun run seed:demo -- --force   # delete all existing data, then load
```

## Authentication

Login is password authentication tied to members (people). No email addresses or external identity providers.

- On the login screen you pick a member and enter a password. The logged-in person is the viewpoint of the app: leaders get the leader screens, members get their own bucket screen (you cannot see other people's buckets).
- Passwords are stored hashed, never in plain text. **Initial passwords are set by the leader for each member on the Members screen** (the same operation sets and resets. If someone forgets their password, the leader resets it).
- After logging in, you can change your own password from "Change password" in the header (your current password is required. Leader resets remain available too).
- Only while no member has a password yet, the app opens without login in an initial-setup mode (so you can create the first project, members, and passwords). As soon as one member has a password, that window closes.
- In the sample data (`bun run seed:demo`), every member's password is **demo**.
- Sessions are managed on the server; the browser only holds an httpOnly cookie (`bpm_session`, SameSite=Lax, 7-day lifetime).
- Passwords and cookies are not protected over unencrypted connections. **In production, always run it behind HTTPS.**

## Data export / import

From "Export / import data" on the Project screen, the leader can export all data to a JSON file (for backup). The export contains neither passwords (hashes) nor sessions.

The exported file can be imported on the same screen. JSON exported by older versions (missing newer fields or tables) also imports, with the missing parts treated as empty. Import replaces all current data, and the session of the person who ran the import is also invalidated. Because passwords are not in the export, after a restore every member is back to having no password set (initial-setup mode opens, so the leader can set them again on the Members screen).

## Tech stack

- Client: TypeScript / React 19 / Tailwind CSS 4 / Recharts (bundled with Bun.build + bun-plugin-tailwind)
- Server & DB: Bun (Bun.serve) / Drizzle ORM / SQLite (bun:sqlite)
- Client–server communication is JSON RPC over `POST /actions` (action name + arguments validated with zod). Login uses `/auth/*`, and data export/import use the dedicated `/export` and `/import` endpoints.

## Status

This is a prototype built while discussing the design. Its purpose is to validate the method itself (buckets, packs, two-stage estimation, pull-based operation, EVM in bucket units). This is the standalone edition, which builds and runs on its own in a typical environment.

Licensed under the MIT License (see `LICENSE`).
