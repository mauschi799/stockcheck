#!/bin/bash
set -e

# ── Farben ────────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

echo ""
echo -e "${BOLD}╔══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}║     Stockcheck – Installations-Setup     ║${NC}"
echo -e "${BOLD}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── Voraussetzungen prüfen ────────────────────────────────────────────────────
check() {
  if ! command -v "$1" &>/dev/null; then
    echo -e "${RED}✗ $2 ist nicht installiert.${NC}"
    echo "  $3"
    exit 1
  fi
}

check docker    "Docker"         "https://docs.docker.com/engine/install/"
check openssl   "openssl"        "sudo apt install openssl"

if ! docker compose version &>/dev/null; then
  echo -e "${RED}✗ Docker Compose v2 fehlt.${NC}"
  echo "  https://docs.docker.com/compose/install/"
  exit 1
fi

echo -e "${GREEN}✓ Docker $(docker --version | grep -oP '\d+\.\d+\.\d+' | head -1)${NC}"
echo -e "${GREEN}✓ Docker Compose $(docker compose version --short 2>/dev/null || echo 'v2')${NC}"
echo ""

# ── Bestehende .env schützen ──────────────────────────────────────────────────
if [ -f ".env" ]; then
  read -rp "⚠  .env existiert bereits. Überschreiben? [j/N] " OW
  [[ "$OW" =~ ^[jJ]$ ]] || { echo "Abgebrochen."; exit 0; }
fi

# ── Konfiguration abfragen ────────────────────────────────────────────────────
echo -e "${CYAN}── Server ──────────────────────────────────────────────────${NC}"
read -rp "  Server-IP oder Domain [localhost]: " SERVER_HOST
SERVER_HOST=${SERVER_HOST:-localhost}

read -rp "  Frontend-Port [3001]: " FRONTEND_PORT
FRONTEND_PORT=${FRONTEND_PORT:-3001}

echo ""
echo -e "${CYAN}── SelectLine API ──────────────────────────────────────────${NC}"
read -rp "  API-URL (z.B. http://192.168.1.50:5001/api/v1): " SL_URL
read -rp "  Benutzername: " SL_USER
read -rsp "  Passwort: " SL_PASS; echo ""
read -rp "  Mandant: " SL_MANDANT
read -rp "  AppKey (leer lassen, falls nicht benötigt): " SL_APPKEY
read -rp "  SSL-Zertifikat ignorieren? [j/N]: " SL_SSL
SL_SSL=$([[ "$SL_SSL" =~ ^[jJ]$ ]] && echo "true" || echo "false")

# ── JWT-Secret generieren ─────────────────────────────────────────────────────
JWT_SECRET=$(openssl rand -hex 32)
UPDATER_TOKEN=$(openssl rand -hex 24)

# ── .env schreiben ────────────────────────────────────────────────────────────
cat > .env <<EOF
# ── Sicherheit ────────────────────────────────────────────────────────────────
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRES_IN=8h
AUTO_LOGOUT_MINUTES=60

# ── URLs ──────────────────────────────────────────────────────────────────────
FRONTEND_URL=http://${SERVER_HOST}:${FRONTEND_PORT}
FRONTEND_PORT=${FRONTEND_PORT}

# ── SelectLine ────────────────────────────────────────────────────────────────
SELECTLINE_API_URL=${SL_URL}
SELECTLINE_USERNAME=${SL_USER}
SELECTLINE_PASSWORD=${SL_PASS}
SELECTLINE_MANDANT=${SL_MANDANT}
SELECTLINE_APP_KEY=${SL_APPKEY}
SELECTLINE_IGNORE_SSL=${SL_SSL}

# Repo für die Versionsprüfung unter Einstellungen → Application
GITHUB_REPO=mauschi799/stockcheck
GITHUB_TOKEN=

# ── Updater-Container (Version aktualisieren in der App) ──────────────────────
UPDATER_TOKEN=${UPDATER_TOKEN}
EOF

echo ""
echo -e "${GREEN}✓ .env erstellt${NC}"

# ── Docker Build & Start ──────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}── Container werden gebaut ─────────────────────────────────${NC}"
export GIT_COMMIT=$(git rev-parse HEAD 2>/dev/null || echo unknown)
export BUILD_DATE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
docker compose build --no-cache

echo ""
echo -e "${CYAN}── Container werden gestartet ──────────────────────────────${NC}"
docker compose up -d

# ── Warten bis MongoDB bereit ist ────────────────────────────────────────────
echo ""
echo -n "  Warte auf MongoDB"
for i in {1..30}; do
  docker exec stockcheck-mongo mongosh --quiet --eval "db.adminCommand('ping')" &>/dev/null && break
  echo -n "."
  sleep 2
done
echo ""
echo -e "${GREEN}✓ MongoDB bereit${NC}"

# ── Erster Admin-Benutzer ─────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}── Erster Admin-Benutzer ───────────────────────────────────${NC}"
read -rp "  Benutzername [admin]: " ADMIN_USER;  ADMIN_USER=${ADMIN_USER:-admin}
read -rp "  Anzeigename [Administrator]: " ADMIN_NAME; ADMIN_NAME=${ADMIN_NAME:-Administrator}
while true; do
  read -rsp "  PIN (4–8 Ziffern): " ADMIN_PIN; echo ""
  [[ "$ADMIN_PIN" =~ ^[0-9]{4,8}$ ]] && break
  echo -e "  ${YELLOW}Bitte 4 bis 8 Ziffern eingeben.${NC}"
done

# Werte per Umgebungsvariable übergeben (nicht in den JS-Code einsetzen)
docker exec -e ADMIN_USER="$ADMIN_USER" -e ADMIN_NAME="$ADMIN_NAME" -e ADMIN_PIN="$ADMIN_PIN" stockcheck-backend node -e "
const mongoose = require('mongoose');
mongoose.connect('mongodb://mongodb:27017/stockcheck').then(async () => {
  const User = require('./src/models/User');
  const username = process.env.ADMIN_USER.toLowerCase();
  const exists = await User.findOne({ username });
  if (exists) { console.log('  Benutzer existiert bereits.'); process.exit(0); }
  await User.create({ name: process.env.ADMIN_NAME, username, pin: process.env.ADMIN_PIN, role: 'administrator', isActive: true });
  console.log('  Admin-Benutzer erstellt.');
  process.exit(0);
}).catch(e => { console.error(e.message); process.exit(1); });
"

# ── Fertig ────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}══════════════════════════════════════════════════════════${NC}"
echo -e "${BOLD}${GREEN}  ✓ Installation abgeschlossen!${NC}"
echo -e "${BOLD}${GREEN}══════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "  ${BOLD}Frontend:${NC}  http://${SERVER_HOST}:${FRONTEND_PORT}"
echo ""
echo -e "  ${BOLD}Login:${NC}     ${ADMIN_USER}"
echo ""
echo -e "  ${CYAN}Logs:${NC}      docker compose logs -f"
echo -e "  ${CYAN}Stoppen:${NC}   docker compose down"
echo -e "  ${CYAN}Update:${NC}    ./update.sh"
echo ""
