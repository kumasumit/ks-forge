#!/bin/sh
# D52: puts the suite's self-signed code-signing certificate into a temporary keychain of this
# (CI) runner and says how the app is to be signed. Never prints a secret value.
#
#   scripts/mac/import-cert.sh
#
# Reads from the environment (set only on the step that runs this, from GitHub secrets):
#   KS_MAC_CERT_P12_BASE64   the .p12 file, base64
#   KS_MAC_CERT_PASSWORD     the .p12's password
#   KS_MAC_REQUIRE_CERT      "true": a missing certificate is an error, not an ad hoc fallback
#   RUNNER_TEMP, GITHUB_EVENT_NAME, GITHUB_OUTPUT, GITHUB_ENV (outside CI the results go to stdout)
# Gives (GITHUB_OUTPUT and GITHUB_ENV as mode, identity, keychain; env as KS_MAC_*):
#   mode      cert | adhoc
#   identity  the certificate's SHA-1 (cert) or "-" (adhoc): what scripts/mac/sign-app.sh takes
#   keychain  the temporary keychain (cert only): scripts/mac/remove-keychain.sh deletes it
# A pull request never gets a certificate, and one that has the secrets is an error.
set -eu
set +x

emit() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then printf '%s=%s\n' "$1" "$3" >> "$GITHUB_OUTPUT"; fi
  if [ -n "${GITHUB_ENV:-}" ]; then printf '%s=%s\n' "$2" "$3" >> "$GITHUB_ENV"; fi
  if [ -z "${GITHUB_OUTPUT:-}${GITHUB_ENV:-}" ]; then printf '%s=%s\n' "$2" "$3"; fi
}

P12=${KS_MAC_CERT_P12_BASE64:-}
PW=${KS_MAC_CERT_PASSWORD:-}

case "${GITHUB_EVENT_NAME:-}" in
  pull_request*)
    if [ -n "$P12$PW" ]; then
      echo "::error::Signing secrets reached a pull request run. They must never be given to one; remove them from this workflow's pull request path."
      exit 1
    fi
    echo "::warning title=Mac signing::A pull request run: signed ad hoc. Privacy grants (Full Disk Access) will not survive an update of this build."
    emit mode KS_MAC_MODE adhoc
    emit identity KS_MAC_IDENTITY -
    exit 0
    ;;
esac

if [ -z "$P12" ] && [ -z "$PW" ]; then
  if [ "${KS_MAC_REQUIRE_CERT:-}" = "true" ]; then
    echo "::error title=Mac signing::KS_MAC_CERT_P12_BASE64 and KS_MAC_CERT_PASSWORD are not set, and a release must be signed with the suite certificate (D52). Set both secrets (scripts/mac/make-signing-cert.sh makes them)."
    exit 1
  fi
  echo "::warning title=Mac signing::The signing secrets are not set (a fork or a DEV rehearsal): this build is signed AD HOC. macOS privacy grants (Full Disk Access, folder access) will NOT survive an update of it."
  emit mode KS_MAC_MODE adhoc
  emit identity KS_MAC_IDENTITY -
  exit 0
fi
if [ -z "$P12" ] || [ -z "$PW" ]; then
  echo "::error title=Mac signing::Only one of KS_MAC_CERT_P12_BASE64 and KS_MAC_CERT_PASSWORD is set. Set both or neither."
  exit 1
fi

TMP=${RUNNER_TEMP:-$(mktemp -d)}
KC="$TMP/ks-mac-signing.keychain-db"
FILE="$TMP/ks-mac-signing.p12"
PEM="$TMP/ks-mac-signing.pem"
umask 077
trap 'rm -f "$FILE" "$PEM"' EXIT

KP=$(openssl rand -hex 24)
echo "::add-mask::$KP"
# Remember the keychain search list so the clean-up can put it back.
security list-keychains -d user | tr -d '"' | sed 's/^ *//' > "$TMP/ks-mac-keychains.list"
security create-keychain -p "$KP" "$KC"
emit keychain KS_MAC_KEYCHAIN "$KC"
security set-keychain-settings -lut 3600 "$KC"
security unlock-keychain -p "$KP" "$KC"

if ! printf '%s' "$P12" | base64 --decode > "$FILE" 2>/dev/null; then
  echo "::error title=Mac signing::KS_MAC_CERT_P12_BASE64 is not base64."
  exit 1
fi
if ! security import "$FILE" -k "$KC" -P "$PW" -f pkcs12 -T /usr/bin/codesign >/dev/null 2>&1; then
  echo "::error title=Mac signing::The certificate could not be imported: a wrong password or a damaged .p12."
  exit 1
fi
rm -f "$FILE"
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$KP" "$KC" >/dev/null 2>&1
# The temporary keychain goes first in the search list, so codesign finds the identity in it.
security list-keychains -d user -s "$KC" $(cat "$TMP/ks-mac-keychains.list")

IDS=$(security find-identity -p codesigning "$KC" | awk '$1 ~ /^[0-9]+\)$/ { print $2 }')
if [ "$(printf '%s\n' "$IDS" | grep -c .)" -ne 1 ]; then
  echo "::error title=Mac signing::The .p12 must hold exactly one code-signing identity."
  exit 1
fi
# A self-signed certificate is not trusted by default: trust it for code signing in this keychain.
if ! security find-identity -v -p codesigning "$KC" | grep -q "$IDS"; then
  security find-certificate -a -p "$KC" > "$PEM"
  security add-trusted-cert -r trustRoot -p codeSign -k "$KC" "$PEM" >/dev/null 2>&1 || echo "::notice::Could not mark the certificate trusted; signing by its hash anyway."
fi
echo "::notice title=Mac signing::Signing with the suite certificate (SHA-1 $IDS)."
emit mode KS_MAC_MODE cert
emit identity KS_MAC_IDENTITY "$IDS"
