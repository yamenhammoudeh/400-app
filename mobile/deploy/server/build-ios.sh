#!/usr/bin/env bash
# Builds the iPhone app in Expo's cloud and uploads it to TestFlight.
# Run after install.sh, in a terminal (it asks for your Expo and Apple logins):
#
#   sudo bash /opt/fourhundred/app/mobile/deploy/server/build-ios.sh
#
# Runs eas-cli inside a Node container, so the server needs nothing but Docker.
set -euo pipefail
BASE="${BASE:-/opt/fourhundred}"
APP="$BASE/app/mobile"
ENVF="$BASE/supabase/docker/.env"
[ -f "$ENVF" ] || { echo "Run install.sh first."; exit 1; }
ANON_KEY=$(grep '^ANON_KEY=' "$ENVF" | cut -d= -f2-)

# The app gets the server's public key baked in
sed -i "s|PASTE_APP_KEY_FROM_SERVER_INSTALL|$ANON_KEY|" "$APP/eas.json"

eas() {
  docker run -it --rm -v "$APP":/app -v "$BASE/expo-home":/root -w /app \
    -e EAS_NO_VCS=1 -e EXPO_NO_TELEMETRY=1 node:22-bookworm-slim npx -y eas-cli@latest "$@"
}
mkdir -p "$BASE/expo-home"

echo "==> Log in to Expo (create a free account at expo.dev if you don't have one)"
eas whoami >/dev/null 2>&1 || eas login

# install.sh refreshes the app folder; put back the Expo project link saved last time
if [ -f "$BASE/eas-link.json" ] && ! grep -q '"projectId"' "$APP/app.json"; then
  docker run --rm -v "$APP":/app -v "$BASE":/base -w /app node:22-bookworm-slim node -e '
    const fs=require("fs"); const a=JSON.parse(fs.readFileSync("app.json")); const l=JSON.parse(fs.readFileSync("/base/eas-link.json"));
    a.expo.owner=l.owner; a.expo.extra={...a.expo.extra, eas:{projectId:l.projectId}}; fs.writeFileSync("app.json", JSON.stringify(a,null,2)+"\n");'
fi

if ! grep -q '"projectId"' "$APP/app.json"; then
  echo "==> Creating the Expo project"
  # eas init can only write to a static app.json, so set the dynamic config aside for a moment
  mv "$APP/app.config.ts" "$APP/app.config.ts.off"
  trap 'mv "$APP/app.config.ts.off" "$APP/app.config.ts" 2>/dev/null || true' EXIT
  eas init
  mv "$APP/app.config.ts.off" "$APP/app.config.ts"; trap - EXIT
  # Remember the project link for later runs (install.sh resets app.json)
  docker run --rm -v "$APP":/app -v "$BASE":/base -w /app node:22-bookworm-slim node -e '
    const a=require("/app/app.json").expo; require("fs").writeFileSync("/base/eas-link.json", JSON.stringify({owner:a.owner, projectId:a.extra.eas.projectId}));'
fi

echo "==> Building for iPhone and uploading to TestFlight"
echo "    When asked, log in with your Apple ID and let EAS create the certificates."
eas build -p ios --profile production --auto-submit
