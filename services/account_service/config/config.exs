import Config

# v78.0 — configuration statique : rien de secret ici, tout vient de
# l’environnement (voir `config/runtime.exs` et `AccountService`).
config :logger, :default_formatter,
  format: "$time [$level] $message\n",
  metadata: []

config :logger, level: :info
