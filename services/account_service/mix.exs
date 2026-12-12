defmodule AccountService.MixProject do
  @moduledoc """
  v78.0 — Service Elixir de réconciliation et de réinsertion des comptes.

  **Aucune dépendance Hex** : uniquement Elixir et Erlang/OTP (`:inets`, `:ssl`,
  `:logger`). Le noyau de vérification est partagé avec `tools/account_audit`
  (même code, donc mêmes règles) et le service n’écrit jamais de mot de passe.

  Démarrage local :

      mix run --no-halt

  Production :

      MIX_ENV=prod mix release
  """
  use Mix.Project

  def project do
    [
      app: :account_service,
      version: "1.0.0",
      elixir: "~> 1.15",
      start_permanent: false,
      deps: deps(),
      releases: releases(),
      elixirc_paths: elixirc_paths()
    ]
  end

  def application do
    [
      extra_applications: [:logger, :inets, :ssl],
      mod: {AccountService.Application, []}
    ]
  end

  # Le noyau d’audit est le même fichier que l’outil en ligne de commande :
  # une seule implémentation de la règle de fusion, deux usages.
  defp elixirc_paths do
    ["lib", Path.expand("../../tools/account_audit/lib")]
  end

  defp deps, do: []

  defp releases do
    [
      account_service: [
        include_executables_for: [:unix],
        applications: [account_service: :permanent]
      ]
    ]
  end
end
