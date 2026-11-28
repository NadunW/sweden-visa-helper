#!/usr/bin/env bash
# Downloads the official fillable PDF forms into app/forms/ so the app can pre-fill them.
# Not fatal: if a download fails, the app falls back to the official URL at runtime
# and tests fall back to stand-in PDFs with the same field names.
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p app/forms
fetch() {
  local out="app/forms/$1.pdf" url="$2"
  if curl -fsSL --retry 3 --max-time 60 -A "Mozilla/5.0 (sweden-visa-helper build)" -o "$out.tmp" "$url" \
     && head -c 4 "$out.tmp" | grep -q '%PDF'; then
    mv "$out.tmp" "$out"; echo "Downloaded form $1 ($(wc -c < "$out") bytes)"
  else
    rm -f "$out.tmp"; echo "::warning::Could not download form $1 from $url"
  fi
}
fetch 241011 "https://www.migrationsverket.se/download/18.2cd2e409193b84c506a3624e/1738228006294/241011_Inbjudan_en.pdf"
fetch 119031 "https://assets.ctfassets.net/xxg4p8gt3sg6/1bgBfBR18DvGYHd9bhvFpE/de669d6afd5657f806bbbcce23209f86/sweden-visa-application-form-english.pdf"
