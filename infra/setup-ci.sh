#!/usr/bin/env bash
# Lets GitHub Actions publish one environment. Run it once for each, signed in to AWS and to the GitHub CLI:
#
#   AWS_REGION=us-east-1 infra/setup-ci.sh preview
#
# It makes GitHub's sign-in provider in the AWS account (unless another project already did), a role that can only
# deploy this one environment, and a GitHub environment that only the main branch can use. Safe to run again.
set -euo pipefail

ENVIRONMENT="${1:-}"
case "$ENVIRONMENT" in
  preview | production) ;;
  *) echo "Usage: AWS_REGION=<region> $0 preview|production" >&2; exit 64 ;;
esac
: "${AWS_REGION:?Set AWS_REGION to the region the app is in}"

REPO=Njones27/SnapSense
ROLE="snapsense-deploy-$ENVIRONMENT"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
# How this repository names itself when it signs in, for example repo:owner@1/name@2.
SUBJECT="$(gh api "repos/$REPO/actions/oidc/customization/sub" --jq '.sub_claim_prefix // empty')"
case "$SUBJECT" in
  repo:*) ;;
  *) echo "GitHub did not say how $REPO signs in, so nothing was changed." >&2; exit 1 ;;
esac

PROVIDER="arn:aws:iam::$ACCOUNT:oidc-provider/token.actions.githubusercontent.com"
PROVIDERS="$(aws iam list-open-id-connect-providers --query 'OpenIDConnectProviderList[].Arn' --output text)"
if grep -qF "$PROVIDER" <<< "$PROVIDERS"; then
  echo "GitHub's sign-in provider is already in the account."
else
  aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com \
    --client-id-list sts.amazonaws.com > /dev/null
  echo "Added GitHub's sign-in provider to the account."
fi

for file in trust permissions; do
  sed "s|ACCOUNT|$ACCOUNT|g; s|REGION|$AWS_REGION|g; s|ENVIRONMENT|$ENVIRONMENT|g; s|SUBJECT|$SUBJECT|g" \
    "$HERE/ci-$file.json" > "$WORK/$file.json"
done
if aws iam get-role --role-name "$ROLE" > /dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$ROLE" --policy-document "file://$WORK/trust.json"
else
  aws iam create-role --role-name "$ROLE" --assume-role-policy-document "file://$WORK/trust.json" > /dev/null
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name deploy --policy-document "file://$WORK/permissions.json"
echo "The role $ROLE can deploy $ENVIRONMENT and nothing else."

# Production waits for the person running this to approve each deploy. More reviewers can be added on GitHub, but running
# this again puts the list back to one.
REVIEWERS=null
if [ "$ENVIRONMENT" = production ]; then
  REVIEWERS="[{\"type\": \"User\", \"id\": $(gh api user --jq .id)}]"
fi
gh api -X PUT "repos/$REPO/environments/$ENVIRONMENT" --input - > /dev/null <<JSON
{"reviewers": $REVIEWERS, "deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}
JSON
POLICIES="repos/$REPO/environments/$ENVIRONMENT/deployment-branch-policies"
if [ -z "$(gh api "$POLICIES" --jq '.branch_policies[] | select(.name == "main") | .name')" ]; then
  gh api -X POST "$POLICIES" -f name=main -f type=branch > /dev/null
fi
gh variable set AWS_DEPLOY_ROLE_ARN --repo "$REPO" --env "$ENVIRONMENT" --body "arn:aws:iam::$ACCOUNT:role/$ROLE"
gh variable set AWS_REGION --repo "$REPO" --env "$ENVIRONMENT" --body "$AWS_REGION"
echo "Done. GitHub Actions can now publish $ENVIRONMENT from main."
