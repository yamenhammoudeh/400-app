# Run the 400 backend and web app on an aaPanel server

This puts two new subdomains next to whatever already runs on the server:

| Address | What it is |
| --- | --- |
| `https://api.arba3mye.com` | the backend the app talks to (Supabase in Docker) |
| `https://400.arba3mye.com` | the web version; shared game links open here |

Nothing else on the server is changed:
- Everything installs under `/opt/fourhundred`.
- The containers only listen on `127.0.0.1:54380`, which is not reachable from outside.
- Your existing sites, including `arba3mye.com`, keep working as before.

**Needs:**
- About 3–4 GB of free RAM and 10 GB of disk.
- Docker: in aaPanel, App Store → Docker → Install.
- Git: usually already installed.

## 1. DNS

At your domain's DNS provider, add two **A records** that point to the server's IP address:

```
api   A   <server IP>
400   A   <server IP>
```

## 2. The web site (400.arba3mye.com)

1. aaPanel → **Website** → **Add site**.
   - Domain: `400.arba3mye.com`
   - PHP: **Pure static**
   - Database: none
2. Open the new site → **SSL** → **Let's Encrypt** → tick the domain → Apply. Then turn on **Force HTTPS**.
3. Open the site → **URL rewrite**, paste this and save. It makes links like `/game/ABC123` open the app instead of showing a 404:
   ```nginx
   location / {
     try_files $uri $uri/ /index.html;
   }
   ```

## 3. The API site (api.arba3mye.com)

1. **Website** → **Add site**.
   - Domain: `api.arba3mye.com`
   - PHP: Pure static
2. Open it → **SSL** → **Let's Encrypt** → Apply. Then turn on **Force HTTPS**.
3. Open it → **Reverse proxy** → **Add reverse proxy**.
   - Name: `supabase`
   - Target URL: `http://127.0.0.1:54380`
   - Save.
4. Live scores use websockets, which need two extra headers. On the reverse proxy entry, click **Config file**. Make sure the `location /` block contains these lines, then save:
   ```nginx
   proxy_http_version 1.1;
   proxy_set_header Upgrade $http_upgrade;
   proxy_set_header Connection "upgrade";
   proxy_read_timeout 3600s;
   client_max_body_size 10m;
   ```
   Newer aaPanel versions already include the first three.

## 4. Install

aaPanel → **Terminal** (top menu), then run:

```bash
curl -fsSL https://raw.githubusercontent.com/yamenhammoudeh/400-app/main/mobile/deploy/server/install.sh -o /tmp/install-400.sh
sudo bash /tmp/install-400.sh --api api.arba3mye.com --web 400.arba3mye.com
```

It takes about 5–10 minutes the first time, mostly downloading Docker images and building the web app.

At the end it prints an **App key**. That key is public by design (it ships inside the app), so you can send it over.

Then check:
- `https://400.arba3mye.com` opens the app.
- `https://api.arba3mye.com/auth/v1/health` shows a short JSON message.

## Email sign-in codes (optional, can be done later)

Guests can play without email. To let people save their profile with an email code, the server needs an SMTP account. This can be your domain's mailbox or a free service such as Brevo (300 emails a day). Add the account details when you run the installer:

```bash
sudo SMTP_HOST=smtp-relay.brevo.com SMTP_PORT=587 SMTP_USER=... SMTP_PASS=... \
  SMTP_ADMIN_EMAIL=no-reply@arba3mye.com bash /tmp/install-400.sh --api api.arba3mye.com --web 400.arba3mye.com
```

## Updating

Run the same install command again. It keeps all the keys and data, applies new database changes, and rebuilds the web app.

## Good to know

- **Secrets** are in `/opt/fourhundred/supabase/docker/.env`. Back that file up and keep it private.
- **Backups:** to dump the database to a file:
  ```bash
  docker exec supabase-db pg_dump -U postgres postgres > /root/400-backup.sql
  ```
  You can schedule this in aaPanel → Cron.
- **Stop or start everything:**
  ```bash
  cd /opt/fourhundred/supabase/docker && docker compose stop    # or: docker compose start
  ```
- **Port already in use:** if port 54380 is taken, run the installer with `API_PORT=54390` (any free port) in front, and use that port in the reverse proxy.
