# SnapSense

Snap a photo of anything and watch an AI guess what it is. Then try to stump it.

SnapSense teaches kids aged 10 to 14 that AI guesses from patterns, tells you how sure it is, and can still be wrong. It's free, runs on any phone or Chromebook, needs no sign-up and never saves a photo. It was built for the AWS Amplify Your Ideas hackathon and for outreach tables such as UK E-Day.

## How it works

```mermaid
flowchart LR
  phone[Phone or Snap station<br/>shrinks the photo and<br/>drops hidden details] -->|one JPEG| route[Server route<br/>on Amplify Gen 3]
  route -->|1. Is it okay?| mod[Rekognition<br/>DetectModerationLabels]
  route -->|2. What is in it?| labels[Rekognition<br/>DetectLabels]
  route -->|3. What is your guess?| model[Claude Haiku 4.5<br/>on Amazon Bedrock]
  route -->|totals only| db[(Amplify Postgres)]
  route -->|each step as it happens| phone
```

- **`src/`** has the pages. `/` is for visitors, `/station` is the club laptop, `/stats` has totals and the off switch, and `/privacy` explains what happens to a photo.
- **`server/`** has the one server route. `look.ts` is the path a photo takes.
- **`migrations/`** has the database tables, which hold settings and plain totals.
- **`infra/`** has the narrow IAM roles for the server and for publishing from GitHub.
- **`tests/`** covers the route and runs the real migrations in a real Postgres.

## Keeping kids and the budget safe

- A flagged photo stops before anything else looks at it.
- When the detector finds a person, the photo never goes to Claude and the app says only "I see a person". A hand holding an object is allowed when no label shows a face or any other sign of a person. No face API is used.
- Any safety flag at 50% or more stops the photo. Blood needs 90%, because red or wet objects such as an apple get mistaken for it.
- Photos live in memory for one request. Logs never include a photo, a label or an answer.
- A daily photo limit is checked in the database before any paid call, and nothing paid runs if the database is down.
- The off switch on the stats page works right away with no redeploy.

## Run it on your computer

You need Node 22.12 or later. No AWS account is needed, because practice mode makes up the answers and says so on the screen.

```bash
npm install
npm run dev
npm test
```

To use the real AI, sign in with `aws login` and run `SNAPSENSE_REAL_AI=1 npm run dev`. To run the database and sign-in too, start Docker and use `aws amplifygen3 local run`.

[docs/DEPLOY.md](docs/DEPLOY.md) covers putting it online. After that, every merge into `main` updates the preview, and the live site follows once someone approves it in the Actions tab.

## What it costs to run

These are estimates until the app has real traffic.

| Item | Price | 800 photos in a day |
| --- | --- | --- |
| Amplify hosting, sign-in and Postgres | Free on the Basic plan | $0 |
| Rekognition safety check | About $0.001 a photo | $0.80 |
| Rekognition labels | About $0.001 a photo | $0.80 |
| Claude Haiku 4.5 on Bedrock | About $0.002 a photo | About $1.90 |
| Bedrock guardrail, once it is turned on | About $0.0009 a photo | $0.72 |

## Built with

The [AWS Agent Toolkit log](docs/agent-toolkit/README.md) shows how the Amplify skill was used. The code is under the license in [LICENSE](LICENSE).
