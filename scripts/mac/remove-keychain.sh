#!/bin/sh
# D52: deletes the temporary keychain made by scripts/mac/import-cert.sh and restores the
# keychain search list. Run it in a step with `if: always()`. Never fails.
#
#   scripts/mac/remove-keychain.sh
#
# Reads KS_MAC_KEYCHAIN (set by import-cert.sh) and RUNNER_TEMP.
set +e
KC=${KS_MAC_KEYCHAIN:-}
TMP=${RUNNER_TEMP:-}
if [ -n "$KC" ]; then
  if [ -n "$TMP" ] && [ -s "$TMP/ks-mac-keychains.list" ]; then
    security list-keychains -d user -s $(cat "$TMP/ks-mac-keychains.list") >/dev/null 2>&1
  fi
  security delete-keychain "$KC" >/dev/null 2>&1
  rm -f "$KC"
fi
if [ -n "$TMP" ]; then rm -f "$TMP/ks-mac-signing.p12" "$TMP/ks-mac-signing.pem" "$TMP/ks-mac-keychains.list"; fi
echo "Temporary signing keychain removed."
exit 0
