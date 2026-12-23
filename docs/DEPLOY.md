# Deploying SnapSense

The preview steps were run on a real account on December 23, 2026. The guardrail, going live and adding club members have not been tried yet.

Rekognition has no ready-made Amplify integration, so the app needs its own IAM role and the environment has to run in `full` role mode. The role in [`infra/`](../infra) holds only what the app uses, so `full` mode never reaches anything else.

You need AWS CLI 2.44.7 or newer (2.36.44 is too old and has no `amplifygen3` command) and a signed-in session. If you use a named profile, run `export AWS_PROFILE=<name>` first. Pick one region that has both Amplify and Claude Haiku 5.5 in the US profile, such as `us-east-1`, and use it for everything.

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

## 2. Try the model once

Open Claude Haiku 5.5 in the Bedrock playground, submit Anthropic's use case form if it asks, and send one message. The first call subscribes the account to the model, and the app's own role is not allowed to do that.

If the playground says the model "is not available for this account", AWS has restricted it and only [AWS Sales](https://aws.amazon.com/contact-us/sales-support/) can turn it on. Until then the app can use Claude Haiku 4.5, which the role also allows. Submit the form and send one message with that model instead, then add this line when you set the variables in step 4. Remove the variable and deploy again to go back to Haiku 5.5.

```bash
aws amplifygen3 var set BEDROCK_MODEL_ID us.anthropic.claude-haiku-4-5-20251001-v1:0 --app snapsense -e preview
```

## 3. Make the guardrail

Create a Bedrock guardrail with the content filters on, for images as well as text, and publish a version. The app works without one, but the PRD asks for it.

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
