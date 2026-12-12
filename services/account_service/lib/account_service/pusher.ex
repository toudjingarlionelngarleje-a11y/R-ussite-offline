defmodule AccountService.Pusher do
  @moduledoc """
  Comportement d’envoi d’une demande de réinsertion.

  Deux implémentations :

    * `AccountService.Pusher.Supabase` — écrit dans la table
      `account_restore_requests` avec la clé de service (jamais journalisée) ;
    * `AccountService.Pusher.Memory` — mémoire du processus, utilisée quand
      Supabase n’est pas configuré (mode démonstration) et dans les tests.

  Une demande ne transporte **jamais** de mot de passe : uniquement l’adresse,
  un instantané de profil sans secret et des métadonnées de suivi. Le service
  ne crée donc pas de compte sans mot de passe : il **demande** la réinsertion,
  que l’application (qui détient le secret local) exécute.
  """

  @callback push(map()) :: {:ok, String.t()} | {:error, term()}

  @doc "Implémentation active selon la configuration."
  def default do
    if AccountService.supabase_configured?() do
      AccountService.Pusher.Supabase
    else
      AccountService.Pusher.Memory
    end
  end

  @doc """
  Construit le corps PostgREST d’une demande (fonction pure, testée).

  Aucun champ ne peut contenir un secret : `snapshot` est filtré sur une liste
  blanche de clés publiques.
  """
  def build_record(request, now_iso \\ AccountService.now_iso()) do
    payload = request.payload || %{}

    %{
      "email" => request.email |> to_string() |> String.trim() |> String.downcase(),
      "status" => "pending",
      "source" => to_string(request[:source] || "service"),
      "attempts" => Map.get(request, :attempts, 0),
      "snapshot" => sanitize_snapshot(payload),
      "requested_at" => Map.get(payload, "requested_at", now_iso),
      "updated_at" => now_iso
    }
  end

  @snapshot_keys ~w(name category study_level exam_id exam_date plan current_level
                    daily_minutes target_score created_at onboarding_completed
                    cloud_status password_present language_levels requested_at)

  @doc "Ne conserve que des clés publiques et des valeurs scalaires."
  def sanitize_snapshot(payload) when is_map(payload) do
    payload
    |> Enum.filter(fn {key, _value} -> to_string(key) in @snapshot_keys end)
    |> Enum.into(%{}, fn {key, value} -> {to_string(key), scalar(value)} end)
  end

  def sanitize_snapshot(_payload), do: %{}

  defp scalar(value) when is_binary(value) or is_number(value) or is_boolean(value), do: value
  defp scalar(nil), do: nil
  defp scalar(value) when is_atom(value), do: Atom.to_string(value)
  defp scalar(_value), do: nil
end
