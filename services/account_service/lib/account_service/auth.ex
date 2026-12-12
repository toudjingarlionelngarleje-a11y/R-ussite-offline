defmodule AccountService.Auth do
  @moduledoc """
  Vérification du jeton porteur, en temps constant.

  Le service n’expose aucune route sans jeton, sauf `/health` (qui ne révèle
  ni secret ni donnée personnelle). La comparaison ne s’arrête pas au premier
  caractère différent : la durée de traitement ne dépend pas du jeton fourni.
  """

  import Bitwise

  @doc """
  Extrait le jeton d’un en-tête `authorization` (`Bearer …`).

  Renvoie `nil` si l’en-tête est absent, mal formé ou d’un autre schéma.
  """
  def bearer_token(nil), do: nil

  def bearer_token(header) when is_binary(header) do
    case String.split(header, " ", parts: 2) do
      [scheme, token] ->
        if String.downcase(String.trim(scheme)) == "bearer" do
          case String.trim(token) do
            "" -> nil
            value -> value
          end
        else
          nil
        end

      _ ->
        nil
    end
  end

  def bearer_token(_header), do: nil

  @doc """
  Compare deux jetons sans révéler, par le temps de réponse, le préfixe correct.

  Les longueurs sont comparées d’abord (ce n’est pas un secret : un jeton
  attendu a une longueur connue), puis tous les octets sont parcourus.
  """
  def secure_compare(nil, _expected), do: false
  def secure_compare(_provided, nil), do: false

  def secure_compare(provided, expected) when is_binary(provided) and is_binary(expected) do
    if byte_size(provided) != byte_size(expected) do
      false
    else
      provided
      |> :binary.bin_to_list()
      |> Enum.zip(:binary.bin_to_list(expected))
      |> Enum.reduce(0, fn {a, b}, acc -> acc ||| bxor(a, b) end)
      |> Kernel.==(0)
    end
  end

  @doc """
  Autorise ou refuse une requête.

  `:public` : route ouverte (`/health`).
  `:protected` : jeton obligatoire.
  """
  def authorize(_headers, :public), do: :ok

  def authorize(headers, :protected) do
    provided = headers |> header_value("authorization") |> bearer_token()
    expected = AccountService.service_token()

    cond do
      is_nil(expected) -> {:error, :not_configured}
      secure_compare(provided, expected) -> :ok
      true -> {:error, :unauthorized}
    end
  end

  @doc "Recherche un en-tête sans tenir compte de la casse."
  def header_value(headers, name) do
    wanted = String.downcase(name)

    Enum.find_value(headers, fn {key, value} ->
      if String.downcase(to_string(key)) == wanted, do: to_string(value), else: nil
    end)
  end
end
