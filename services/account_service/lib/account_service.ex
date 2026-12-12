defmodule AccountService do
  @moduledoc """
  Configuration et constantes du service de comptes (v78.0).

  Toute la configuration vient de l’environnement : **aucun secret dans le
  dépôt**, aucune valeur par défaut permissive. Si le jeton d’accès est absent
  ou trop court, le service refuse de démarrer.
  """

  @version "1.0.0"
  @api_version "v1"
  @max_body_bytes 512 * 1024
  @min_token_length 24

  def version, do: @version
  def api_version, do: @api_version
  def max_body_bytes, do: @max_body_bytes
  def min_token_length, do: @min_token_length

  @doc "Port d’écoute (défaut : 8080)."
  def port do
    case Integer.parse(System.get_env("PORT") || "") do
      {port, ""} when port > 0 and port < 65_536 -> port
      _ -> 8080
    end
  end

  @doc """
  Jeton porteur attendu (`SERVICE_TOKEN`). `nil` si absent ou trop court :
  le démarrage doit alors échouer explicitement.
  """
  def service_token do
    case System.get_env("SERVICE_TOKEN") do
      token when is_binary(token) ->
        if String.length(token) >= @min_token_length, do: token, else: nil

      _ ->
        nil
    end
  end

  @doc "URL Supabase (sans barre finale), ou `nil` si non configurée."
  def supabase_url do
    case System.get_env("SUPABASE_URL") do
      nil -> nil
      "" -> nil
      url -> String.trim_trailing(url, "/")
    end
  end

  @doc "Clé de service Supabase — jamais journalisée, jamais renvoyée par l’API."
  def supabase_key do
    case System.get_env("SUPABASE_SERVICE_ROLE_KEY") do
      nil -> nil
      "" -> nil
      key -> key
    end
  end

  @doc "Vrai quand le service peut réellement écrire dans Supabase."
  def supabase_configured?, do: not is_nil(supabase_url()) and not is_nil(supabase_key())

  @doc "Fuseau des horodatages renvoyés : toujours UTC, seconde près."
  def now_iso do
    DateTime.utc_now() |> DateTime.truncate(:second) |> DateTime.to_iso8601()
  end
end
