defmodule AccountService.Queue do
  @moduledoc """
  File d’attente **fiable** des demandes de réinsertion.

  Chaque demande est identifiée par son adresse e-mail : renvoyer deux fois la
  même demande ne crée pas de doublon (idempotence). Les envois sont réessayés
  avec un recul exponentiel, puis classés en échec définitif (`:dead`) au lieu
  d’être perdus silencieusement.

  Aucun mot de passe ne circule ici : une demande ne contient que l’adresse,
  un état et un instantané **sans secret** (profil public + progression).
  """

  use GenServer
  require Logger

  @default_max_attempts 5
  @default_tick_ms 250
  @max_backoff_ms 60_000

  # ————— API publique —————

  def start_link(opts \\ []) do
    GenServer.start_link(__MODULE__, opts, name: opts[:name] || __MODULE__)
  end

  @doc """
  Met une demande en file.

  Options : `:payload` (carte sans secret), `:source` (texte court).
  Renvoie `{:ok, job}` ou `{:exists, job}` si l’adresse est déjà en file.
  """
  def enqueue(email, opts \\ []) do
    GenServer.call(__MODULE__, {:enqueue, email, opts})
  end

  def get(id), do: GenServer.call(__MODULE__, {:get, id})
  def list(filter \\ %{}), do: GenServer.call(__MODULE__, {:list, filter})

  def stats do
    GenServer.call(__MODULE__, :stats)
  end

  @doc "Force l’exécution immédiate des demandes arrivées à échéance (tests, diagnostic)."
  def tick, do: GenServer.call(__MODULE__, :tick)

  # ————— Callbacks —————

  @impl true
  def init(opts) do
    state = %{
      jobs: %{},
      by_email: %{},
      counter: 0,
      max_attempts: opts[:max_attempts] || @default_max_attempts,
      tick_ms: opts[:tick_ms] || @default_tick_ms,
      pusher: opts[:pusher] || AccountService.Pusher.default(),
      now: opts[:now] || (&DateTime.utc_now/0),
      backoff_fun: opts[:backoff_fun] || (&__MODULE__.backoff/1)
    }

    schedule_tick(state.tick_ms)
    {:ok, state}
  end

  @impl true
  def handle_call({:enqueue, email, opts}, _from, state) do
    normalized = email |> to_string() |> String.trim() |> String.downcase()

    case Map.get(state.by_email, normalized) do
      nil ->
        job = new_job(state, normalized, opts)
        state = put_job(state, job)
        {:reply, {:ok, job}, state}

      existing_id ->
        existing = Map.fetch!(state.jobs, existing_id)
        {:reply, {:exists, existing}, state}
    end
  end

  def handle_call({:get, id}, _from, state) do
    {:reply, Map.get(state.jobs, id), state}
  end

  def handle_call({:list, filter}, _from, state) do
    jobs =
      state.jobs
      |> Map.values()
      |> Enum.filter(fn job ->
        Enum.all?(filter, fn {key, value} -> Map.get(job, key) == value end)
      end)
      |> Enum.sort_by(& &1.created_at, :desc)

    {:reply, jobs, state}
  end

  def handle_call(:stats, _from, state) do
    jobs = Map.values(state.jobs)

    stats = %{
      total: length(jobs),
      pending: Enum.count(jobs, &(&1.status == :pending)),
      running: Enum.count(jobs, &(&1.status == :running)),
      retry: Enum.count(jobs, &(&1.status == :retry)),
      done: Enum.count(jobs, &(&1.status == :done)),
      dead: Enum.count(jobs, &(&1.status == :dead))
    }

    {:reply, stats, state}
  end

  def handle_call(:tick, _from, state) do
    {:reply, :ok, process_due(state)}
  end

  @impl true
  def handle_info(:tick, state) do
    schedule_tick(state.tick_ms)
    {:noreply, process_due(state)}
  end

  def handle_info(_message, state), do: {:noreply, state}

  # ————— Interne —————

  defp schedule_tick(ms), do: Process.send_after(self(), :tick, ms)

  defp new_job(state, email, opts) do
    counter = state.counter + 1
    now = state.now.()

    %{
      id: job_id(counter),
      email: email,
      status: :pending,
      attempts: 0,
      max_attempts: state.max_attempts,
      payload: opts[:payload] || %{},
      source: opts[:source] || "service",
      created_at: now,
      updated_at: now,
      next_attempt_at: now,
      last_error: nil
    }
  end

  defp job_id(counter) do
    random = :rand.bytes(6) |> Base.encode16(case: :lower)
    "job-#{counter}-#{random}"
  end

  defp put_job(state, job) do
    %{
      state
      | jobs: Map.put(state.jobs, job.id, job),
        by_email: Map.put(state.by_email, job.email, job.id),
        counter: state.counter + 1
    }
  end

  defp update_job(state, id, fun) do
    case Map.get(state.jobs, id) do
      nil ->
        state

      job ->
        updated = fun.(job)
        %{state | jobs: Map.put(state.jobs, id, updated)}
    end
  end

  defp process_due(state) do
    now = state.now.()

    due =
      state.jobs
      |> Map.values()
      |> Enum.filter(fn job ->
        job.status in [:pending, :retry] and DateTime.compare(job.next_attempt_at, now) != :gt
      end)
      |> Enum.sort_by(& &1.created_at)

    Enum.reduce(due, state, &run_job(&2, &1, now))
  end

  defp run_job(state, job, now) do
    state = update_job(state, job.id, &%{&1 | status: :running, updated_at: now, attempts: &1.attempts + 1})
    attempt = job.attempts + 1

    case safe_push(state.pusher, job) do
      {:ok, reference} ->
        update_job(state, job.id, fn current ->
          %{
            current
            | status: :done,
              updated_at: state.now.(),
              last_error: nil,
              payload: Map.put(current.payload, "reference", reference)
          }
        end)

      {:error, reason} ->
        handle_failure(state, job, attempt, reason)
    end
  end

  defp safe_push(pusher, job) do
    pusher.push(%{email: job.email, payload: job.payload, source: job.source, attempts: job.attempts + 1})
  rescue
    error -> {:error, Exception.message(error)}
  catch
    kind, value -> {:error, "#{kind}: #{inspect(value)}"}
  end

  defp handle_failure(state, job, attempt, reason) do
    message = to_string(reason)

    if attempt >= state.max_attempts do
      Logger.warning("Réinsertion abandonnée pour #{obfuscate(job.email)} après #{attempt} tentative(s)")

      update_job(state, job.id, fn current ->
        %{current | status: :dead, updated_at: state.now.(), last_error: message}
      end)
    else
      delay = state.backoff_fun.(attempt)

      update_job(state, job.id, fn current ->
        %{
          current
          | status: :retry,
            updated_at: state.now.(),
            last_error: message,
            next_attempt_at: DateTime.add(state.now.(), delay, :millisecond)
        }
      end)
    end
  end

  @doc """
  Recul exponentiel : 1 s, 2 s, 4 s, 8 s… plafonné à 60 s.
  """
  def backoff(attempt) when is_integer(attempt) and attempt > 0 do
    trunc(:math.pow(2, attempt - 1) * 1000) |> min(@max_backoff_ms)
  end

  @doc "Adresse partiellement masquée, pour les journaux."
  def obfuscate(email) when is_binary(email) do
    case String.split(email, "@", parts: 2) do
      [local, domain] when byte_size(local) > 2 ->
        String.slice(local, 0, 2) <> "***@" <> domain

      [_local, domain] ->
        "***@" <> domain

      _ ->
        "***"
    end
  end
end
