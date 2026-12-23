# Deploying SnapSense

These steps have not been run against a real AWS account yet. Correct this page as you go through them the first time.

Rekognition has no ready-made Amplify integration, so the app needs its own IAM role and the environment has to run in `full` role mode. The role in [`infra/`](../infra) holds only what the app uses, so `full` mode never reaches anything else.

You need the latest AWS CLI and an `aws login` session. Pick one region that has both Amplify and Claude Haiku 5.5 in the US profile, such as `us-east-1`, and use it for everything.

## 1. Make the roles

```bash
export AWS_REGION=us-east-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
for ENVIRONMENT in preview production; do
  for file in trust permissions; do
    sed "s/ACCOUNT/$ACCOUNT/g; s/REGION/$AWS_REGION/g; s/ENVIRONMENT/$ENVIRONMENT/g" infra/$file.json > /tmp/$file.json
  done
  aws iam create-role --role-name snapsense-$ENVIRONMENT --assume-role-policy-document file:///tmp/trust.json
  aws iam put-role-policy --role-name snapsense-$ENVIRONMENT --policy-name snapsense --policy-document file:///tmp/permissions.json
done
```

## 2. Try the model once

Open Claude Haiku 5.5 in the Bedrock playground and send one message. The first call subscribes the account to the model, and the app's own role is not allowed to do that.

## 3. Make the guardrail

Create a Bedrock guardrail with the content filters on, for images as well as text, and publish a version. The app works without one, but the PRD asks for it.

## 4. Make the app and deploy a preview

```bash
aws amplifygen3 create --name snapsense --role-permissions-mode full
for ENVIRONMENT in preview production; do
  aws amplifygen3 env edit --env $ENVIRONMENT --role-arn arn:aws:iam::$ACCOUNT:role/snapsense-$ENVIRONMENT
done
aws amplifygen3 var set BEDROCK_REGION $AWS_REGION -e preview -e production
aws amplifygen3 var set BEDROCK_GUARDRAIL_ID <id> -e preview -e production
aws amplifygen3 var set BEDROCK_GUARDRAIL_VERSION <version> -e preview -e production
aws amplifygen3 deploy
```

Check the preview with real objects before going further. A hand holding a toy should get a guess, and a face should get "I see a person".

## 5. Go live

```bash
aws amplifygen3 deploy -e production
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
