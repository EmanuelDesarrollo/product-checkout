#!/usr/bin/env bash
# Ejecuta CDK con todo lo que los stacks necesitan: compila la API y el front de
# producción y carga las variables públicas del front. Uso: scripts/cdk.sh deploy --all
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${AWS_PROFILE:-checkout}"
REGION="us-east-2"

# Variables públicas del proveedor: del entorno (CI) o, en local, del .env de la raíz.
# Solo se leen estas dos líneas: la llave privada y el secreto nunca entran a este proceso.
for name in VITE_PAYMENT_PROVIDER_BASE_URL VITE_PAYMENT_PROVIDER_PUBLIC_KEY; do
  if [ -z "${!name:-}" ] && [ -f ../.env ]; then
    export "$name=$(grep -E "^${name}=" ../.env | head -1 | cut -d= -f2-)"
  fi
done

# URL de la API ya desplegada (output del ApiStack). El .env apunta a localhost.
VITE_API_BASE_URL="$(aws cloudformation describe-stacks --stack-name ProductCheckout-Api \
  --profile "$PROFILE" --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)"
export VITE_API_BASE_URL

yarn --cwd .. workspace api build
yarn --cwd .. workspace web build
npx cdk "$@" --profile "$PROFILE"
