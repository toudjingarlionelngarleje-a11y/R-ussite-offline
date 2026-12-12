defmodule AccountService.RateLimit do
  @moduledoc """
  Limitation de débit par adresse IP, à fenêtre fixe.

  Objectif : rendre un balayage de jeton ou une inondation coûteux, sans jamais
  bloquer l’usage normal (quelques dizaines de requêtes par minute pour un
  propriétaire). Le compteur vit dans une table ETS partagée ; les fenêtres
  anciennes sont balayées périodiquement.

  Aucune donnée personnelle n’est conservée : seulement une adresse IP et un
  compteur, pour au plus deux fenêtres.
  """

  @table :account_service_rate_limit
  @default_limit 60
  @default_window_ms 60_000

  @doc """
  Autorise (`true`) ou refuse (`false`) une requête.

  Options : `:limit` (défaut 60), `:window_ms` (défaut 60 s), `:now` (horloge
  injectable pour les tests).
  """
  def allow?(ip, opts \\ []) do
    limit = opts[:limit] || @default_limit
    window = opts[:window_ms] || @default_window_ms
    now = opts[:now] || System.system_time(:millisecond)
    bucket = div(now, window)

    ensure_table()
    sweep(bucket, window, now)

    count =
      :ets.update_counter(
        @table,
        {to_string(ip), bucket},
        1,
        {{to_string(ip), bucket}, 0}
      )

    count <= limit
  end

  @doc "Remet les compteurs à zéro (tests)."
  def reset do
    ensure_table()
    :ets.delete_all_objects(@table)
    :ok
  end

  defp ensure_table do
    case :ets.whereis(@table) do
      :undefined ->
        :ets.new(@table, [:named_table, :public, :set, write_concurrency: true])
        :ok

      _ ->
        :ok
    end
  rescue
    ArgumentError -> :ok
  end

  defp sweep(bucket, window, now) do
    current = div(now, window)
    min_bucket = current - 1

    if rem(bucket, 7) == 0 do
      :ets.select_delete(@table, [
        {{{:_, :"$1"}, :_}, [{:<, :"$1", min_bucket}], [true]}
      ])
    end

    :ok
  rescue
    _ -> :ok
  end
end
