defmodule AccountService.Router do
  @moduledoc """
  Routage HTTP **pur** : aucune socket, aucune horloge implicite.

  `handle/4` prend une méthode, un chemin, des en-têtes et un corps, et renvoie
  `{statut, en-têtes, corps}`. Le serveur TCP (`AccountService.HTTP`) ne fait
  que lire et écrire les octets : la logique est donc testable sans réseau.

  Routes (toutes protégées sauf `/health`) :

    * `GET  /health` — état du service, file d’attente, Supabase configuré ;
    * `POST /v1/audit` — audit d’un export de sauvegarde ;
    * `POST /v1/reconcile` — rapprochement appareil / Cloud ;
    * `POST /v1/restore` — met en file les comptes absents du Cloud ;
    * `GET  /v1/jobs` — état des demandes (`?status=pending|retry|done|dead`) ;
    * `GET  /v1/jobs/:id` — état d’une demande.

  Aucune route ne renvoie de secret : les profils sont rendus sans mot de passe.
  """

  alias AccountAudit
  alias AccountService.{Auth, Queue}

  @health_path "/health"

  @doc """
  Traite une requête déjà décodée.

  `opts` accepte `:auth` (`:public`/`:protected`) : le serveur TCP le déduit du
  chemin, les tests peuvent l’imposer.
  """
  def handle(method, path, headers, body, opts \\ []) do
    authorization = opts[:auth] || auth_for(path)

    with :ok <- Auth.authorize(headers, authorization),
         :ok <- method_allowed(method, path) do
      route(method, path, body, opts)
    else
      {:error, :unauthorized} ->
        json(401, %{"error" => "unauthorized", "message" => "Jeton porteur requis."})

      {:error, :not_configured} ->
        json(503, %{
          "error" => "not_configured",
          "message" => "SERVICE_TOKEN absent ou trop court : le service refuse toute requête."
        })

      {:error, :method_not_allowed} ->
        json(405, %{"error" => "method_not_allowed"})
    end
  end

  @doc "Vrai pour la seule route publique."
  def public_path?(path), do: path == @health_path

  defp auth_for(path), do: if(public_path?(path), do: :public, else: :protected)

  defp method_allowed("GET", "/health"), do: :ok
  defp method_allowed("GET", "/v1/jobs"), do: :ok
  defp method_allowed("GET", "/v1/jobs/" <> id) when id != "", do: :ok
  defp method_allowed("POST", _path), do: :ok
  defp method_allowed(_method, _path), do: {:error, :method_not_allowed}

  # ————— Routes —————

  defp route("GET", "/health", _body, _opts) do
    stats = safe_stats()

    json(200, %{
      "status" => "ok",
      "service" => "account_service",
      "version" => AccountService.version(),
      "api" => AccountService.api_version(),
      "supabase_configured" => AccountService.supabase_configured?(),
      "queue" => stats,
      "time" => AccountService.now_iso()
    })
  end

  defp route("GET", "/v1/jobs", _body, opts) do
    filter = (opts[:query] || %{}) |> Map.get("status") |> normalize_status()
    json(200, %{"jobs" => jobs(filter), "queue" => safe_stats()})
  end

  defp route("GET", "/v1/jobs/" <> id, _body, _opts) do
    case Queue.get(id) do
      nil -> json(404, %{"error" => "not_found", "id" => id})
      job -> json(200, %{"job" => present_job(job)})
    end
  end

  defp route("POST", "/v1/audit", body, _opts) do
    with {:ok, payload} <- decode_json(body),
         {:ok, export} <- fetch_map(payload, "export") do
      report = AccountAudit.audit(export, source: "api")
      json(200, Map.put(report, "ok", report["resume"]["anomalies"] == 0))
    else
      {:error, reason} -> bad_request(reason)
    end
  end

  defp route("POST", "/v1/reconcile", body, _opts) do
    with {:ok, payload} <- decode_json(body),
         {:ok, device} <- fetch_map(payload, "device"),
         {:ok, cloud} <- fetch_map(payload, "cloud") do
      report = AccountAudit.reconcile(device, cloud)
      json(200, Map.put(report, "ok", report["resume"]["accord"] == true))
    else
      {:error, reason} -> bad_request(reason)
    end
  end

  defp route("POST", "/v1/restore", body, _opts) do
    with {:ok, payload} <- decode_json(body),
         {:ok, device} <- fetch_map(payload, "device") do
      cloud = Map.get(payload, "cloud") || %{"accounts" => []}
      dry_run = Map.get(payload, "dryRun", false) == true

      plan = AccountAudit.reconcile(device, cloud)
      accounts = device |> accounts_by_email()

      {enqueued, existing, planned} =
        plan["a_reinserer"]
        |> Enum.reduce({[], [], []}, fn email, {created, already, planned} ->
          request = %{email: email, payload: Map.get(accounts, email, %{}), source: "api"}

          if dry_run do
            {created, already, [email | planned]}
          else
            case Queue.enqueue(email, payload: request.payload, source: "api") do
              {:ok, job} -> {[job_ref(email, job) | created], already, planned}
              {:exists, job} -> {created, [job_ref(email, job) | already], planned}
            end
          end
        end)

      json(200, %{
        "ok" => true,
        "dryRun" => dry_run,
        "a_reinserer" => plan["a_reinserer"],
        "orphelins_cloud" => plan["orphelins_cloud"],
        "divergences" => plan["divergences"],
        "enqueued" => Enum.reverse(enqueued),
        "already_queued" => Enum.reverse(existing),
        "planned" => Enum.reverse(planned),
        "queue" => safe_stats(),
        "note" =>
          "Le service ne crée aucun compte et n’écrit aucun mot de passe : il enregistre la demande, " <>
            "que l’application exécute avec le secret détenu sur l’appareil."
      })
    else
      {:error, reason} -> bad_request(reason)
    end
  end

  defp route(_method, path, _body, _opts) do
    json(404, %{"error" => "not_found", "path" => path})
  end

  # ————— Helpers —————

  defp safe_stats do
    Queue.stats()
  catch
    :exit, _ -> %{available: false}
  end

  defp jobs(filter) do
    query = if filter, do: %{status: filter}, else: %{}

    Queue.list(query)
    |> Enum.map(&present_job/1)
  rescue
    _ -> []
  end

  # Le filtre `?status=` n’accepte que les états connus (aucun `String.to_atom/1`
  # sur une entrée utilisateur).
  defp normalize_status("pending"), do: :pending
  defp normalize_status("running"), do: :running
  defp normalize_status("retry"), do: :retry
  defp normalize_status("done"), do: :done
  defp normalize_status("dead"), do: :dead
  defp normalize_status(_other), do: nil

  defp present_job(job) do
    %{
      "id" => job.id,
      "email" => job.email,
      "status" => Atom.to_string(job.status),
      "attempts" => job.attempts,
      "max_attempts" => job.max_attempts,
      "source" => job.source,
      "created_at" => job.created_at,
      "updated_at" => job.updated_at,
      "last_error" => job.last_error
    }
  end

  defp job_ref(email, job), do: %{"email" => email, "id" => job.id}

  defp accounts_by_email(%{"accounts" => list}) when is_list(list) do
    Map.new(list, fn account ->
      email = account |> get_in(["email"]) |> to_string() |> String.downcase()
      {email, account}
    end)
  end

  defp accounts_by_email(_payload), do: %{}

  defp fetch_map(payload, key) when is_map(payload) do
    case Map.get(payload, key) do
      value when is_map(value) -> {:ok, value}
      value when is_list(value) -> {:ok, %{"accounts" => value}}
      _ -> {:error, {:missing, key}}
    end
  end

  defp decode_json(body) when is_binary(body) do
    trimmed = String.trim(body)

    cond do
      trimmed == "" ->
        {:ok, %{}}

      true ->
        case JSON.decode(trimmed) do
          {:ok, value} when is_map(value) -> {:ok, value}
          {:ok, value} when is_list(value) -> {:ok, %{"accounts" => value}}
          {:ok, _other} -> {:error, :not_an_object}
          {:error, _reason} -> {:error, :invalid_json}
        end
    end
  end

  defp decode_json(_body), do: {:error, :invalid_body}

  defp bad_request(:invalid_json), do: json(400, %{"error" => "invalid_json"})
  defp bad_request(:not_an_object), do: json(400, %{"error" => "invalid_body", "message" => "Objet JSON attendu."})
  defp bad_request(:invalid_body), do: json(400, %{"error" => "invalid_body"})

  defp bad_request({:missing, key}) do
    json(400, %{"error" => "missing_field", "message" => "Champ « #{key} » attendu (objet ou liste)."})
  end

  defp bad_request(_other), do: json(400, %{"error" => "invalid_request"})

  @doc "Réponse JSON avec les en-têtes de sécurité communs."
  def json(status, payload) do
    body =
      try do
        JSON.encode!(payload)
      rescue
        _ -> ~s({"error":"encoding_failed"})
      end

    {status,
     %{
       "content-type" => "application/json; charset=utf-8",
       "cache-control" => "no-store",
       "x-content-type-options" => "nosniff",
       "x-frame-options" => "DENY",
       "referrer-policy" => "no-referrer"
     }, body}
  end
end
