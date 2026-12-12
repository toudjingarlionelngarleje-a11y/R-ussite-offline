#!/usr/bin/env bash
# v78.0 — lance les tests du service de comptes sans Mix.
#
# Pourquoi sans Mix ? Le service n’a **aucune dépendance Hex** : il suffit du
# compilateur Elixir. Sur une machine où Mix fonctionne, `mix test` fait la même
# chose (un `test/test_helper.exs` est fourni pour cela).
#
#   bash services/account_service/test.sh
#   npm run service:test
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
EBIN="${TMPDIR:-/tmp}/account_service_ebin"

export LANG="${LANG:-C.UTF-8}"
export LC_ALL="${LC_ALL:-C.UTF-8}"
export ELIXIR_ERL_OPTIONS="${ELIXIR_ERL_OPTIONS:-+fnu}"

command -v elixirc >/dev/null 2>&1 || {
  echo "elixirc introuvable : installez Elixir 1.15+ (ou utilisez \`mix test\`)."
  exit 1
}

echo "→ compilation (noyau d’audit partagé + service)"
rm -rf "$EBIN" && mkdir -p "$EBIN"

cd "$HERE"
elixirc "$ROOT/tools/account_audit/lib/account_audit.ex" \
        "$ROOT/tools/account_audit/lib/account_audit/cli.ex" \
        $(find lib -name '*.ex' | sort) -o "$EBIN"

echo "→ exécution des tests"
elixir -pa "$EBIN" test/run_tests.exs
