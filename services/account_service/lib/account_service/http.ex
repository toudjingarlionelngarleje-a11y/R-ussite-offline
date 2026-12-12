defmodule AccountService.HTTP do
  @moduledoc """
  Serveur HTTP minimal, écrit sur `:gen_tcp` — **aucune dépendance**.

  Ce choix garde le service compilable et exécutable partout, y compris dans un
  environnement sans accès à Hex.pm. Il est volontairement **restrictif** :

    * HTTP/1.1 uniquement, une requête par connexion (`connection: close`) ;
    * pas de `transfer-encoding` (411), pas de `upgrade` ;
    * en-têtes limités à 16 Ko, corps limité à `AccountService.max_body_bytes` (413) ;
    * délai de lecture de 5 s par étape (408) ;
    * quota par adresse IP (429) ;
    * quatre accepteurs au plus : la charge reste bornée, une connexion lente ne
      peut pas épuer la mémoire ;
    * une seule ligne de journal par requête (méthode, chemin, statut, durée),
      jamais de corps ni de jeton.

  La logique applicative est dans `AccountService.Router`, testable sans socket.
  """

  use GenServer
  require Logger

  @max_head_bytes 16_384
  @read_timeout 5_000
  @acceptors 4
  @max_body AccountService.max_body_bytes()

  @reasons %{
    200 => "OK",
    400 => "Bad Request",
    401 => "Unauthorized",
    404 => "Not Found",
    405 => "Method Not Allowed",
    408 => "Request Timeout",
    411 => "Length Required",
    413 => "Payload Too Large",
    429 => "Too Many Requests",
    500 => "Internal Server Error",
    503 => "Service Unavailable"
  }

  # ————— Cycle de vie —————

  def start_link(opts \\ []) do
    GenServer.start_link(__MODULE__, opts, name: opts[:name] || __MODULE__)
  end

  @doc "Port réellement écouté (utile quand 0 est demandé dans les tests)."
  def port(server \\ __MODULE__), do: GenServer.call(server, :port)

  @impl true
  def init(opts) do
    port = Keyword.get(opts, :port, AccountService.port())
    ip = Keyword.get(opts, :ip, {0, 0, 0, 0})

    base = [
      :binary,
      packet: :raw,
      active: false,
      reuseaddr: true,
      backlog: 128,
      nodelay: true,
      ip: ip
    ]

    listen_options =
      case Keyword.get(opts, :acceptors, @acceptors) do
        _ -> base
      end

    case :gen_tcp.listen(port, listen_options) do
      {:ok, socket} ->
        {:ok, actual_port} = :inet.port(socket)
        acceptors = for _ <- 1..@acceptors, do: start_acceptor(socket, opts)
        Logger.info("Service de comptes à l’écoute sur 0.0.0.0:#{actual_port}")
        {:ok, %{socket: socket, port: actual_port, acceptors: acceptors}}

      {:error, reason} ->
        {:stop, {:listen_failed, reason}}
    end
  end

  @impl true
  def handle_call(:port, _from, state), do: {:reply, state.port, state}

  @impl true
  def terminate(_reason, state) do
    :gen_tcp.close(state.socket)
    :ok
  end

  defp start_acceptor(listen_socket, opts) do
    spawn_link(fn -> accept_loop(listen_socket, opts) end)
  end

  defp accept_loop(listen_socket, opts) do
    case :gen_tcp.accept(listen_socket) do
      {:ok, socket} ->
        serve(socket, opts)
        accept_loop(listen_socket, opts)

      {:error, :closed} ->
        :ok

      {:error, reason} ->
        Logger.debug("accept interrompu : #{inspect(reason)}")
        Process.sleep(50)
        accept_loop(listen_socket, opts)
    end
  end

  # ————— Traitement d’une connexion —————

  defp serve(socket, opts) do
    started = System.monotonic_time(:millisecond)
    peer = peer_ip(socket)

    if not AccountService.RateLimit.allow?(peer, quota_options(opts)) do
      respond(socket, 429, %{"error" => "rate_limited"}, peer, "?", started)
    else
      handle_request(socket, peer, opts, started)
    end
  end

  defp handle_request(socket, peer, _opts, started) do
    case read_head(socket, "") do
      {:ok, head, rest} ->
        case parse_head(head) do
          {:ok, method, target, headers} ->
            {path, query} = split_query(target)

            cond do
              has_header?(headers, "transfer-encoding") ->
                respond(socket, 411, %{"error" => "length_required"}, peer, path, started)

              true ->
                case read_body(socket, headers, rest) do
                  {:ok, body} ->
                    {status, response_headers, response_body} =
                      safe_route(method, path, headers, body, query)

                    send_response(socket, status, response_headers, response_body)
                    log(peer, method, path, status, started)

                  {:error, :too_large} ->
                    respond(socket, 413, %{"error" => "payload_too_large"}, peer, path, started)

                  {:error, :timeout} ->
                    respond(socket, 408, %{"error" => "timeout"}, peer, path, started)

                  {:error, _reason} ->
                    respond(socket, 400, %{"error" => "invalid_body"}, peer, path, started)
                end
            end

          {:error, _reason} ->
            respond(socket, 400, %{"error" => "invalid_request"}, peer, "?", started)
        end

      {:error, :too_large} ->
        respond(socket, 413, %{"error" => "headers_too_large"}, peer, "?", started)

      {:error, :timeout} ->
        respond(socket, 408, %{"error" => "timeout"}, peer, "?", started)

      {:error, _reason} ->
        respond(socket, 400, %{"error" => "invalid_request"}, peer, "?", started)
    end
  after
    :gen_tcp.close(socket)
  end

  defp safe_route(method, path, headers, body, query) do
    AccountService.Router.handle(method, path, headers, body, query: query)
  rescue
    error ->
      Logger.error("Route en échec : #{Exception.message(error)}")
      AccountService.Router.json(500, %{"error" => "internal_error"})
  end

  defp quota_options(opts) do
    [
      limit: Keyword.get(opts, :rate_limit, 60),
      window_ms: Keyword.get(opts, :rate_window_ms, 60_000)
    ]
  end

  # ————— Lecture —————

  defp read_head(socket, acc) do
    cond do
      String.contains?(acc, "\r\n\r\n") ->
        [head, rest] = String.split(acc, "\r\n\r\n", parts: 2)
        {:ok, head, rest}

      byte_size(acc) > @max_head_bytes ->
        {:error, :too_large}

      true ->
        case :gen_tcp.recv(socket, 0, @read_timeout) do
          {:ok, data} -> read_head(socket, acc <> data)
          {:error, :timeout} -> {:error, :timeout}
          {:error, reason} -> {:error, reason}
        end
    end
  end

  defp parse_head(head) do
    case String.split(head, "\r\n") do
      [request_line | header_lines] ->
        with [method, target, version] <- String.split(request_line, " ", parts: 3),
             true <- String.starts_with?(version, "HTTP/1."),
             true <- byte_size(target) <= 2_048 do
          headers =
            header_lines
            |> Enum.map(fn line ->
              case String.split(line, ":", parts: 2) do
                [key, value] -> {String.downcase(String.trim(key)), String.trim(value)}
                _ -> nil
              end
            end)
            |> Enum.reject(&is_nil/1)

          {:ok, method, target, headers}
        else
          _ -> {:error, :invalid_request_line}
        end

      _ ->
        {:error, :invalid_request_line}
    end
  end

  defp read_body(socket, headers, rest) do
    case header_value(headers, "content-length") do
      nil ->
        {:ok, rest}

      value ->
        case Integer.parse(value) do
          {length, ""} when length < 0 ->
            {:error, :invalid_length}

          {length, ""} when length > @max_body ->
            {:error, :too_large}

          {length, ""} ->
            collect_body(socket, rest, length)

          _ ->
            {:error, :invalid_length}
        end
    end
  end

  defp collect_body(_socket, rest, length) when byte_size(rest) >= length do
    {:ok, binary_part(rest, 0, length)}
  end

  defp collect_body(socket, rest, length) do
    case :gen_tcp.recv(socket, length - byte_size(rest), @read_timeout) do
      {:ok, data} -> collect_body(socket, rest <> data, length)
      {:error, :timeout} -> {:error, :timeout}
      {:error, reason} -> {:error, reason}
    end
  end

  defp split_query(target) do
    case String.split(target, "?", parts: 2) do
      [path] -> {path, %{}}
      [path, query] -> {path, URI.decode_query(query)}
    end
  rescue
    _ -> {target, %{}}
  end

  # ————— Écriture —————

  defp respond(socket, status, payload, peer, path, started) do
    {status, headers, body} = AccountService.Router.json(status, payload)
    send_response(socket, status, headers, body)
    log(peer, "-", path, status, started)
  end

  defp send_response(socket, status, headers, body) do
    reason = Map.get(@reasons, status, "OK")

    header_lines =
      headers
      |> Enum.map(fn {key, value} -> "#{key}: #{value}\r\n" end)
      |> Enum.join()

    payload =
      "HTTP/1.1 #{status} #{reason}\r\n" <>
        header_lines <>
        "content-length: #{byte_size(body)}\r\n" <>
        "connection: close\r\n\r\n" <> body

    :gen_tcp.send(socket, payload)
  end

  defp log(peer, method, path, status, started) do
    duration = System.monotonic_time(:millisecond) - started
    Logger.info("#{peer} #{method} #{path} → #{status} (#{duration} ms)")
  end

  defp peer_ip(socket) do
    case :inet.peername(socket) do
      {:ok, {ip, _port}} -> ip |> :inet.ntoa() |> to_string()
      _ -> "inconnu"
    end
  end

  defp has_header?(headers, name), do: not is_nil(header_value(headers, name))

  defp header_value(headers, name) do
    Enum.find_value(headers, fn {key, value} ->
      if key == name, do: value, else: nil
    end)
  end
end
