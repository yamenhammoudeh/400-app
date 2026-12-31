#!/usr/bin/env bash
# Installs the 400 backend (self-hosted Supabase in Docker) and the web app.
#
#   sudo bash install.sh --api api.example.com --web 400.example.com [--web-root /www/wwwroot/400.example.com]
#
# Safe to run next to other sites: everything lives in /opt/fourhundred, the
# containers only listen on 127.0.0.1:${API_PORT} (default 54380), and no
# existing web server config is touched. Running it again keeps the existing
# keys and data and just updates the app.
set -euo pipefail

API_HOST=""; WEB_HOST=""; WEB_ROOT=""; API_PORT="${API_PORT:-54380}"
BASE="${BASE:-/opt/fourhundred}"
REPO_URL="${REPO_URL:-https://github.com/yamenhammoudeh/400-app.git}"
REPO_REF="${REPO_REF:-main}"
SUPABASE_REF="e8ff22121786a9cabc457f991259ad37e57983d7"   # tested version of supabase/docker
SKIP_WEB="${SKIP_WEB:-}"
SCHEME="${SCHEME:-https}"

while [ $# -gt 0 ]; do
  case "$1" in
    --api) API_HOST="$2"; shift 2 ;;
    --web) WEB_HOST="$2"; shift 2 ;;
    --web-root) WEB_ROOT="$2"; shift 2 ;;
    *) echo "Unknown option $1"; exit 1 ;;
  esac
done
[ -n "$API_HOST" ] && [ -n "$WEB_HOST" ] || { echo "Usage: bash install.sh --api api.example.com --web 400.example.com"; exit 1; }
WEB_ROOT="${WEB_ROOT:-/www/wwwroot/$WEB_HOST}"

step() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
need() { command -v "$1" >/dev/null || { echo "Missing $1. $2"; exit 1; }; }
need docker "Install Docker first (aaPanel: App Store → Docker)."
need git "Install git (apt install git / yum install git)."
need openssl "Install openssl."
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is needed (docker compose ...)."; exit 1; }
if ss -ltn 2>/dev/null | grep -q "127.0.0.1:$API_PORT " && ! docker ps --format '{{.Names}}' | grep -q '^supabase-envoy$'; then
  echo "Port $API_PORT is already used by something else. Run again with API_PORT=<free port>."; exit 1
fi
mkdir -p "$BASE"

step "Getting the 400 app ($REPO_REF)"
if [ -d "$BASE/app/.git" ]; then
  git -C "$BASE/app" fetch -q --depth 1 origin "$REPO_REF" && git -C "$BASE/app" checkout -q --force FETCH_HEAD
else
  git clone -q --depth 1 --branch "$REPO_REF" "$REPO_URL" "$BASE/app"
fi
APP="$BASE/app/mobile"

step "Getting Supabase's Docker setup"
SB="$BASE/supabase"
if [ ! -d "$SB/.git" ]; then
  git clone -q --filter=blob:none --no-checkout https://github.com/supabase/supabase.git "$SB"
  git -C "$SB" sparse-checkout set docker
fi
git -C "$SB" fetch -q --depth 1 origin "$SUPABASE_REF" && git -C "$SB" checkout -q --force "$SUPABASE_REF"
D="$SB/docker"

setenv() { # setenv KEY VALUE: replace or append in .env
  if grep -q "^$1=" "$D/.env"; then
    local v; v=$(printf '%s' "$2" | sed -e 's/[\/&|]/\\&/g')
    sed -i "s|^$1=.*|$1=$v|" "$D/.env"
  else printf '%s=%s\n' "$1" "$2" >> "$D/.env"; fi
}
getenv() { grep "^$1=" "$D/.env" | head -1 | cut -d= -f2-; }

if [ ! -f "$D/.env" ]; then
  step "Creating secret keys (stored in $D/.env)"
  cp "$D/.env.example" "$D/.env"
  (cd "$D" && sh utils/generate-keys.sh --update-env >/dev/null)
  setenv PUSH_SECRET "$(openssl rand -hex 24)"
  setenv DASHBOARD_PASSWORD "$(openssl rand -hex 16)"
  chmod 600 "$D/.env"
fi

step "Configuring"
cp "$APP/deploy/server/docker-compose.fourhundred.yml" "$D/"
setenv COMPOSE_FILE "docker-compose.yml:docker-compose.fourhundred.yml${COMPOSE_EXTRA:+:$COMPOSE_EXTRA}"
setenv API_GW_HTTP_PORT "127.0.0.1:$API_PORT"
setenv KONG_HTTP_PORT "127.0.0.1:$API_PORT"
setenv SUPABASE_PUBLIC_URL "$SCHEME://$API_HOST"
setenv API_EXTERNAL_URL "$SCHEME://$API_HOST/auth/v1"
setenv SITE_URL "$SCHEME://$WEB_HOST"
setenv ADDITIONAL_REDIRECT_URLS "fourhundred://**,$SCHEME://$WEB_HOST/**"
setenv ENABLE_ANONYMOUS_USERS true
setenv ENABLE_EMAIL_SIGNUP true
setenv ENABLE_EMAIL_AUTOCONFIRM false
setenv FUNCTIONS_VERIFY_JWT false
setenv FUNCTIONS_MEMORY_LIMIT 512m
setenv EMAIL_TEMPLATES_URL "${EMAIL_TEMPLATES_URL:-$SCHEME://$WEB_HOST/email}"
# Real email sending: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_ADMIN_EMAIL
# in the environment when running this script, or edit .env later and re-run.
for k in SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS SMTP_ADMIN_EMAIL SMTP_SENDER_NAME; do
  [ -n "${!k:-}" ] && setenv "$k" "${!k}"
done
[ "$(getenv SMTP_HOST)" = "supabase-mail" ] && setenv SMTP_SENDER_NAME "400"

rm -rf "$D/volumes/functions/push"
cp -r "$APP/supabase/functions/push" "$D/volumes/functions/push"

step "Starting the backend containers"
SERVICES="db auth rest realtime storage imgproxy functions api-gw"
(cd "$D" && docker compose pull -q $SERVICES && docker compose up -d --wait $SERVICES)

psql_db() { docker exec -i supabase-db psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres "$@"; }

step "Setting up the database"
psql_db -c "create table if not exists public.fourhundred_migrations (name text primary key, applied_at timestamptz default now())" >/dev/null
for f in "$APP"/supabase/migrations/*.sql; do
  name=$(basename "$f")
  if [ -z "$(psql_db -Atc "select 1 from public.fourhundred_migrations where name = '$name'")" ]; then
    echo "  applying $name"
    { echo "begin;"; cat "$f"; echo "insert into public.fourhundred_migrations (name) values ('$name'); commit;"; } | psql_db >/dev/null
  fi
done
psql_db -c "revoke all on public.fourhundred_migrations from anon, authenticated" >/dev/null
psql_db >/dev/null <<SQL
insert into private.settings (key, value) values
  ('push_url', 'http://functions:9000/push'),
  ('push_secret', '$(getenv PUSH_SECRET)')
on conflict (key) do update set value = excluded.value;
SQL
# Containers read the new auth/function settings
(cd "$D" && docker compose up -d --wait auth functions >/dev/null)

ANON_KEY=$(getenv ANON_KEY)
if [ -z "$SKIP_WEB" ]; then
  step "Building the web app (takes a few minutes)"
  docker run --rm -v "$APP":/app -w /app \
    -e EXPO_PUBLIC_SUPABASE_URL="$SCHEME://$API_HOST" -e EXPO_PUBLIC_SUPABASE_KEY="$ANON_KEY" \
    -e EXPO_PUBLIC_WEB_URL="$SCHEME://$WEB_HOST" -e CI=1 \
    node:22-bookworm-slim sh -c "npm ci --no-audit --no-fund --loglevel=error && npx expo export -p web --output-dir /tmp/dist >/dev/null && rm -rf /app/dist && cp -r /tmp/dist /app/dist"
  mkdir -p "$WEB_ROOT"
  # Keep files aaPanel puts in a site folder (.user.ini, .well-known for SSL)
  find "$WEB_ROOT" -mindepth 1 -maxdepth 1 ! -name '.user.ini' ! -name '.well-known' -exec rm -rf {} +
  cp -r "$APP/dist/." "$WEB_ROOT/"
  chown -R www:www "$WEB_ROOT" 2>/dev/null || true
  # Auth caches email templates; reload them from the fresh site
  docker restart supabase-auth >/dev/null && sleep 5
fi

step "Checking"
code=$(curl -s -o /dev/null -w '%{http_code}' -H "apikey: $ANON_KEY" "http://127.0.0.1:$API_PORT/rest/v1/games?select=id&limit=1")
[ "$code" = "200" ] && echo "  API answers on 127.0.0.1:$API_PORT" || { echo "  API check failed (HTTP $code)"; exit 1; }
TPL="$(getenv EMAIL_TEMPLATES_URL)/magic_link.html"
if docker exec supabase-auth wget -qO- "$TPL" 2>/dev/null | grep -q '{{ .Token }}'; then
  echo "  Email templates load from $TPL"
else
  echo "  Note: $TPL doesn't return the email template yet. Sign-in emails will use the"
  echo "  default text until the web site (with SSL) is up. Check it, then run this script again."
fi

cat <<EOF

Done.

  Backend:   127.0.0.1:$API_PORT  → publish it as $SCHEME://$API_HOST (reverse proxy, see README)
  Web app:   $WEB_ROOT  → publish it as $SCHEME://$WEB_HOST
  App key (public, goes into the app):
    $ANON_KEY

Secrets are in $D/.env. Back it up and keep it private.
EOF
