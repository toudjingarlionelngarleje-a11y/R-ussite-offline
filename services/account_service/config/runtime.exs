import Config

# v78.0 — configuration lue **au démarrage**, à partir de l’environnement.
# Aucune valeur secrète n’est écrite ici : `SERVICE_TOKEN`,
# `SUPABASE_SERVICE_ROLE_KEY` restent des variables (Fly secrets, Render env).

level =
  case System.get_env("LOG_LEVEL") do
    "debug" -> :debug
    "warning" -> :warning
    "error" -> :error
    _ -> :info
  end

config :logger, level: level

if config_env() == :prod and is_nil(System.get_env("SERVICE_TOKEN")) do
  IO.warn(
    "SERVICE_TOKEN absent : le service refusera de démarrer (c’est voulu). " <>
      "Définissez-le avec `fly secrets set SERVICE_TOKEN=…`."
  )
end
