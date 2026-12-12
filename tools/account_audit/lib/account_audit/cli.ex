defmodule AccountAudit.CLI do
  @moduledoc """
  Interface en ligne de commande du vérificateur de comptes.

      account_audit --file sauvegarde-comptes.json
      account_audit --file sauvegarde-comptes.json --json --strict
      account_audit --file appareil.json --cloud cloud.json

  Codes de sortie :

    * `0` — sauvegarde complète et cohérente ;
    * `1` — erreur d’usage ou fichier illisible ;
    * `2` — anomalies détectées (ou avertissements avec `--strict`).
  """

  alias AccountAudit

  @usage """
  account_audit — vérification des comptes Réussite Offline (v77.1)

  Utilisation :
    account_audit --file <export.json> [--cloud <cloud.json>] [options]

  Options :
    --file <chemin>     Export « Télécharger la sauvegarde » produit par l’application
    --cloud <chemin>    Export du Cloud (profils) pour un rapprochement appareil / Cloud
    --json              Rapport JSON (au lieu du texte français)
    --strict            Les avertissements comptent aussi comme des anomalies
    --version           Affiche la version de l’outil
    --help              Affiche cette aide

  Codes de sortie : 0 = conforme, 1 = usage ou lecture, 2 = anomalie.
  """

  @doc "Point d’entrée de l’escript."
  def main(argv) do
    case run(argv) do
      {:ok, output, code} ->
        IO.puts(output)
        System.halt(code)

      {:error, message} ->
        IO.puts(:stderr, message)
        System.halt(1)
    end
  end

  @doc """
  Exécute la commande sans quitter le processus (utilisé par les tests).

  Renvoie `{:ok, sortie, code}` ou `{:error, message}`.
  """
  def run(argv) do
    {opts, rest, invalid} =
      OptionParser.parse(argv,
        strict: [
          file: :string,
          cloud: :string,
          json: :boolean,
          strict: :boolean,
          help: :boolean,
          version: :boolean
        ]
      )

    cond do
      invalid != [] ->
        {:error, "Option inconnue : #{inspect(invalid)}. Utilise --help."}

      rest != [] ->
        {:error, "Argument inattendu : #{inspect(rest)}. Utilise --help."}

      opts[:help] ->
        {:ok, String.trim_trailing(@usage), 0}

      opts[:version] ->
        {:ok, "account_audit #{AccountAudit.version()}", 0}

      is_nil(opts[:file]) and is_nil(opts[:cloud]) ->
        {:error, "Indique au moins --file <export.json>. Utilise --help."}

      true ->
        executer(opts)
    end
  end

  defp executer(opts) do
    with {:ok, device} <- charger(opts[:file], "appareil"),
         {:ok, cloud} <- charger(opts[:cloud], "cloud") do
      json? = opts[:json] == true
      strict? = opts[:strict] == true

      {report, code} = analyser(device, cloud, strict?)

      sortie =
        if json?,
          do: encode(report),
          else: AccountAudit.format_text(report)

      {:ok, sortie, code}
    end
  end

  defp analyser(nil, %{payload: payload, path: path}, strict?) do
    report = AccountAudit.audit(payload, source: "cloud · #{Path.basename(path)}")
    {report, AccountAudit.exit_code(report, strict?)}
  end

  defp analyser(%{payload: payload, path: path}, nil, strict?) do
    report = AccountAudit.audit(payload, source: "appareil · #{Path.basename(path)}")
    {report, AccountAudit.exit_code(report, strict?)}
  end

  defp analyser(%{payload: device}, %{payload: cloud}, strict?) do
    report = AccountAudit.reconcile(device, cloud)
    {report, AccountAudit.exit_code(report, strict?)}
  end

  defp charger(nil, _role), do: {:ok, nil}

  defp charger(path, role) do
    case AccountAudit.load_json(path) do
      {:ok, payload} ->
        {:ok, %{payload: payload, path: path, role: role}}

      {:error, reason} ->
        {:error, "Lecture impossible (#{path}) : #{expliquer(reason)}"}
    end
  end

  defp encode(report) do
    cond do
      Code.ensure_loaded?(JSON) and function_exported?(JSON, :encode!, 1) ->
        JSON.encode!(report)

      Code.ensure_loaded?(:json) ->
        :json.encode(report) |> IO.iodata_to_binary()

      true ->
        inspect(report, pretty: true, limit: :infinity)
    end
  end

  defp expliquer(:json_invalide), do: "le fichier n’est pas un JSON valide."
  defp expliquer(:enoent), do: "fichier introuvable."
  defp expliquer(:eacces), do: "fichier non lisible (droits)."
  defp expliquer(:json_indisponible), do: "module JSON indisponible (Elixir 1.18+ requis)."
  defp expliquer(reason), do: inspect(reason)
end
