#!/usr/bin/env bash
set -euo pipefail

KEYSTORE_FILE="health-app-release.keystore"
KEY_ALIAS="healthapp"

if [ -f "$KEYSTORE_FILE" ]; then
  echo "Keystore $KEYSTORE_FILE already exists. Delete it first if you want to regenerate."
  exit 1
fi

echo "Generating a permanent free Android signing keystore..."
echo "Choose a password (at least 6 characters) and remember it for GitHub Secrets."
echo ""

keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore "$KEYSTORE_FILE" \
  -alias "$KEY_ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

echo ""
echo "=========================================================="
echo "Keystore created: $KEYSTORE_FILE (ignored by git)"
echo "Add these 4 Repository Secrets on GitHub:"
echo "  ANDROID_KEY_ALIAS         = $KEY_ALIAS"
echo "  ANDROID_KEYSTORE_PASSWORD = <the password you entered>"
echo "  ANDROID_KEY_PASSWORD      = <the same password>"
echo "  ANDROID_KEYSTORE_BASE64   = (copy output below)"
echo "=========================================================="
base64 < "$KEYSTORE_FILE" | tr -d '\n'
echo ""
