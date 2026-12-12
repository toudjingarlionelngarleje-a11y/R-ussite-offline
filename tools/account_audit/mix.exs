defmodule AccountAudit.MixProject do
  @moduledoc """
  v77.1 — Vérificateur Elixir des comptes de Réussite Offline.

  Projet **sans aucune dépendance** : uniquement la bibliothèque standard
  d’Elixir (1.15+) et d’Erlang/OTP. `mix deps.get` n’est jamais nécessaire,
  ce qui permet de l’exécuter hors ligne, y compris sur un poste sans accès à
  Hex.pm.
  """
  use Mix.Project

  def project do
    [
      app: :account_audit,
      version: "1.0.0",
      elixir: "~> 1.15",
      start_permanent: false,
      deps: [],
      escript: escript(),
      description: "Vérification et rapprochement des sauvegardes de comptes"
    ]
  end

  def application do
    [extra_applications: []]
  end

  defp escript do
    [main_module: AccountAudit.CLI, name: "account_audit", path: "account_audit"]
  end
end
