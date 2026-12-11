#!/usr/bin/env bash
# Une solo un Pull Request cuando todas sus revisiones están en verde y luego dispara la
# actualización automática de README.md en main.
#
# Antes de unir, el bot deja una aprobación («Approve») en el PR.
#
# No se une solo (espera el «Merge» manual con un aviso en el PR):
#   - un PR marcado como «Alto riesgo»;
#   - un PR que cambia las reglas del propio robot (.github/ o scripts/).
#
# Variables: GH_TOKEN (une), APROBAR_TOKEN (aprueba; por defecto GH_TOKEN), REPO (dueño/repo),
# BRANCH (rama del PR), SHA (commit revisado).
# Con SOLO_REVISAR=1 muestra qué haría sin unir ni comentar.
set -euo pipefail

OWNER="${REPO%%/*}"
SOLO_REVISAR="${SOLO_REVISAR:-}"

OBLIGATORIAS=(
  "Validación del proyecto (CI)"
  "Clasificación del PR"
  "Validar README en PR"
)

DELICADAS='^(\.github/|scripts/)'

decir() { echo "$*"; }

avisar_una_vez() {
  local marca="<!-- unir-solo:$1 -->" texto="$2"
  if [ -n "$SOLO_REVISAR" ]; then
    decir "[solo revisar] comentaría: $texto"
    return
  fi
  if gh api "repos/$REPO/issues/$N/comments?per_page=100" --jq '.[].body' | grep -qF "$marca"; then
    return
  fi
  gh api "repos/$REPO/issues/$N/comments" -f body="$texto

$marca" >/dev/null
}

case "$BRANCH" in
  develop|agente/*|fase*/*|feat/*|fix/*|docs/*|mejoras/*|ci/*) ;;
  *)
    decir "La rama $BRANCH no se une sola (solo develop, agente/, fase*/, feat/, fix/, docs/, mejoras/ y ci/)."
    exit 0
    ;;
esac

PR="$(gh api "repos/$REPO/pulls?head=$OWNER:$BRANCH&state=open" --jq '.[0] // empty')"
[ -n "$PR" ] || { decir "La rama $BRANCH no tiene un PR abierto."; exit 0; }
N="$(jq -r .number <<<"$PR")"
HEAD="$(jq -r .head.sha <<<"$PR")"
[ "$(jq -r .head.repo.full_name <<<"$PR")" = "$REPO" ] || { decir "PR #$N viene de otro repositorio: no se une solo."; exit 0; }
[ "$(jq -r .draft <<<"$PR")" = "false" ] || { decir "PR #$N es un borrador."; exit 0; }
if [ -n "${SHA:-}" ] && [ "$SHA" != "$HEAD" ]; then
  decir "PR #$N ya tiene commits más nuevos (${HEAD:0:7}); se decide cuando terminen sus revisiones."
  exit 0
fi

REVISIONES="$(gh api "repos/$REPO/commits/$HEAD/check-runs?per_page=100&filter=all" \
  --jq '[.check_runs[] | {name, status, conclusion, id}] | group_by(.name) | map(max_by(.id))')"
PENDIENTES="$(jq -r '[.[] | select(.status != "completed") | .name] | join(", ")' <<<"$REVISIONES")"
[ -z "$PENDIENTES" ] || { decir "PR #$N: faltan por terminar: $PENDIENTES"; exit 0; }

MALAS="$(jq -r '[.[] | select((.conclusion // "") | IN("success", "skipped", "neutral") | not) | .name] | join(", ")' <<<"$REVISIONES")"
[ -z "$MALAS" ] || { decir "PR #$N: revisiones en rojo: $MALAS. No se une."; exit 0; }

for nombre in "${OBLIGATORIAS[@]}"; do
  ok="$(jq -r --arg n "$nombre" '[.[] | select(.name == $n and .conclusion == "success")] | length' <<<"$REVISIONES")"
  [ "$ok" = "1" ] || { decir "PR #$N: aún no está en verde la revisión «$nombre»."; exit 0; }
done
decir "PR #$N: todas las revisiones en verde."

CUERPO="$(jq -r '.body // ""' <<<"$PR")"
if printf '%s' "$CUERPO" | grep -qE '^- \[[xX]\] \*\*Alto riesgo\*\*'; then
  avisar_una_vez "alto-riesgo" "Todas las revisiones están en verde. Este PR está marcado como **Alto riesgo**, así que **no se une solo**: revísalo y pulsa «Merge» para integrarlo."
  exit 0
fi

ARCHIVOS="$(gh api "repos/$REPO/pulls/$N/files?per_page=100" --jq '.[].filename')"
# shellcheck disable=SC2016
TOCA="$(printf '%s\n' "$ARCHIVOS" | grep -E "$DELICADAS" | head -5 | sed 's/^/- `/; s/$/`/' || true)"
if [ -n "$TOCA" ]; then
  avisar_una_vez "zona-delicada" "Todas las revisiones están en verde, pero este PR cambia las reglas de la automatización (\`.github/\` o \`scripts/\`), así que **no se une solo**:
$TOCA

Revísalo y pulsa «Merge» para integrarlo."
  exit 0
fi

if [ -n "$SOLO_REVISAR" ]; then
  decir "[solo revisar] uniría el PR #$N y dispararía actualizar-readme.yml."
  exit 0
fi

# Aprobación automática: deja constancia de que todas las pruebas pasaron. Requiere
# «Allow GitHub Actions to create and approve pull requests» (Settings → Actions → General).
if ! GH_TOKEN="${APROBAR_TOKEN:-$GH_TOKEN}" gh api "repos/$REPO/pulls/$N/reviews" --jq '.[] | select(.user.login == "github-actions[bot]" and .state == "APPROVED") | .commit_id' | grep -qx "$HEAD"; then
  if GH_TOKEN="${APROBAR_TOKEN:-$GH_TOKEN}" gh api -X POST "repos/$REPO/pulls/$N/reviews" -f commit_id="$HEAD" -f event=APPROVE \
      -f body="✅ Aprobado automáticamente: CI, clasificación y README en verde para \`${HEAD:0:7}\`." >/dev/null 2>&1; then
    decir "PR #$N aprobado automáticamente."
  else
    decir "::warning::No pude aprobar el PR #$N (revisa «Allow GitHub Actions to create and approve pull requests»). Intento unirlo igual."
  fi
fi

if ! ERROR="$(gh api -X PUT "repos/$REPO/pulls/$N/merge" -f merge_method=merge -f sha="$HEAD" 2>&1)"; then
  avisar_una_vez "no-pude-unir-${HEAD:0:7}" "Todas las revisiones están en verde, pero no pude unir este PR solo. GitHub respondió: \`$(printf '%s' "$ERROR" | head -c 300)\`

Revísalo y pulsa «Merge» a mano."
  exit 1
fi
decir "PR #$N unido automáticamente."

avisar_una_vez "unido-${HEAD:0:7}" "✅ Todas las validaciones pasaron en verde y este PR se unió automáticamente a \`main\`."

gh api -X POST "repos/$REPO/actions/workflows/actualizar-readme.yml/dispatches" -f ref=main >/dev/null 2>&1 || true
decir "Actualización automática de README.md solicitada en main tras PR #$N."
