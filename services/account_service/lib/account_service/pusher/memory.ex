defmodule AccountService.Pusher.Memory do
  @moduledoc """
  Envoi en mémoire : mode démonstration (Supabase non configuré) et tests.

  Les demandes sont conservées dans une table ETS nommée, ce qui permet de les
  inspecter sans exposer de secret. `fail_next/1` simule des pannes pour
  vérifier les reprises et l’abandon définitif.
  """

  @behaviour AccountService.Pusher

  @table :account_service_memory_pushes
  @failures :account_service_memory_failures

  @impl true
  def push(request) do
    ensure_table()

    case take_failure() do
      true ->
        {:error, :pushed_failure_simulated}

      false ->
        reference = "mem-#{System.unique_integer([:positive])}"

        :ets.insert(
          @table,
          {reference, %{email: request.email, source: request[:source], at: AccountService.now_iso()}}
        )

        {:ok, reference}
    end
  end

  @doc "Simule `count` échecs consécutifs sur les prochains envois."
  def fail_next(count) when is_integer(count) and count >= 0 do
    ensure_table()
    :ets.insert(@table, {@failures, count})
    :ok
  end

  @doc "Liste des envois réussis (du plus ancien au plus récent)."
  def pushes do
    ensure_table()

    @table
    |> :ets.tab2list()
    |> Enum.reject(fn {key, _value} -> key == @failures end)
    |> Enum.map(fn {reference, info} -> Map.put(info, :reference, reference) end)
    |> Enum.sort_by(& &1.at)
  end

  @doc "Vide la mémoire entre deux tests."
  def reset do
    ensure_table()
    :ets.delete_all_objects(@table)
    :ok
  end

  defp ensure_table do
    case :ets.whereis(@table) do
      :undefined ->
        :ets.new(@table, [:named_table, :public, :set])
        :ok

      _reference ->
        :ok
    end
  rescue
    ArgumentError -> :ok
  end

  defp take_failure do
    case :ets.lookup(@table, @failures) do
      [{@failures, count}] when count > 0 ->
        :ets.insert(@table, {@failures, count - 1})
        true

      _ ->
        false
    end
  end
end
