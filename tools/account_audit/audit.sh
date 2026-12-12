#!/usr/bin/env bash
# v77.1 — lance le vérificateur Elixir des comptes, sans installation manuelle.
#
#   ./tools/account_audit/audit.sh --file ~/sauvegarde-comptes.json
#   ./tools/account_audit/audit.sh --file appareil.json --cloud cloud.json --json
#
# Deux chemins de compilation : `mix escript.build` quand Mix est disponible,
# sinon une compilation directe avec `elixirc` (utile quand Erlang est construit
# sans OpenSSL, donc sans l’application `crypto` dont Mix a besoin).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"

if [ -x "$HERE/account_audit" ]; then
  exec "$HERE/account_audit" "$@"
fi

if ! command -v elixir >/dev/null 2>&1; then
  cat >&2 <<'MSG'
Elixir n’est pas installé sur cette machine.

Installation rapide :
  • Debian / Ubuntu : sudo apt install elixir
  • macOS (Homebrew) : brew install elixir
  • Windows : https://elixir-lang.org/install.html

L’outil ne demande aucune dépendance : `mix deps.get` est inutile.
MSG
  exit 1
fi

cd "$HERE"

crypto_disponible() {
  elixir -e 'case Application.ensure_all_started(:crypto) do
               {:ok, _} -> System.halt(0)
               _ -> System.halt(1)
             end' >/dev/null 2>&1
}

if command -v mix >/dev/null 2>&1 && crypto_disponible; then
  mix escript.build >/dev/null
  exec "$HERE/account_audit" "$@"
fi

mkdir -p ebin
elixirc lib/account_audit.ex lib/account_audit/cli.ex -o ebin >/dev/null
exec elixir -pa ebin -e 'AccountAudit.CLI.main(System.argv())' -- "$@"
