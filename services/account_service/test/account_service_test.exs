defmodule AccountServiceTest do
  @moduledoc """
  v78.0 — Tests du service de comptes.

  Trois niveaux : les fonctions pures (jeton, corps PostgREST, quota), la file
  d’attente (idempotence, reprise, abandon), le routeur et **le vrai serveur
  HTTP** interrogé par `:httpc` sur une socket locale — donc la chaîne complète
  méthode → en-têtes → corps → JSON → statut est réellement exercée.

  Aucun secret n’est utilisé : jeton de test, clé Supabase absente (mode
  mémoire), aucune requête sortante.
  """
  use ExUnit.Case, async: false

  alias AccountService.{Auth, Queue, RateLimit, Router}
  alias AccountService.Pusher.Memory

  @token "jeton-de-test-0123456789abcdef"

  defp with_token do
    previous = System.get_env("SERVICE_TOKEN")
    System.put_env("SERVICE_TOKEN", @token)

    on_exit(fn ->
      if previous, do: System.put_env("SERVICE_TOKEN", previous), else: System.delete_env("SERVICE_TOKEN")
    end)
  end

  defp headers(token \\ @token), do: [{"authorization", "Bearer " <> token}]

  defp export(accounts) do
    %{
      "application" => "Reussite Offline",
      "kind" => "sauvegarde-comptes",
      "schemaVersion" => "account-audit-1",
      "accounts" => accounts
    }
  end

  defp account(email, overrides \\ %{}) do
    Map.merge(
      %{
        "email" => email,
        "name" => "Amina",
        "passwordPresent" => true,
        "plan" => "gratuit",
        "studyLevel" => "Terminale",
        "examId" => "bac-scientifique",
        "onboardingCompleted" => true,
        "cloudStatus" => "synced"
      },
      overrides
    )
  end

  describe "jeton porteur" do
    test "extrait un jeton Bearer et refuse les autres schémas" do
      assert Auth.bearer_token("Bearer abc") == "abc"
      assert Auth.bearer_token("bearer  abc  ") == "abc"
      assert Auth.bearer_token("Basic abc") == nil
      assert Auth.bearer_token("Bearer ") == nil
      assert Auth.bearer_token(nil) == nil
    end

    test "comparaison en temps constant" do
      assert Auth.secure_compare("abc", "abc") == true
      assert Auth.secure_compare("abc", "abd") == false
      assert Auth.secure_compare("abc", "abcd") == false
      assert Auth.secure_compare(nil, "abc") == false
      assert Auth.secure_compare("abc", nil) == false
    end

    test "autorise avec le bon jeton, refuse sinon" do
      with_token()

      assert Auth.authorize(headers(), :protected) == :ok
      assert Auth.authorize(headers("mauvais-jeton"), :protected) == {:error, :unauthorized}
      assert Auth.authorize([], :protected) == {:error, :unauthorized}
      assert Auth.authorize([], :public) == :ok
    end

    test "refuse tout quand SERVICE_TOKEN est absent" do
      System.delete_env("SERVICE_TOKEN")
      assert Auth.authorize(headers(), :protected) == {:error, :not_configured}
    end
  end

  describe "corps PostgREST" do
    test "met l’adresse en minuscules et ne conserve que des champs publics" do
      record =
        AccountService.Pusher.build_record(%{
          email: "  Amina@Example.COM ",
          source: "api",
          payload: %{
            "name" => "Amina",
            "plan" => "premium",
            "password_hash" => "pbkdf2$secret",
            "passwordHash" => "pbkdf2$secret",
            "googleSub" => "google-1",
            "selectedSubjectIds" => ["maths"],
            "created_at" => "2025-01-01T00:00:00Z"
          }
        })

      assert record["email"] == "amina@example.com"
      assert record["status"] == "pending"
      assert record["source"] == "api"
      assert record["snapshot"]["name"] == "Amina"
      assert record["snapshot"]["plan"] == "premium"
      refute Map.has_key?(record["snapshot"], "password_hash")
      refute Map.has_key?(record["snapshot"], "passwordHash")
      refute Map.has_key?(record["snapshot"], "googleSub")
      refute Map.has_key?(record["snapshot"], "selectedSubjectIds")
      refute inspect(record) =~ "pbkdf2"
    end
  end

  describe "quota par adresse" do
    test "autorise jusqu’à la limite puis refuse" do
      RateLimit.reset()

      assert RateLimit.allow?("10.0.0.1", limit: 2, window_ms: 60_000, now: 1_000) == true
      assert RateLimit.allow?("10.0.0.1", limit: 2, window_ms: 60_000, now: 1_000) == true
      assert RateLimit.allow?("10.0.0.1", limit: 2, window_ms: 60_000, now: 1_000) == false
      assert RateLimit.allow?("10.0.0.2", limit: 2, window_ms: 60_000, now: 1_000) == true
    end
  end

  describe "file d’attente" do
    setup do
      Memory.reset()
      Memory.fail_next(0)

      start_supervised!(
        {Queue, name: :queue_test, pusher: Memory, tick_ms: 60_000, backoff_fun: fn _ -> 0 end}
      )

      {:ok, queue: :queue_test}
    end

    test "enfile puis exécute une demande" do
      # `Router` et le service utilisent le nom par défaut : ici on teste la
      # file directement avec son nom de test.
      {:ok, job} = GenServer.call(:queue_test, {:enqueue, "amina@example.com", [payload: %{"name" => "Amina"}]})

      assert job.status == :pending
      assert job.attempts == 0

      :ok = GenServer.call(:queue_test, :tick)
      job = GenServer.call(:queue_test, {:get, job.id})

      assert job.status == :done
      assert job.attempts == 1
      assert [push] = Memory.pushes()
      assert push.email == "amina@example.com"
    end

    test "une même adresse n’est jamais enfilée deux fois" do
      {:ok, first} = GenServer.call(:queue_test, {:enqueue, "Amina@Example.com", []})
      {:exists, second} = GenServer.call(:queue_test, {:enqueue, " amina@example.com ", []})

      assert first.id == second.id
    end

    test "réessaie après un échec, puis abandonne au-delà du maximum" do
      Memory.fail_next(10)

      {:ok, job} = GenServer.call(:queue_test, {:enqueue, "issouf@example.com", []})
      :ok = GenServer.call(:queue_test, :tick)

      job = GenServer.call(:queue_test, {:get, job.id})
      assert job.status == :retry
      assert job.attempts == 1
      assert job.last_error =~ "failure_simulated"

      for _ <- 2..4, do: :ok = GenServer.call(:queue_test, :tick)
      assert GenServer.call(:queue_test, {:get, job.id}).status == :retry

      :ok = GenServer.call(:queue_test, :tick)
      job = GenServer.call(:queue_test, {:get, job.id})
      assert job.status == :dead
      assert job.attempts == 5
    end
  end

  describe "routeur" do
    setup do
      Memory.reset()
      Memory.fail_next(0)
      start_supervised!({Queue, pusher: Memory, tick_ms: 60_000, backoff_fun: fn _ -> 0 end})
      :ok
    end

    test "/health est public" do
      {status, _headers, body} = Router.handle("GET", "/health", [], "")
      payload = JSON.decode!(body)

      assert status == 200
      assert payload["service"] == "account_service"
      assert payload["status"] == "ok"
      assert is_boolean(payload["supabase_configured"])
    end

    test "les autres routes exigent le jeton" do
      with_token()

      assert {401, _, _} = Router.handle("GET", "/v1/jobs", [], "")
      assert {401, _, _} = Router.handle("POST", "/v1/audit", headers("faux"), "{}")
    end

    test "audit d’un export" do
      with_token()
      body = JSON.encode!(%{"export" => export([account("amina@example.com")])})

      {status, _headers, response} = Router.handle("POST", "/v1/audit", headers(), body)
      payload = JSON.decode!(response)

      assert status == 200
      assert payload["ok"] == true
      assert payload["resume"]["comptes_uniques"] == 1
    end

    test "un JSON invalide est refusé proprement" do
      with_token()

      assert {400, _, body} = Router.handle("POST", "/v1/audit", headers(), "{ pas du json")
      assert JSON.decode!(body)["error"] == "invalid_json"
    end

    test "un champ obligatoire manquant est expliqué" do
      with_token()

      assert {400, _, body} = Router.handle("POST", "/v1/reconcile", headers(), JSON.encode!(%{"device" => %{}}))
      assert JSON.decode!(body)["error"] == "missing_field"
    end

    test "rapprochement appareil / Cloud" do
      with_token()

      device = export([account("amina@example.com"), account("issouf@example.com")])
      cloud = export([account("amina@example.com"), account("mariam@example.com")])

      body = JSON.encode!(%{"device" => device, "cloud" => cloud})
      {status, _headers, response} = Router.handle("POST", "/v1/reconcile", headers(), body)
      payload = JSON.decode!(response)

      assert status == 200
      assert payload["a_reinserer"] == ["issouf@example.com"]
      assert payload["orphelins_cloud"] == ["mariam@example.com"]
      assert payload["ok"] == false
    end

    test "restore en simulation ne met rien en file" do
      with_token()

      device = export([account("issouf@example.com")])
      body = JSON.encode!(%{"device" => device, "dryRun" => true})

      {status, _headers, response} = Router.handle("POST", "/v1/restore", headers(), body)
      payload = JSON.decode!(response)

      assert status == 200
      assert payload["dryRun"] == true
      assert payload["a_reinserer"] == ["issouf@example.com"]
      assert payload["planned"] == ["issouf@example.com"]
      assert payload["enqueued"] == []
      assert payload["queue"]["total"] in [0, 1]
    end

    test "une méthode non autorisée est refusée" do
      with_token()
      assert {405, _, _} = Router.handle("DELETE", "/v1/jobs", headers(), "")
    end

    test "un chemin inconnu renvoie 404" do
      with_token()
      assert {404, _, _} = Router.handle("POST", "/v1/inconnu", headers(), "{}")
    end
  end

  describe "serveur HTTP réel" do
    setup do
      with_token()
      RateLimit.reset()
      Memory.reset()
      Memory.fail_next(0)

      start_supervised!({Queue, pusher: Memory, tick_ms: 60_000, backoff_fun: fn _ -> 0 end})
      start_supervised!({AccountService.HTTP, port: 0, rate_limit: 500, name: :http_test})

      port = AccountService.HTTP.port(:http_test)
      :inets.start()
      {:ok, base: "http://127.0.0.1:#{port}"}
    end

    test "GET /health sans jeton", %{base: base} do
      {status, body} = http_get(base <> "/health")
      payload = JSON.decode!(body)

      assert status == 200
      assert payload["status"] == "ok"
    end

    test "POST protégé : 401 sans jeton, 200 avec", %{base: base} do
      device = export([account("amina@example.com")])
      cloud = export([account("amina@example.com"), account("mariam@example.com")])
      body = JSON.encode!(%{"device" => device, "cloud" => cloud})

      {status, _} = http_post(base <> "/v1/reconcile", body, [])
      assert status == 401

      {status, response} = http_post(base <> "/v1/reconcile", body, headers())
      payload = JSON.decode!(response)

      assert status == 200
      assert payload["orphelins_cloud"] == ["mariam@example.com"]
    end

    test "un corps trop volumineux est refusé (413)", %{base: base} do
      big = String.duplicate("a", AccountService.max_body_bytes() + 10)

      {status, _body} =
        http_post(base <> "/v1/audit", big, headers())

      assert status == 413
    end

    test "restore réel : la demande est enfilée puis exécutée", %{base: base} do
      device = export([account("nouveau@example.com")])
      body = JSON.encode!(%{"device" => device, "dryRun" => false})

      {status, response} = http_post(base <> "/v1/restore", body, headers())
      payload = JSON.decode!(response)

      assert status == 200
      assert [%{"email" => "nouveau@example.com", "id" => job_id}] = payload["enqueued"]

      :ok = GenServer.call(Queue, :tick)

      {200, job_body} = http_get(base <> "/v1/jobs/" <> job_id, headers())
      job = JSON.decode!(job_body)["job"]

      assert job["email"] == "nouveau@example.com"
      assert job["status"] == "done"
    end

    test "une en-tête mal formé renvoie 400", %{base: base} do
      {:ok, socket} = :gen_tcp.connect(~c"127.0.0.1", URI.parse(base).port, [:binary, active: false])
      :ok = :gen_tcp.send(socket, "N IMPORTE QUOI\r\n\r\n")
      {:ok, response} = :gen_tcp.recv(socket, 0, 3_000)
      :gen_tcp.close(socket)

      assert response =~ "400"
    end
  end

  # ————— Helpers HTTP (client de test) —————

  defp http_get(url, headers \\ []) do
    request = {
      String.to_charlist(url),
      Enum.map(headers, fn {key, value} -> {String.to_charlist(key), String.to_charlist(value)} end)
    }

    {:ok, {{_v, status, _r}, _headers, body}} =
      :httpc.request(:get, request, [timeout: 5_000], body_format: :binary)

    {status, body}
  end

  defp http_post(url, body, headers) do
    request = {
      String.to_charlist(url),
      Enum.map(headers, fn {key, value} -> {String.to_charlist(key), String.to_charlist(value)} end),
      ~c"application/json",
      body
    }

    {:ok, {{_v, status, _r}, _response_headers, response_body}} =
      :httpc.request(:post, request, [timeout: 5_000], body_format: :binary)

    {status, response_body}
  end
end
