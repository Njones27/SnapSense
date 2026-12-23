# Built with the Agent Toolkit for AWS

SnapSense was built with Claude Code and the `aws-amplify` skill from the AWS Agent Toolkit. The skill was installed before the first line of app code was written.

## Install record, December 23, 2026 (UTC)

```
$ aws --version
aws-cli/2.44.7 Python/3.14.10 Linux/6.18.44-fc-v5705 exe/x86_64.ubuntu.24

$ aws agent-toolkit add-skill --skill-name aws-amplify
Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.

$ aws agent-toolkit list-installed-skills
{
    "skills": [
        {
            "agent": "Claude Code",
            "name": "aws-amplify",
            "path": "/root/.claude/skills/aws-amplify/SKILL.md"
        }
    ]
}
```

## What the skill changed in the build

| The skill's guidance | What SnapSense does |
| --- | --- |
| A Vite site with an API uses the Node.js adapter with `--route /api --static-dir dist` | `amplify.jsonc` builds the page and the server route into one app |
| Page addresses need `spa_fallback`, never a `/*` route | `/station`, `/stats` and `/privacy` open directly |
| Tables need grants and row level security in their own migration | Only the signed server role can reach the three tables |
| Server code signs as `service_role` with its AWS role | There is no database key anywhere in the project |
| `disableSignUp` makes sign-up invite-only | Only club accounts can open the Snap station and stats |
| `sessionStore: 'cookie'` lets server code read the session | The server checks sign-in on every club request |
| Custom AWS services need `full` role mode, so make a narrow role first | `infra/` holds a role with two Rekognition actions and one Bedrock model |
| Environment variables only change on the next deployment | The off switch is a database setting, so it works right away |
