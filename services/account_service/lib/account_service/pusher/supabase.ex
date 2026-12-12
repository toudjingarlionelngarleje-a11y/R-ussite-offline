defmodule AccountService.Pusher.Supabase do
  @moduledoc """
  Écriture d’une demande de réinsertion dans Supabase, via PostgREST.

  Sécurité :

    * la clé de service ne quitte jamais l’environnement du serveur et n’est
      jamais journalisée ni renvoyée par l’API ;
    * l’URL et la clé sont vérifiées avant chaque appel ;
    * l’écriture est **idempotente** (`on_conflict=email`, fusion) : renvoyer
      deux fois la même demande met à jour la ligne existante ;
    * le corps est filtré en liste blanche (`AccountService.Pusher.build_record`)
      — aucun mot de passe, aucune empreinte.
  """

  @behaviour AccountService.Pusher
  require Logger

  @timeout 10_000

  @impl true
  def push(request) do
    url = AccountService.supabase_url()
    key = AccountService.supabase_key()

    cond do
      is_nil(url) or is_nil(key) ->
        {:error, :supabase_non_configure}

      true ->
        body = AccountService.Pusher.build_record(request) |> JSON.encode!()
        endpoint = "#{url}/rest/v1/account_restore_requests?on_conflict=email"

        headers = [
          {~c"apikey", String.to_charlist(key)},
          {~c"authorization", String.to_charlist("Bearer " <> key)},
          {~c"content-type", ~c"application/json"},
          {~c"prefer", ~c"resolution=merge-duplicates,return=minimal"},
          {~c"accept", ~c"application/json"},
          {~c"user-agent", String.to_charlist("reussite-account-service/" <> AccountService.version())}
        ]

        http_options = [
          timeout: @timeout,
          connect_timeout: 5_000,
          ssl: ssl_options(url),
          autoredirect: false
        ]

        case :httpc.request(:post, {String.to_charlist(endpoint), headers, ~c"application/json", body}, http_options, body_format: :binary) do
          {:ok, {{_version, status, _reason}, _headers, _body}} when status in 200..299 ->
            {:ok, "supabase:#{status}"}

          {:ok, {{_version, status, _reason}, _headers, _body}} ->
            {:error, {:http_status, status}}

          {:error, reason} ->
            Logger.warning("Écriture Supabase impossible : #{inspect(reason)}")
            {:error, {:transport, reason}}
        end
    end
  end

  # `:ssl` vérifie les certificats : aucune exception pour les hôtes inconnus.
  defp ssl_options(url) do
    if String.starts_with?(url, "https://") do
      [
        verify: :verify_peer,
        cacerts: :public_key.cacerts_get(),
        depth: 3,
        customize_hostname_check: [
          match_fun: :public_key.pkix_verify_hostname_match_fun(:https)
        ]
      ]
    else
      []
    end
  rescue
    _ -> [verify: :verify_peer]
  end
end
