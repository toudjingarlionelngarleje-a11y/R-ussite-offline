# v78.0 — image du service de comptes (Elixir/Phoenix non requis : OTP pur).
#
# Particularité assumée : **aucune dépendance Hex**, donc pas de `mix deps.get`
# ni de `mix.lock`. Le noyau d’audit est partagé avec l’outil en ligne de
# commande via `../../tools/account_audit/lib`, d’où la conservation de
# l’arborescence du dépôt dans l’image de construction.
#
# Construction (depuis la racine du dépôt) :
#
#   docker build \
#     -f services/account_service/Dockerfile \
#     -t reussite/account-service:1.0.0 .
#
# Exécution :
#
#   docker run --rm -p 8080:8080 \
#     -e SERVICE_TOKEN=… \
#     -e SUPABASE_URL=https://<projet>.supabase.co \
#     -e SUPABASE_SERVICE_ROLE_KEY=… \
#     reussite/account-service:1.0.0

ARG ELIXIR_IMAGE=hexpm/elixir:1.18.4-erlang-27.3-debian-bookworm-slim

FROM ${ELIXIR_IMAGE} AS build

ENV MIX_ENV=prod \
    LANG=C.UTF-8

WORKDIR /app

# Le service dépend du noyau partagé : on copie les deux dossiers en gardant
# les chemins relatifs attendus par `mix.exs`.
COPY tools/account_audit/lib /app/tools/account_audit/lib
COPY services/account_service /app/services/account_service

WORKDIR /app/services/account_service

RUN mix local.hex --force --if-missing 2>/dev/null || true \
 && mix local.rebar --force --if-missing 2>/dev/null || true \
 && mix compile --warnings-as-errors=false \
 && mix release --overwrite

FROM debian:bookworm-slim AS runtime

ENV LANG=C.UTF-8 \
    PORT=8080 \
    RELEASE_DISTRIBUTION=none \
    RELEASE_NODE=account_service

# `:ssl` a besoin des certificats racine et des bibliothèques OpenSSL pour
# joindre Supabase en HTTPS.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates libssl3 openssl curl \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --create-home --shell /usr/sbin/nologin app

WORKDIR /app

COPY --from=build --chown=app:app /app/services/account_service/_build/prod/rel/account_service /app

USER app

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/health" >/dev/null || exit 1

CMD ["/app/bin/account_service", "start"]
