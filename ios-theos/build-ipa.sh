#!/usr/bin/env bash
# Compila la app iOS (WKWebView + web app) en Linux usando Docker + Theos,
# sin Mac, sin cuenta de desarrollador y sin API keys.
# Uso: ./build-ipa.sh [--build]   (--build recompila antes la web con Vite)
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
IMAGE="${THEOS_IMAGE:-xkou/theos:4}"

if [ "${1:-}" = "--build" ]; then
  (cd "$ROOT" && npm run build)
fi

if [ ! -f "$ROOT/dist/index.html" ]; then
  echo "Falta dist/index.html. Ejecuta antes: npm run build" >&2
  exit 1
fi

echo "==> Copiando recursos web e iconos al bundle..."
mkdir -p Resources
find Resources -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp icons/*.png Resources/
cp -a "$ROOT/dist/." Resources/

echo "==> Compilando con Theos (Docker: $IMAGE)..."
docker run --rm \
  -e THEOS=/root/theos \
  -e PATH=/root/theos/toolchain/linux/iphone/bin:/root/theos/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  -v "$PWD":/work -w /work "$IMAGE" bash -lc 'make clean && make -j4' 2>&1 | tee /tmp/coinwallet-theos-build.log

APP="$(find .theos -type d -path '*/Applications/CoinWallet.app' | head -1 || true)"
if [ -z "$APP" ]; then
  APP="$(find .theos -type d -name 'CoinWallet.app' | head -1 || true)"
fi
if [ -z "$APP" ] || [ ! -f "$APP/CoinWallet" ]; then
  echo "No se encontró CoinWallet.app compilado" >&2
  find .theos -maxdepth 5 -type d | head -40 >&2
  exit 1
fi
echo "==> App compilada: $APP"

rm -rf build
mkdir -p build/Payload
cp -a "$APP" build/Payload/CoinWallet.app

# Asegura Info.plist en la raíz del bundle (algunas versiones de Theos lo dejan en Resources)
if [ ! -f build/Payload/CoinWallet.app/Info.plist ]; then
  cp Info.plist build/Payload/CoinWallet.app/Info.plist
fi

OUT="$ROOT/CoinWallet.ipa"
rm -f "$OUT"
(cd build && zip -qry "$OUT" Payload)
echo "==> IPA creado: $OUT"
ls -lh "$OUT"
