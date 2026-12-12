defmodule AccountAudit do
  @moduledoc """
  Vérificateur **Elixir** des comptes de Réussite Offline (v77.1).

  L’application (React + TypeScript, v77.0) réinsère les anciens comptes de
  l’appareil, les envoie au Cloud et propose un export JSON « sauvegarde des
  comptes ». Ce module relit cet export **sans navigateur et sans réseau** et
  répond à trois questions :

    1. la sauvegarde est-elle complète (e-mails valides, identifiants
       utilisables, progression présente, comptes confirmés dans le Cloud) ?
    2. la même règle de fusion que l’application est-elle bien respectée
       (doublons par e-mail, mot de passe jamais perdu, champs vides complétés) ?
    3. l’appareil et le Cloud sont-ils d’accord (comptes à réinsérer, comptes
       orphelins côté Cloud, divergences de plan ou de nom) ?

  Aucun secret n’est jamais affiché ni recopié : seules des **présences**
  (`true` / `false`) sont rapportées.

  Aucune dépendance externe : tout repose sur la bibliothèque standard
  d’Elixir (et `JSON`, livré avec Elixir 1.18 / OTP 27).
  """

  @version "1.0.0"

  @mutable_fields [
    :name,
    :category,
    :country,
    :study_level,
    :exam_id,
    :exam_date,
    :current_level,
    :daily_minutes,
    :rest_days,
    :target_score,
    :plan,
    :premium_until,
    :premium_plan,
    :premium_since,
    :onboarding_completed,
    :selected_subject_ids
  ]

  @email_regex ~r/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u

  @key_aliases %{
    "passwordHash" => :password_hash,
    "password_hash" => :password_hash,
    "authProvider" => :auth_provider,
    "auth_provider" => :auth_provider,
    "googleSub" => :google_sub,
    "google_sub" => :google_sub,
    "studyLevel" => :study_level,
    "study_level" => :study_level,
    "examId" => :exam_id,
    "exam_id" => :exam_id,
    "currentLevel" => :current_level,
    "current_level" => :current_level,
    "dailyMinutes" => :daily_minutes,
    "daily_minutes" => :daily_minutes,
    "restDays" => :rest_days,
    "rest_days" => :rest_days,
    "targetScore" => :target_score,
    "target_score" => :target_score,
    "selectedSubjectIds" => :selected_subject_ids,
    "selected_subject_ids" => :selected_subject_ids,
    "examDate" => :exam_date,
    "exam_date" => :exam_date,
    "premiumUntil" => :premium_until,
    "premium_until" => :premium_until,
    "premiumPlan" => :premium_plan,
    "premium_plan" => :premium_plan,
    "premiumSince" => :premium_since,
    "premium_since" => :premium_since,
    "onboardingCompleted" => :onboarding_completed,
    "onboarding_completed" => :onboarding_completed,
    "createdAt" => :created_at,
    "created_at" => :created_at,
    "cloudStatus" => :cloud_status,
    "cloud_status" => :cloud_status,
    "cloudStatePresent" => :cloud_state_present,
    "cloud_state_present" => :cloud_state_present,
    "cloudStateJson" => :cloud_state_present,
    "cloud_state_json" => :cloud_state_present,
    "hasPassword" => :password_present_flag,
    "has_password" => :password_present_flag,
    "passwordPresent" => :password_present_flag,
    "password_present" => :password_present_flag,
    "offlineOnly" => :offline_only,
    "offline_only" => :offline_only
  }

  @doc "Version de l’outil."
  def version, do: @version

  # ————————————————————— Lecture —————————————————————

  @doc """
  Décode un fichier JSON (export de l’application ou vidage Cloud).
  """
  def load_json(path) when is_binary(path) do
    case File.read(path) do
      {:ok, raw} ->
        case decode(raw) do
          {:ok, payload} -> {:ok, payload}
          {:error, _} -> {:error, :json_invalide}
        end

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp decode(raw) do
    cond do
      Code.ensure_loaded?(JSON) and function_exported?(JSON, :decode, 1) ->
        case JSON.decode(raw) do
          {:ok, value} -> {:ok, value}
          {:error, reason} -> {:error, reason}
        end

      Code.ensure_loaded?(:json) ->
        try do
          {:ok, :json.decode(raw)}
        rescue
          _ -> {:error, :json_invalide}
        catch
          _, _ -> {:error, :json_invalide}
        end

      true ->
        {:error, :json_indisponible}
    end
  end

  @doc """
  Extrait les fiches brutes d’un export : liste directe, `accounts`,
  `profiles`, `data.accounts`, etc.
  """
  def accounts(payload) when is_list(payload), do: Enum.filter(payload, &is_map/1)

  def accounts(payload) when is_map(payload) do
    payload
    |> candidate_lists()
    |> Enum.find([], fn list -> Enum.any?(list, &is_map/1) end)
  end

  def accounts(_payload), do: []

  defp candidate_lists(payload) do
    direct =
      for key <- ["accounts", "profiles", "users", "comptes", "userProfiles"],
          is_list(payload[key]),
          do: payload[key]

    nested =
      for key <- ["data", "state", "snapshot", "payload"],
          is_map(payload[key]),
          list <- candidate_lists(payload[key]),
          do: list

    direct ++ nested
  end

  # ————————————————————— Normalisation —————————————————————

  @doc """
  Normalise une fiche brute en carte `snake_case` (sans jamais exposer le
  contenu d’un mot de passe : seule sa présence est conservée).

  Renvoie `{:ok, fiche}`, `{:error, :email_invalide}`, `{:error, :fiche_illisible}`
  ou `{:error, :compte_local_historique}`.
  """
  def normalize(raw) when is_map(raw) do
    fiche = atomize(raw)

    cond do
      fiche[:offline_only] == true ->
        {:error, :compte_local_historique}

      true ->
        email = normalize_email(fiche[:email])

        cond do
          email == "" -> {:error, :fiche_illisible}
          not Regex.match?(@email_regex, email) -> {:error, :email_invalide}
          true -> {:ok, build_fiche(fiche, email)}
        end
    end
  end

  def normalize(_raw), do: {:error, :fiche_illisible}

  defp build_fiche(fiche, email) do
    password_present =
      usable_hash?(fiche[:password_hash]) or fiche[:password_present_flag] == true

    fingerprint =
      if usable_hash?(fiche[:password_hash]),
        do: :erlang.phash2(fiche[:password_hash]),
        else: nil
    google_sub = presence(fiche[:google_sub])

    %{
      id: presence(fiche[:id]) || "profil-#{email}",
      email: email,
      name: presence(fiche[:name]) || (email |> String.split("@") |> hd()),
      password_present: password_present,
      password_fingerprint: fingerprint,
      google_sub: google_sub,
      auth_provider: if(fiche[:auth_provider] == "google", do: "google", else: "password"),
      category: presence(fiche[:category]) || "lyceen",
      country: presence(fiche[:country]) || "Tchad",
      study_level: presence(fiche[:study_level]),
      exam_id: presence(fiche[:exam_id]),
      exam_date: presence(fiche[:exam_date]),
      current_level: presence(fiche[:current_level]) || "intermediaire",
      daily_minutes: number(fiche[:daily_minutes], 45),
      rest_days: list_of_ints(fiche[:rest_days], [0]),
      target_score: number(fiche[:target_score], 70),
      plan: if(fiche[:plan] == "premium", do: "premium", else: "gratuit"),
      premium_until: presence(fiche[:premium_until]),
      premium_plan: presence(fiche[:premium_plan]),
      premium_since: presence(fiche[:premium_since]),
      selected_subject_ids: list_of_strings(fiche[:selected_subject_ids], ["maths", "physique", "svt"]),
      onboarding_completed: fiche[:onboarding_completed] != false,
      created_at: presence(fiche[:created_at]),
      cloud_status: presence(fiche[:cloud_status]) || "inconnu",
      cloud_state_present: cloud_state_present?(fiche)
    }
  end

  defp atomize(raw) do
    Enum.reduce(raw, %{}, fn {key, value}, acc ->
      atom_key =
        case Map.fetch(@key_aliases, to_string(key)) do
          {:ok, canonical} -> canonical
          :error -> safe_existing_atom(to_string(key))
        end

      case atom_key do
        nil -> acc
        key_atom -> Map.put(acc, key_atom, value)
      end
    end)
  end

  defp safe_existing_atom(key) do
    String.to_existing_atom(key)
  rescue
    ArgumentError -> nil
  end

  @doc "Normalise une adresse e-mail (minuscules, sans espaces)."
  def normalize_email(value) when is_binary(value) do
    value |> String.trim() |> String.downcase()
  end

  def normalize_email(_value), do: ""

  defp presence(value) when is_binary(value) do
    trimmed = String.trim(value)
    if trimmed == "", do: nil, else: trimmed
  end

  defp presence(_value), do: nil

  defp usable_hash?(value) when is_binary(value) do
    trimmed = String.trim(value)
    trimmed != "" and trimmed != "demo_hashed_local"
  end

  defp usable_hash?(_value), do: false

  defp cloud_state_present?(fiche) do
    case Map.get(fiche, :cloud_state_present) do
      nil -> true
      false -> false
      "" -> false
      "false" -> false
      _ -> true
    end
  end

  defp number(value, _default) when is_number(value), do: value
  defp number(value, default) when is_binary(value) do
    case Float.parse(value) do
      {parsed, _} -> parsed
      :error -> default
    end
  end

  defp number(_value, default), do: default

  defp list_of_ints(value, default) when is_list(value) do
    case Enum.filter(value, &is_number/1) do
      [] -> default
      filtered -> Enum.map(filtered, &trunc/1)
    end
  end

  defp list_of_ints(_value, default), do: default

  defp list_of_strings(value, default) when is_list(value) do
    case Enum.filter(value, &is_binary/1) do
      [] -> default
      filtered -> filtered
    end
  end

  defp list_of_strings(_value, default), do: default

  # ————————————————————— Fusion (même règle que l’application) —————————————————————

  @doc """
  Fusionne deux fiches du même e-mail : `primary` a priorité, `secondary` ne
  complète que les champs vides. Un mot de passe utilisable n’est jamais perdu
  et la date de création la plus ancienne est conservée.

  Renvoie `{fiche_fusionnée, conflits}`.
  """
  def merge(primary, secondary) do
    password_present = primary.password_present or secondary.password_present

    fingerprint =
      cond do
        primary.password_present -> primary.password_fingerprint
        secondary.password_present -> secondary.password_fingerprint
        true -> nil
      end

    conflicts =
      if primary.password_present and secondary.password_present and
           not is_nil(primary.password_fingerprint) and
           primary.password_fingerprint != secondary.password_fingerprint do
        ["mot de passe"]
      else
        []
      end

    merged =
      primary
      |> Map.put(:password_present, password_present)
      |> Map.put(:password_fingerprint, fingerprint)
      |> Map.put(:google_sub, primary.google_sub || secondary.google_sub)

    merged =
      case {merged.created_at, secondary.created_at} do
        {nil, value} when is_binary(value) -> Map.put(merged, :created_at, value)
        {current, value} when is_binary(current) and is_binary(value) and value < current ->
          Map.put(merged, :created_at, value)

        _ ->
          merged
      end

    merge_fields(merged, secondary, conflicts)
  end

  defp merge_fields(merged, secondary, conflicts) do
    Enum.reduce(@mutable_fields, {merged, conflicts}, fn field, {acc, found} ->
      current = acc[field]
      other = secondary[field]

      cond do
        empty?(current) and not empty?(other) ->
          {Map.put(acc, field, other), found}

        not empty?(current) and not empty?(other) and not same?(current, other) ->
          {acc, found ++ [Atom.to_string(field)]}

        true ->
          {acc, found}
      end
    end)
  end

  defp empty?(nil), do: true
  defp empty?(""), do: true
  defp empty?([]), do: true
  defp empty?(_value), do: false

  defp same?(a, b), do: normalize_compare(a) == normalize_compare(b)

  defp normalize_compare(value) when is_float(value) do
    if value == Float.round(value), do: trunc(value), else: value
  end

  defp normalize_compare(value), do: value

  # ————————————————————— Audit —————————————————————

  @doc """
  Audite un export. `opts` accepte `:source` (nom lisible du fichier) et
  `:maintenant` (horodatage ISO, pour des rapports reproductibles).
  """
  def audit(payload, opts \\ []) do
    raw_accounts = accounts(payload)

    {fiches, erreurs} =
      Enum.reduce(raw_accounts, {[], []}, fn raw, {fiches, erreurs} ->
        case normalize(raw) do
          {:ok, fiche} -> {[fiche | fiches], erreurs}
          {:error, reason} -> {fiches, [erreur_fiche(reason, raw) | erreurs]}
        end
      end)

    fiches = Enum.reverse(fiches)
    erreurs = Enum.reverse(erreurs)

    doublons = doublons(fiches)
    anomalies = erreurs ++ doublons ++ Enum.flat_map(fiches, &anomalies_fiche/1)
    avertissements =
      Enum.flat_map(fiches, &avertissements_fiche/1) ++ avertissements_schema(payload)

    uniques = fiches |> Enum.map(& &1.email) |> Enum.uniq()

    %{
      "outil" => "account_audit",
      "version" => @version,
      "schema" => schema_de(payload),
      "genere_le" => opts[:maintenant] || DateTime.utc_now() |> DateTime.to_iso8601(),
      "source" => opts[:source],
      "resume" => %{
        "fiches" => length(raw_accounts),
        "comptes_uniques" => length(uniques),
        "doublons" => length(doublons),
        "anomalies" => length(anomalies),
        "avertissements" => length(avertissements),
        "avec_mot_de_passe" => Enum.count(fiches, & &1.password_present),
        "avec_progression" => Enum.count(fiches, & &1.cloud_state_present),
        "confirmes_cloud" => Enum.count(fiches, &(&1.cloud_status == "synced"))
      },
      "comptes" => Enum.map(uniques, &resume_compte(fiches, &1)),
      "anomalies" => anomalies,
      "avertissements" => avertissements
    }
  end

  @doc """
  Schéma déclaré par l’export (`schemaVersion`), ou `nil` pour un vidage Cloud.

  Un schéma inconnu n’est pas une erreur : l’audit se poursuit, mais le rapport
  le signale pour que l’application et l’outil restent alignés.
  """
  def schema_de(payload) when is_map(payload) do
    case payload["schemaVersion"] || payload["schema_version"] do
      value when is_binary(value) -> value
      _ -> nil
    end
  end

  def schema_de(_payload), do: nil

  defp erreur_fiche(reason, raw) do
    email =
      case raw do
        %{"email" => value} -> normalize_email(value)
        %{email: value} -> normalize_email(value)
        _ -> ""
      end

    %{
      "code" => Atom.to_string(reason),
      "email" => if(email == "", do: "(sans e-mail)", else: email),
      "message" => message(reason)
    }
  end

  defp message(:email_invalide), do: "Adresse e-mail invalide : la fiche ne peut pas être réinsérée."
  defp message(:fiche_illisible), do: "Fiche sans adresse e-mail exploitable."
  defp message(:compte_local_historique), do: "Ancien compte local (prénom seul) volontairement écarté."

  defp message(:sans_identifiant),
    do: "Aucun mot de passe utilisable et aucun identifiant Google : le compte ne peut pas ouvrir de session."

  defp message(:sans_progression), do: "Progression absente : la fiche n’a pas d’état Cloud à restaurer."

  defp message(:doublon), do: "Même adresse e-mail présente plusieurs fois : un doublon doit être fusionné."

  defp message(:onboarding_incomplet),
    do: "Inscription non terminée (onboardingCompleted = false)."

  defp message(:cloud_non_confirme),
    do: "Compte non confirmé dans le Cloud : la sauvegarde n’a pas été relue."

  defp message(:champ_manquant), do: "Champ de profil manquant (niveau, examen ou nom)."

  defp message(_other), do: "Anomalie détectée."

  defp anomalies_fiche(fiche) do
    identifiant =
      if fiche.password_present or fiche.google_sub do
        []
      else
        [finding(:sans_identifiant, fiche)]
      end

    progression =
      if fiche.cloud_state_present do
        []
      else
        [finding(:sans_progression, fiche)]
      end

    identifiant ++ progression
  end

  defp avertissements_fiche(fiche) do
    onboarding =
      if fiche.onboarding_completed do
        []
      else
        [finding(:onboarding_incomplet, fiche)]
      end

    cloud =
      if fiche.cloud_status in ["pending", "error"] do
        [finding(:cloud_non_confirme, fiche)]
      else
        []
      end

    champs =
      if is_nil(fiche.study_level) or is_nil(fiche.exam_id) do
        [finding(:champ_manquant, fiche)]
      else
        []
      end

    onboarding ++ cloud ++ champs
  end

  # Le schéma attendu est produit par `src/lib/accountAuditExport.ts` (v77.1).
  @schema_connu "account-audit-1"

  defp avertissements_schema(payload) do
    case schema_de(payload) do
      nil ->
        []

      @schema_connu ->
        []

      autre ->
        [
          %{
            "code" => "schema_inconnu",
            "email" => "(export)",
            "message" =>
              "Schéma « #{autre} » inconnu de l’outil (attendu : #{@schema_connu}) : vérifie la version de l’application."
          }
        ]
    end
  end

  defp finding(code, fiche) do
    %{
      "code" => Atom.to_string(code),
      "email" => fiche.email,
      "message" => message(code)
    }
  end

  defp doublons(fiches) do
    fiches
    |> Enum.group_by(& &1.email)
    |> Enum.filter(fn {_email, list} -> length(list) > 1 end)
    |> Enum.map(fn {email, list} ->
      %{
        "code" => "doublon",
        "email" => email,
        "message" => "#{length(list)} fiches pour cette adresse — #{message(:doublon)}"
      }
    end)
    |> Enum.sort_by(& &1["email"])
  end

  defp resume_compte(fiches, email) do
    fiche = Enum.find(fiches, &(&1.email == email))

    %{
      "email" => email,
      "nom" => fiche.name,
      "plan" => fiche.plan,
      "mot_de_passe" => fiche.password_present,
      "google" => not is_nil(fiche.google_sub),
      "progression" => fiche.cloud_state_present,
      "statut_cloud" => fiche.cloud_status,
      "inscription_terminee" => fiche.onboarding_completed
    }
  end

  # ————————————————————— Rapprochement appareil / Cloud —————————————————————

  @doc """
  Compare l’export de l’appareil et un export du Cloud.

  Renvoie une carte avec les comptes à réinsérer, les comptes orphelins du
  Cloud (archivés sans profil) et les divergences de plan ou de nom.
  """
  def reconcile(device_payload, cloud_payload, opts \\ []) do
    device = fiches(device_payload)
    cloud = fiches(cloud_payload)

    device_by_email = Map.new(device, &{&1.email, &1})
    cloud_by_email = Map.new(cloud, &{&1.email, &1})

    a_reinserer =
      device_by_email
      |> Map.keys()
      |> Enum.reject(&Map.has_key?(cloud_by_email, &1))
      |> Enum.sort()

    orphelins =
      cloud_by_email
      |> Map.keys()
      |> Enum.reject(&Map.has_key?(device_by_email, &1))
      |> Enum.sort()

    divergences =
      device_by_email
      |> Map.keys()
      |> Enum.filter(&Map.has_key?(cloud_by_email, &1))
      |> Enum.sort()
      |> Enum.flat_map(fn email ->
        d = device_by_email[email]
        c = cloud_by_email[email]

        champs =
          for {cle, etiquette, valeur_appareil, valeur_cloud} <- [
                {:plan, "plan", d.plan, c.plan},
                {:name, "nom", d.name, c.name},
                {:study_level, "niveau", d.study_level, c.study_level}
              ],
              valeur_appareil != valeur_cloud do
            %{
              "email" => email,
              "champ" => etiquette,
              "appareil" => valeur_appareil,
              "cloud" => valeur_cloud,
              "cle" => Atom.to_string(cle)
            }
          end

        champs
      end)

    %{
      "outil" => "account_audit",
      "version" => @version,
      "genere_le" => opts[:maintenant] || DateTime.utc_now() |> DateTime.to_iso8601(),
      "appareil" => %{"comptes" => length(device), "uniques" => length(Map.keys(device_by_email))},
      "cloud" => %{"comptes" => length(cloud), "uniques" => length(Map.keys(cloud_by_email))},
      "a_reinserer" => a_reinserer,
      "orphelins_cloud" => orphelins,
      "divergences" => divergences,
      "resume" => %{
        "a_reinserer" => length(a_reinserer),
        "orphelins_cloud" => length(orphelins),
        "divergences" => length(divergences),
        "accord" => a_reinserer == [] and orphelins == [] and divergences == []
      }
    }
  end

  defp fiches(payload) do
    payload
    |> accounts()
    |> Enum.map(&normalize/1)
    |> Enum.filter(&match?({:ok, _}, &1))
    |> Enum.map(fn {:ok, fiche} -> fiche end)
  end

  # ————————————————————— Restitution —————————————————————

  @doc "Rend le rapport lisible pour un humain (français)."
  def format_text(%{"resume" => resume} = report) when is_map(resume) and is_map_key(resume, "comptes_uniques") do
    lignes = [
      "Vérification des comptes — outil #{report["version"]}",
      "Source : #{report["source"] || "(mémoire)"}",
      "",
      "Fiches lues          : #{resume["fiches"]}",
      "Comptes uniques      : #{resume["comptes_uniques"]}",
      "Avec mot de passe    : #{resume["avec_mot_de_passe"]}",
      "Avec progression     : #{resume["avec_progression"]}",
      "Confirmés dans le Cloud : #{resume["confirmes_cloud"]}",
      "",
      "Comptes :",
      liste_ou_rien(report["comptes"] || [], &ligne_compte/1),
      "",
      "Anomalies (#{resume["anomalies"]}) :",
      liste_ou_rien(report["anomalies"], &"— #{&1["email"]} : #{&1["message"]}"),
      "",
      "Avertissements (#{resume["avertissements"]}) :",
      liste_ou_rien(report["avertissements"], &"— #{&1["email"]} : #{&1["message"]}"),
      "",
      verdict(report)
    ]

    Enum.join(lignes, "\n")
  end

  def format_text(%{"resume" => resume} = report) when is_map_key(resume, "a_reinserer") do
    lignes = [
      "Rapprochement appareil / Cloud — outil #{report["version"]}",
      "Appareil : #{report["appareil"]["comptes"]} fiche(s) (#{report["appareil"]["uniques"]} comptes)",
      "Cloud    : #{report["cloud"]["comptes"]} fiche(s) (#{report["cloud"]["uniques"]} comptes)",
      "",
      "À réinsérer dans le Cloud (#{resume["a_reinserer"]}) :",
      liste_ou_rien(report["a_reinserer"], &"— #{&1}"),
      "",
      "Présents dans le Cloud mais absents de l’appareil (#{resume["orphelins_cloud"]}) :",
      liste_ou_rien(report["orphelins_cloud"], &"— #{&1}"),
      "",
      "Divergences (#{resume["divergences"]}) :",
      liste_ou_rien(report["divergences"], fn d ->
        "— #{d["email"]} · #{d["champ"]} : appareil « #{d["appareil"]} » / cloud « #{d["cloud"]} »"
      end),
      "",
      if(resume["accord"],
        do: "Verdict : appareil et Cloud sont d’accord, aucun compte n’est oublié.",
        else: "Verdict : des comptes ne sont pas au même endroit — voir les listes ci-dessus."
      )
    ]

    Enum.join(lignes, "\n")
  end

  # Une ligne par compte : nom, plan, puis les présences vérifiées.
  defp ligne_compte(compte) do
    marque = fn present -> if present, do: "oui", else: "NON" end

    "— #{compte["email"]} · #{compte["nom"]} · plan #{compte["plan"]} · " <>
      "mot de passe #{marque.(compte["mot_de_passe"])} · " <>
      "Google #{marque.(compte["google"])} · " <>
      "progression #{marque.(compte["progression"])} · " <>
      "cloud #{compte["statut_cloud"]}"
  end

  defp liste_ou_rien([], _fun), do: "  (aucun)"

  defp liste_ou_rien(liste, fun) do
    liste |> Enum.map(&("  " <> fun.(&1))) |> Enum.join("\n")
  end

  defp verdict(report) do
    cond do
      report["resume"]["anomalies"] > 0 ->
        "Verdict : ANOMALIES — la sauvegarde doit être corrigée avant d’être considérée comme complète."

      report["resume"]["avertissements"] > 0 ->
        "Verdict : conforme, avec des points à surveiller."

      true ->
        "Verdict : sauvegarde complète et cohérente."
    end
  end

  @doc """
  Code de sortie : 0 si la sauvegarde est saine, 2 en cas d’anomalie
  (ou d’avertissement en mode `strict`).
  """
  def exit_code(report, strict? \\ false) do
    resume = report["resume"] || %{}

    cond do
      Map.get(resume, "anomalies", 0) > 0 -> 2
      Map.get(resume, "accord") == false -> 2
      strict? and Map.get(resume, "avertissements", 0) > 0 -> 2
      true -> 0
    end
  end
end
