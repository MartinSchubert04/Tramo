#!/usr/bin/env bash
# Sube archivos al Release del tag actual (vX.Y.Z), creandolo si todavia no existe (como en Haze).
#
#   bash .github/scripts/release.sh 0.2.0 Tramo-0.2.0-android.apk latest-android.json
set -euo pipefail

V="$1"
shift
TAG="$GITHUB_REF_NAME"

cat > notas.md <<NOTAS
**Android:** bajá \`Tramo-$V-android.apk\` en el celular y abrilo. Android va a pedir permiso para instalar apps de esta fuente.

Si ya tenés Tramo, se actualiza desde la app (Settings → Update, o sola al abrirla).

Las claves de las APIs quedan en el celular: no hace falta volver a cargarlas al actualizar.
NOTAS

if ! gh release view "$TAG" >/dev/null 2>&1; then
  gh release create "$TAG" --title "Tramo $V" --notes-file notas.md || gh release view "$TAG" >/dev/null
fi
# Primero el APK y despues latest-android.json: si suben juntos, el JSON (chico) termina antes y
# la app encuentra una version nueva cuyo APK todavia no existe (404 al actualizar).
APKS=()
JSONS=()
for f in "$@"; do
  case "$(basename "$f")" in
    latest*.json) JSONS+=("$f") ;;
    *) APKS+=("$f") ;;
  esac
done
if [ ${#APKS[@]} -gt 0 ]; then gh release upload "$TAG" "${APKS[@]}" --clobber; fi
if [ ${#JSONS[@]} -gt 0 ]; then gh release upload "$TAG" "${JSONS[@]}" --clobber; fi
