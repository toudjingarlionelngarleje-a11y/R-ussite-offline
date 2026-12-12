#!/usr/bin/env bash
# v78.2 — lance les tests du vérificateur de comptes sans Mix.
#
# Même principe que `services/account_service/test.sh` : le vérificateur n’a
# aucune dépendance Hex, donc le compilateur Elixir suffit. Utile en CI, où
# `mix test` peut échouer si Erlang est construit sans OpenSSL (`crypto`), et
# utile sur un poste où Mix n’est pas installé.
#
#   bash tools/account_audit/test.sh
#   npm run test:elixir
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
EBIN="${TMPDIR:-/tmp}/account_audit_ebin"

export LANG="${LANG:-C.UTF-8}"
export LC_ALL="${LC_ALL:-C.UTF-8}"
export ELIXIR_ERL_OPTIONS="${ELIXIR_ERL_OPTIONS:-+fnu}"

command -v elixirc >/dev/null 2>&1 || {
  echo "elixirc introuvable : installez Elixir 1.15+ (ou utilisez « mix test »)."
  exit 1
}

echo "→ compilation (vérificateur de comptes)"
rm -rf "$EBIN" && mkdir -p "$EBIN"

cd "$HERE"
elixirc $(find lib -name '*.ex' | sort) -o "$EBIN"

echo "→ exécution des tests"
elixir -pa "$EBIN" test/run_tests.exs
