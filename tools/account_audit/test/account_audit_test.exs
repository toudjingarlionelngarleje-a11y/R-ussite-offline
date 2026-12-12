defmodule AccountAuditTest do
  @moduledoc """
  v77.1 — Tests du vérificateur Elixir des comptes.

  Deux familles de garanties : la **règle de fusion** utilisée par
  l’application (v77.0, `src/lib/accountRestore.ts`) est reproduite à
  l’identique, et l’**audit** détecte bien les sauvegardes incomplètes
  (doublons, comptes sans identifiant, progression absente, Cloud non
  confirmé) sans jamais exposer un secret.
  """
  use ExUnit.Case, async: true

  alias AccountAudit
  alias AccountAudit.CLI

  @hash_a "pbkdf2$120000$abcdef$0123456789abcdef0123456789abcdef"
  @hash_b "pbkdf2$120000$fedcba$fedcba9876543210fedcba9876543210"

  defp fiche(overrides \\ %{}) do
    Map.merge(
      %{
        "id" => "profile-1",
        "name" => "Amina",
        "email" => "amina@example.com",
        "passwordHash" => @hash_a,
        "category" => "lyceen",
        "country" => "Tchad",
        "studyLevel" => "Terminale (Baccalauréat)",
        "examId" => "bac-scientifique",
        "selectedSubjectIds" => ["maths"],
        "examDate" => "2027-06-01",
        "currentLevel" => "intermediaire",
        "dailyMinutes" => 45,
        "restDays" => [0],
        "targetScore" => 70,
        "plan" => "gratuit",
        "createdAt" => "2025-09-01T10:00:00.000Z",
        "onboardingCompleted" => true
      },
      overrides
    )
  end

  defp export(accounts), do: %{"accounts" => accounts}

  describe "normalisation" do
    test "une fiche d’export est normalisée et l’adresse passe en minuscules" do
      {:ok, normalized} = AccountAudit.normalize(fiche(%{"email" => "  Amina@Example.COM "}))

      assert normalized.email == "amina@example.com"
      assert normalized.password_present == true
      assert normalized.plan == "gratuit"
      assert normalized.study_level == "Terminale (Baccalauréat)"
      assert normalized.onboarding_completed == true
    end

    test "les comptes locaux historiques sont écartés" do
      assert {:error, :compte_local_historique} =
               AccountAudit.normalize(fiche(%{"offlineOnly" => true}))
    end

    test "une adresse invalide est refusée" do
      assert {:error, :email_invalide} =
               AccountAudit.normalize(fiche(%{"email" => "pas-un-email"}))

      assert {:error, :fiche_illisible} = AccountAudit.normalize(%{"email" => " "})
    end

    test "un compte Google sans mot de passe est accepté" do
      {:ok, normalized} =
        AccountAudit.normalize(%{
          "email" => "google@example.com",
          "passwordHash" => "",
          "googleSub" => "google-123",
          "authProvider" => "google"
        })

      assert normalized.password_present == false
      assert normalized.google_sub == "google-123"
    end

    test "le contenu du mot de passe n’est jamais conservé, seule son empreinte" do
      {:ok, normalized} = AccountAudit.normalize(fiche())

      assert normalized.password_fingerprint == :erlang.phash2(@hash_a)
      refute Map.has_key?(normalized, :password_hash)
    end

    test "un booléen hasPassword suffit à déclarer le mot de passe présent" do
      {:ok, normalized} =
        AccountAudit.normalize(%{"email" => "cloud@example.com", "hasPassword" => true})

      assert normalized.password_present == true
    end
  end

  describe "fusion (même règle que l’application)" do
    test "la fiche principale garde son nom et récupère le mot de passe manquant" do
      {:ok, primary} = AccountAudit.normalize(fiche(%{"passwordHash" => "", "name" => "Amina B."}))
      {:ok, secondary} = AccountAudit.normalize(fiche(%{"passwordHash" => @hash_b, "name" => "Ancien nom"}))

      {merged, conflicts} = AccountAudit.merge(primary, secondary)

      assert merged.name == "Amina B."
      assert merged.password_present == true
      assert merged.password_fingerprint == :erlang.phash2(@hash_b)
      assert "name" in conflicts
    end

    test "la date de création la plus ancienne est conservée et un conflit de plan est signalé" do
      {:ok, primary} =
        AccountAudit.normalize(fiche(%{"plan" => "premium", "createdAt" => "2025-10-01T00:00:00.000Z"}))

      {:ok, secondary} =
        AccountAudit.normalize(fiche(%{"plan" => "gratuit", "createdAt" => "2025-01-01T00:00:00.000Z"}))

      {merged, conflicts} = AccountAudit.merge(primary, secondary)

      assert merged.created_at == "2025-01-01T00:00:00.000Z"
      assert merged.plan == "premium"
      assert "plan" in conflicts
    end

    test "deux mots de passe différents produisent un conflit explicite" do
      {:ok, primary} = AccountAudit.normalize(fiche(%{"passwordHash" => @hash_a}))
      {:ok, secondary} = AccountAudit.normalize(fiche(%{"passwordHash" => @hash_b}))

      {_merged, conflicts} = AccountAudit.merge(primary, secondary)

      assert "mot de passe" in conflicts
    end

    test "une fiche vide est complétée, jamais l’inverse" do
      {:ok, primary} = AccountAudit.normalize(fiche(%{"studyLevel" => "", "name" => "Amina"}))
      {:ok, secondary} = AccountAudit.normalize(fiche(%{"studyLevel" => "Terminale", "name" => ""}))

      {merged, _conflicts} = AccountAudit.merge(primary, secondary)

      assert merged.study_level == "Terminale"
      assert merged.name == "Amina"
    end
  end

  describe "audit d’une sauvegarde" do
    test "une sauvegarde saine ne produit ni anomalie ni avertissement" do
      report = AccountAudit.audit(export([fiche()]))

      assert report["resume"]["comptes_uniques"] == 1
      assert report["resume"]["anomalies"] == 0
      assert report["resume"]["avertissements"] == 0
      assert AccountAudit.exit_code(report) == 0
    end

    test "le même e-mail écrit deux fois est un doublon fatal" do
      report =
        AccountAudit.audit(
          export([fiche(), fiche(%{"id" => "profile-2", "email" => "AMINA@example.com "})])
        )

      assert report["resume"]["anomalies"] == 1
      assert hd(report["anomalies"])["code"] == "doublon"
      assert AccountAudit.exit_code(report) == 2
    end

    test "un compte sans mot de passe ni identifiant Google est une anomalie" do
      report =
        AccountAudit.audit(
          export([fiche(%{"passwordHash" => "", "email" => "sans@example.com"})])
        )

      assert Enum.any?(report["anomalies"], &(&1["code"] == "sans_identifiant"))
      assert AccountAudit.exit_code(report) == 2
    end

    test "une progression absente est signalée" do
      report =
        AccountAudit.audit(
          export([fiche(%{"cloudStatePresent" => false, "email" => "vide@example.com"})])
        )

      assert Enum.any?(report["anomalies"], &(&1["code"] == "sans_progression"))
    end

    test "les avertissements n’échouent qu’en mode strict" do
      report =
        AccountAudit.audit(
          export([
            fiche(%{
              "onboardingCompleted" => false,
              "cloudStatus" => "pending",
              "email" => "attente@example.com"
            })
          ])
        )

      assert report["resume"]["avertissements"] >= 2
      assert report["resume"]["anomalies"] == 0
      assert AccountAudit.exit_code(report, false) == 0
      assert AccountAudit.exit_code(report, true) == 2
    end

    test "les comptes locaux historiques sont rapportés sans être retenus" do
      report =
        AccountAudit.audit(export([fiche(), fiche(%{"email" => "local@hors-ligne.local", "offlineOnly" => true})]))

      assert report["resume"]["comptes_uniques"] == 1
      assert Enum.any?(report["anomalies"], &(&1["code"] == "compte_local_historique"))
    end

    test "le rapport ne contient aucun secret" do
      report = AccountAudit.audit(export([fiche()]))
      encoded = JSON.encode!(report)

      refute String.contains?(encoded, @hash_a)
      refute String.contains?(encoded, "pbkdf2")
      assert String.contains?(encoded, "amina@example.com")
    end
  end

  describe "schéma d’export" do
    test "un schéma connu est reporté sans avertissement" do
      report =
        AccountAudit.audit(%{
          "schemaVersion" => "account-audit-1",
          "accounts" => [fiche()]
        })

      assert report["schema"] == "account-audit-1"
      assert report["resume"]["avertissements"] == 0
    end

    test "un schéma inconnu est signalé mais n’empêche pas l’audit" do
      report =
        AccountAudit.audit(%{
          "schemaVersion" => "account-audit-99",
          "accounts" => [fiche()]
        })

      assert report["schema"] == "account-audit-99"
      assert Enum.any?(report["avertissements"], &(&1["code"] == "schema_inconnu"))
      assert report["resume"]["anomalies"] == 0
      assert AccountAudit.exit_code(report, false) == 0
      assert AccountAudit.exit_code(report, true) == 2
    end
  end

  describe "rapprochement appareil / Cloud" do
    test "identifie les comptes à réinsérer, les orphelins et les divergences" do
      device =
        export([
          fiche(%{"email" => "amina@example.com", "plan" => "premium"}),
          fiche(%{"email" => "issouf@example.com", "id" => "p-2"})
        ])

      cloud =
        export([
          fiche(%{"email" => "amina@example.com", "plan" => "gratuit"}),
          fiche(%{"email" => "mariam@example.com", "id" => "p-3"})
        ])

      report = AccountAudit.reconcile(device, cloud)

      assert report["a_reinserer"] == ["issouf@example.com"]
      assert report["orphelins_cloud"] == ["mariam@example.com"]
      assert [divergence] = report["divergences"]
      assert divergence["email"] == "amina@example.com"
      assert divergence["champ"] == "plan"
      assert report["resume"]["accord"] == false
      assert AccountAudit.exit_code(report) == 2
    end

    test "appareil et Cloud identiques : accord total" do
      payload = export([fiche()])
      report = AccountAudit.reconcile(payload, payload)

      assert report["a_reinserer"] == []
      assert report["orphelins_cloud"] == []
      assert report["divergences"] == []
      assert report["resume"]["accord"] == true
      assert AccountAudit.exit_code(report) == 0
    end
  end

  describe "interface en ligne de commande" do
    test "--help et --version répondent sans erreur" do
      assert {:ok, aide, 0} = CLI.run(["--help"])
      assert aide =~ "account_audit"

      assert {:ok, "account_audit " <> version, 0} = CLI.run(["--version"])
      assert version == AccountAudit.version()
    end

    test "sans argument, la commande explique l’usage" do
      assert {:error, message} = CLI.run([])
      assert message =~ "--file"
    end

    test "audit d’un export réel : 2 comptes, un avertissement, sortie 0" do
      path = Path.expand("fixtures/export-appareil.json", __DIR__)
      assert {:ok, sortie, 0} = CLI.run(["--file", path])
      assert sortie =~ "Comptes uniques      : 2"
      assert sortie =~ "amina@example.com"
      assert sortie =~ "issouf@example.com"
    end

    test "le mode --json produit un rapport exploitable" do
      path = Path.expand("fixtures/export-appareil.json", __DIR__)
      assert {:ok, sortie, 0} = CLI.run(["--file", path, "--json"])
      assert {:ok, decoded} = JSON.decode(sortie)
      assert decoded["resume"]["comptes_uniques"] == 2
      assert is_list(decoded["comptes"])
    end

    test "le rapprochement avec l’export Cloud sort en code 2" do
      device = Path.expand("fixtures/export-appareil.json", __DIR__)
      cloud = Path.expand("fixtures/export-cloud.json", __DIR__)

      assert {:ok, sortie, 2} = CLI.run(["--file", device, "--cloud", cloud])
      assert sortie =~ "À réinsérer"
      assert sortie =~ "issouf@example.com"
      assert sortie =~ "mariam@example.com"
    end

    test "un fichier absent ou illisible est une erreur d’usage" do
      assert {:error, message} = CLI.run(["--file", "/tmp/inexistant-#{System.unique_integer()}.json"])
      assert message =~ "Lecture impossible"
    end
  end

  describe "lecture des fichiers" do
    test "un JSON invalide est refusé proprement" do
      path = Path.join(System.tmp_dir!(), "audit-invalide-#{System.unique_integer()}.json")
      File.write!(path, "{ pas du json")
      on_exit(fn -> File.rm(path) end)

      assert {:error, :json_invalide} = AccountAudit.load_json(path)
    end

    test "un fichier absent remonte :enoent" do
      assert {:error, :enoent} = AccountAudit.load_json("/tmp/absent-#{System.unique_integer()}.json")
    end
  end
end
