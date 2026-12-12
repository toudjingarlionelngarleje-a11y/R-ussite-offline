defmodule AccountService.Application do
  @moduledoc """
  Arbre de supervision du service.

  Trois enfants : la file de demandes (`AccountService.Queue`), le serveur HTTP
  et un petit superviseur de tâches pour les envois. Le service refuse de
  démarrer sans `SERVICE_TOKEN` : une erreur de configuration doit être visible
  et bloquante, jamais silencieuse.
  """

  use Application
  require Logger

  @impl true
  def start(_type, _args) do
    token = AccountService.service_token()

    if is_nil(token) do
      Logger.error(
        "SERVICE_TOKEN absent ou inférieur à #{AccountService.min_token_length()} caractères : " <>
          "le service ne démarre pas."
      )

      {:error, :missing_service_token}
    else
      children = [
        {AccountService.Queue, []},
        {AccountService.HTTP, []}
      ]

      opts = [strategy: :one_for_one, name: AccountService.Supervisor]

      Logger.info(
        "Service de comptes #{AccountService.version()} — Supabase configuré : " <>
          "#{AccountService.supabase_configured?()}"
      )

      Supervisor.start_link(children, opts)
    end
  end
end
