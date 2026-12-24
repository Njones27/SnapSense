#!/usr/bin/env bash
# Makes the Bedrock guardrail in guardrail.json, or updates it, and publishes a new version of it:
#
#   AWS_REGION=us-east-1 infra/setup-guardrail.sh
#
# Nothing uses the new version until the app's variables point at it, so this is safe to run while the site is live.
# A guardrail costs nothing until it checks something.
set -euo pipefail
: "${AWS_REGION:?Set AWS_REGION to the region the app calls Bedrock in}"
export AWS_REGION

CONFIG="file://$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/guardrail.json"

ID="$(aws bedrock list-guardrails --query "guardrails[?name=='snapsense'].id | [0]" --output text)"
if [ -z "$ID" ] || [ "$ID" = None ]; then
  ID="$(aws bedrock create-guardrail --cli-input-json "$CONFIG" --query guardrailId --output text)"
else
  aws bedrock update-guardrail --guardrail-identifier "$ID" --cli-input-json "$CONFIG" > /dev/null
fi

for _ in $(seq 30); do
  STATUS="$(aws bedrock get-guardrail --guardrail-identifier "$ID" --query status --output text)"
  case "$STATUS" in
    READY) break ;;
    FAILED) echo "Bedrock could not make guardrail $ID." >&2; exit 1 ;;
  esac
  sleep 2
done
[ "$STATUS" = READY ] || { echo "Guardrail $ID is still $STATUS. Run this again in a minute." >&2; exit 1; }

VERSION="$(aws bedrock create-guardrail-version --guardrail-identifier "$ID" --query version --output text)"
echo "Guardrail $ID version $VERSION is ready. To use it, set these for an environment and deploy it again."
echo "  aws amplifygen3 var set BEDROCK_GUARDRAIL_ID $ID --app snapsense -e preview"
echo "  aws amplifygen3 var set BEDROCK_GUARDRAIL_VERSION $VERSION --app snapsense -e preview"
