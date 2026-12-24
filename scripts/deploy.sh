#!/usr/bin/env bash
# Публикация на свой сервер. Сборка идет на этом компьютере, на сервер уезжает готовая папка.
#
#   DEPLOY_HOST=root@адрес SITE_URL=https://адрес-сайта bash scripts/deploy.sh          опубликовать HEAD
#   DEPLOY_HOST=root@адрес SITE_URL=https://адрес-сайта bash scripts/deploy.sh rollback вернуть прошлый выпуск
#
# Необязательно: DEPLOY_KEY (путь к ключу ssh), DEPLOY_REF (коммит вместо HEAD),
# SOURCE_DIR (готовая копия исходников вместо коммита).
# Незакоммиченные правки не публикуются. Секреты не нужны: они лежат на сервере в /opt/dogovorilis/.env.
set -euo pipefail

: "${DEPLOY_HOST:?Укажите DEPLOY_HOST, например root@203.0.113.10}"
: "${SITE_URL:?Укажите SITE_URL, например https://example.com}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP=/opt/dogovorilis
KEEP=5 # сколько выпусков хранить
SSH=(ssh -o BatchMode=yes)
if [ -n "${DEPLOY_KEY:-}" ]; then SSH+=(-i "$DEPLOY_KEY"); fi

remote() { "${SSH[@]}" "$DEPLOY_HOST" "APP=$APP KEEP=$KEEP bash -euo pipefail -s -- $*"; }

# Переключает ссылку current. Приложение не ответило за 30 секунд: возвращает прежний выпуск.
switch_release() {
  remote "$1" <<'REMOTE'
target="$1"
previous="$(readlink "$APP/current" || true)"
if [ "$target" = rollback ]; then
  target="$(ls -1 "$APP/releases" | awk -v now="$(basename "$previous")" '$0 < now' | tail -n 1)"
  [ -n "$target" ] || { echo "Более раннего выпуска нет"; exit 1; }
fi
[ -f "$APP/releases/$target/server.js" ] || { echo "Выпуск $target неполный"; exit 1; }

start() { ln -sfn "$1" "$APP/current.new" && mv -T "$APP/current.new" "$APP/current" && systemctl restart dogovorilis; }
healthy() {
  for _ in $(seq 30); do
    curl -fsS -o /dev/null -m 5 http://127.0.0.1:3320/ 2>/dev/null && return 0
    sleep 1
  done
  return 1
}

start "releases/$target"
if ! healthy; then
  echo "Выпуск $target не отвечает"
  journalctl -u dogovorilis -n 20 --no-pager
  if [ -n "$previous" ]; then start "$previous"; echo "Вернули $previous"; fi
  exit 1
fi
echo "Работает выпуск $target"

ls -1 "$APP/releases" | head -n "-$KEEP" | while read -r old; do
  [ "$old" = "$target" ] || rm -rf -- "${APP:?}/releases/${old:?}"
done
REMOTE
}

check_site() {
  curl -fsS -o /dev/null -m 20 "$SITE_URL/" && echo "Сайт открывается: $SITE_URL"
}

if [ "${1:-}" = rollback ]; then
  switch_release rollback
  check_site
  exit
fi

# ---------- Сборка в отдельной папке, чтобы не мешать npm run dev ----------

BUILD="$(mktemp -d)"
trap 'cd "$ROOT"; rm -rf -- "${BUILD:?}"' EXIT
if [ -n "${SOURCE_DIR:-}" ]; then
  VERSION=copy
  tar -C "$SOURCE_DIR" --exclude=./node_modules --exclude=./.next --exclude=./.git --exclude='./.env*' -cf - . | tar -xf - -C "$BUILD"
else
  VERSION="$(git -C "$ROOT" rev-parse --short "${DEPLOY_REF:-HEAD}")"
  git -C "$ROOT" archive "${DEPLOY_REF:-HEAD}" | tar -xf - -C "$BUILD"
fi
RELEASE="$(date -u +%Y%m%d-%H%M%S)-$VERSION"

# В страницу при сборке записываются только открытые переменные. Секретные в сборку не попадают.
if [ -f "$ROOT/.env.local" ]; then
  grep -E '^NEXT_PUBLIC_[A-Z_]+=' "$ROOT/.env.local" | tr -d '\r' > "$BUILD/.env.production.local" || true
fi

cd "$BUILD"
npm ci --no-audit --no-fund
# Полный адрес нужен картинке, которую мессенджер показывает у ссылки.
SITE_URL="$SITE_URL" npm run build
[ -f .next/standalone/server.js ] || { echo 'Нет .next/standalone: проверьте output: "standalone" в next.config.ts'; exit 1; }
cp -r .next/static .next/standalone/.next/static
if [ -d public ]; then cp -r public .next/standalone/public; fi

# ---------- Загрузка и переключение ----------

# -h: вместо ссылок кладем сами файлы, ссылки с Windows на Linux не работают.
# sharp собран под эту систему и на сервере не нужен: обработка картинок выключена в next.config.ts.
tar -C .next/standalone -h --exclude='./.env*' --exclude=./node_modules/sharp --exclude=./node_modules/@img -czf - . |
  "${SSH[@]}" "$DEPLOY_HOST" "set -e; d=$APP/releases/$RELEASE; mkdir -p \$d; tar -xzf - -C \$d --no-same-owner; chmod -R u=rwX,go=rX \$d"

switch_release "$RELEASE"
check_site
