# Deploying SnapSense

The preview steps, the guardrail included, were run on a real account in December 2026. Going live and adding club members have not been tried yet.

Rekognition has no ready-made Amplify integration, so the app needs its own IAM role and the environment has to run in `full` role mode. The role in [`infra/`](../infra) holds only what the app uses, so `full` mode never reaches anything else.

You need AWS CLI 2.44.7 or newer (2.36.44 is too old and has no `amplifygen3` command) and a signed-in session. If you use a named profile, run `export AWS_PROFILE=<name>` first. Pick one region that has both Amplify and the model you choose in step 2, such as `us-east-1`, and use it for everything.

## 1. Make the roles

```bash
export AWS_REGION=us-east-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
WORK=$(mktemp -d)
for ENVIRONMENT in preview production; do
  for file in trust permissions; do
    sed "s/ACCOUNT/$ACCOUNT/g; s/REGION/$AWS_REGION/g; s/ENVIRONMENT/$ENVIRONMENT/g" infra/$file.json > "$WORK/$file.json"
  done
  aws iam create-role --role-name snapsense-$ENVIRONMENT --assume-role-policy-document file://$WORK/trust.json
  aws iam put-role-policy --role-name snapsense-$ENVIRONMENT --policy-name snapsense --policy-document file://$WORK/permissions.json
done
```

## 2. Choose the model that guesses

The role allows three models, and the `BEDROCK_MODEL_ID` variable from step 4 picks one. Changing it takes a new deploy.

| Model | `BEDROCK_MODEL_ID` | What it needs |
| --- | --- | --- |
| Amazon Nova 2 Lite, the cheapest and not tried yet | `us.amazon.nova-2-lite-v1:0` | Nothing extra |
| Claude Haiku 4.5, used now | `us.anthropic.claude-haiku-4-5-20251001-v1:0` | Anthropic's use case form |
| Claude Haiku 5.5, the default when the variable is missing | `us.anthropic.claude-haiku-5-5` | An account that AWS allows to use it |

For a Claude model, open it in the Bedrock playground first and send one message, because the app's own role is not allowed to subscribe the account. If the playground says the model "is not available for this account", only [AWS Sales](https://aws.amazon.com/contact-us/sales-support/) can turn it on.

If you can't find Anthropic's form in the console, `aws bedrock put-use-case-for-model-access` sends it from the command line. The model started answering within a minute when we did this.

## 3. Make the guardrail

The guardrail is a second filter on the guess, after Rekognition's safety check. The app works without one, but the PRD asks for it.

```bash
infra/setup-guardrail.sh
```

That makes the guardrail in [`infra/guardrail.json`](../infra/guardrail.json), publishes a version and prints its ID and version for step 4. It looks at the photo on the way in and at Claude's words on the way out. The violence and misconduct filters are one step softer than the rest, so that a toy sword has a chance of getting a guess. To change a filter, edit the file, run the script again and set the new version.

It costs nothing until it is used, and then about $0.0009 a photo ($0.00075 for the image and $0.00015 for the answer). Image filters need a region that has them, and `us-east-1` does. A guardrail does not check answers that come through a tool, so with Amazon Nova only the photo is checked.

On the preview it blocked none of 15 harmless sample pictures, among them a water pistol, a kitchen knife and crossed swords, and added a little under a second to each answer.

To turn it off, run `aws amplifygen3 var unset` for both variables and deploy again.

## 4. Make the app and deploy a preview

`create` always makes two roles of its own with `PowerUserAccess`, one for each environment, so swap in the narrow roles before deploying anything. Create the app in the default `scoped` mode, because `full` would give it everything the broad roles allow.

```bash
aws amplifygen3 create --name snapsense
aws amplifygen3 env edit --app snapsense --env preview --role-arn arn:aws:iam::$ACCOUNT:role/snapsense-preview --role-permissions-mode full
aws amplifygen3 env edit --app snapsense --env production --role-arn arn:aws:iam::$ACCOUNT:role/snapsense-production
aws amplifygen3 env get --app snapsense -e preview --output json     # EnvironmentRoleArn should be the narrow role
aws amplifygen3 env get --app snapsense -e production --output json
```

The broad roles are named `Amplify-snapsense-preview-role-<id>` and `Amplify-snapsense-production-role-<id>`. Once neither environment uses them, delete each one.

```bash
aws iam detach-role-policy --role-name <role> --policy-arn arn:aws:iam::aws:policy/PowerUserAccess
aws iam delete-role --role-name <role>
```

`create` also makes `AmplifyGen3ServiceRole`, which holds AWS's own service policy. Leave that one in place.

Then set the variables and deploy. Skip the two guardrail lines if you have not made one.

```bash
aws amplifygen3 var set BEDROCK_REGION $AWS_REGION --app snapsense -e preview
aws amplifygen3 var set BEDROCK_MODEL_ID us.anthropic.claude-haiku-4-5-20251001-v1:0 --app snapsense -e preview
aws amplifygen3 var set BEDROCK_GUARDRAIL_ID <id> --app snapsense -e preview
aws amplifygen3 var set BEDROCK_GUARDRAIL_VERSION <version> --app snapsense -e preview
aws amplifygen3 deploy --app snapsense -e preview
```

Check the preview with real objects before going further. A hand holding a toy should get a guess, and a face should get "I see a person".

## 5. Go live

Production needs `full` mode for Rekognition, and its own copy of the variables. The deploy skips the database security check when Docker and `psql` are missing, so run that check first.

```bash
aws amplifygen3 db lint --env preview
aws amplifygen3 env edit --app snapsense --env production --role-permissions-mode full
aws amplifygen3 var set BEDROCK_REGION $AWS_REGION --app snapsense -e production
aws amplifygen3 var set BEDROCK_MODEL_ID us.anthropic.claude-haiku-4-5-20251001-v1:0 --app snapsense -e production
aws amplifygen3 deploy --app snapsense -e production
```

Each build uses some of the free plan's 5 vCPU-hours a month, and running out pauses the server. Deploy sparingly, above all during judging.

## 6. Add club members

Sign-up is off, so each member needs an account. Nobody ever sees the first password.

```bash
printf %s "$(openssl rand -base64 24)" | aws amplifygen3 backend user create --env production --email member@example.com --email-verified
```

The member then opens `/station`, types their email and chooses "Email me a link to set a password".

## 7. Keep it running through judging

- Add a repository variable called `SITE_URL` on GitHub with the production address. The keep-awake workflow then reads the database every two days, because the free plan pauses a backend after 7 unused days.
- If it does pause, run `aws amplifygen3 backend resume --app snapsense`. Visiting the page will not wake it.
- Make an AWS Budgets alert for $10 a month.

## 8. Publish from GitHub

`.github/workflows/deploy.yml` publishes `main` in two stages, so nobody has to deploy from a laptop. It works like the one in [CS498](https://github.com/Njones27/CS498), with short-lived AWS credentials and no stored keys.

- A merge into `main` goes to **preview** once the Check workflow passes.
- **Production** comes next and waits for approval. Look at the preview, then open the run in the Actions tab, choose "Review deployments" and approve it. If preview fails, production is never offered.
- Only the newest commit on `main` can be published. If an older run is still waiting, reject it so it does not hold up the newer one.
- Either one can be started by hand with "Run workflow" on the Deploy page. Production still asks for approval.

The approval is a GitHub setting. In the repository's Settings, open Environments, then `production`, turn on "Required reviewers", add yourself and save. Leave "Prevent self-review" off if you work alone. The workflow refuses to publish production while nobody is listed. `infra/setup-ci.sh production` also sets this up.

GitHub builds the app and Amplify only hosts it, so these deploys do not use the free plan's build time. After each deploy the workflow opens every page and checks that the database answers.

Set up each environment once. You need to be signed in to AWS as someone who can make IAM roles, and signed in to the GitHub CLI.

```bash
AWS_REGION=us-east-1 infra/setup-ci.sh preview
```

That makes a role that can deploy preview and nothing else, and a GitHub environment that only `main` can use. Run it again with `production` when production is ready. An environment's first deploy has to come from a laptop, as in steps 4 and 5, because the workflow needs a backend that already exists.

A deploy also applies new files in `migrations/`. The workflow does not run the database security check, because that takes full access to the data. Run `aws amplifygen3 db lint --env preview` yourself after merging a migration and before approving production.
