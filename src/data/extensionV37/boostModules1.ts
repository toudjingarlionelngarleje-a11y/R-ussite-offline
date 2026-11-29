import { ExtensionSubjectModules } from '../extensionV23/types';

/**
 * v37.0 — deux modules de consolidation « par la preuve » pour les matières 1 à 50.
 * Chaque module est ancré dans le programme réel de la matière.
 */
export const MODULES_V37_1: ExtensionSubjectModules = {
  maths: [
    ['suites-series-convergence', 'Suites et séries : convergence', 'Convergence, critères, sommes partielles', 'Une série converge si ses sommes partielles admettent une limite finie', 'Confondre convergence absolue et convergence simple', 'Série harmonique'],
    ['integrales-impropres', 'Intégrales impropres', 'Bornes infinies, singularités, convergence', 'Comparer à une intégrale de référence pour conclure', 'Intégrer sans vérifier la convergence', 'Intégrale de Gauss'],
  ],
  physique: [
    ['ondes-mecaniques', 'Ondes mécaniques et acoustiques', 'Fréquence, longueur d’onde, célérité', 'La célérité dépend du milieu, la fréquence de la source', 'Confondre fréquence et longueur d’onde', 'Corde de guitare'],
    ['circuits-regimes-variables', 'Circuits en régime variable', 'Condensateur, bobine, constante de temps', 'La constante de temps vaut RC ou L/R selon le circuit', 'Négliger le régime transitoire', 'Charge d’un condensateur'],
  ],
  svt: [
    ['immunologie-defense', 'Immunologie et défense de l’organisme', 'Antigène, anticorps, mémoire immunitaire', 'La réponse secondaire est plus rapide et plus intense', 'Confondre immunité innée et acquise', 'Vaccination antigrippale'],
    ['ecosystemes-cycles', 'Écosystèmes et cycles biogéochimiques', 'Chaînes trophiques, flux de matière, énergie', 'L’énergie se dissipe à chaque niveau trophique', 'Confondre cycle de matière et flux d’énergie', 'Cycle du carbone en savane'],
  ],
  philo: [
    ['philosophie-morale', 'Philosophie morale et action', 'Devoir, bonheur, liberté, responsabilité', 'Un jugement moral s’argumente, il ne se décrète pas', 'Confondre morale et opinion personnelle', 'Débat sur le mensonge'],
    ['epistemologie-sciences', 'Épistémologie des sciences', 'Expérience, hypothèse, falsifiabilité', 'Une théorie scientifique doit pouvoir être réfutée', 'Confondre preuve et simple confirmation', 'Expérience de Galilée'],
  ],
  droit: [
    ['contentieux-constitutionnel', 'Contentieux constitutionnel', 'Contrôle de constitutionnalité, bloc de constitutionnalité', 'Le juge apprécie la conformité au bloc de constitutionnalité', 'Confondre légalité et constitutionnalité', 'Saisine du Conseil constitutionnel'],
    ['organisation-administrative', 'Organisation administrative de l’État', 'Centralisation, déconcentration, décentralisation', 'Déconcentration relève de l’État, décentralisation transfère des compétences', 'Confondre déconcentration et décentralisation', 'Création d’une préfecture'],
  ],
  culture_gen: [
    ['institutions-internationales', 'Institutions internationales', 'ONU, CEMAC, Union africaine', 'Chaque organisation agit dans le cadre de son traité constitutif', 'Confondre organes délibérants et exécutifs', 'Sommet de l’Union africaine'],
    ['medias-citoyennete', 'Médias, information et citoyenneté', 'Liberté de la presse, sources, vérification', 'Une information n’est fiable que si sa source est vérifiable', 'Relayer une information sans recouper la source', 'Rumeur sur les réseaux'],
  ],
  economie: [
    ['marches-concurrence', 'Marchés, concurrence et prix', 'Offre, demande, élasticité, structures de marché', 'L’équilibre se déplace quand l’offre ou la demande se déplace', 'Confondre déplacement de courbe et déplacement le long de la courbe', 'Hausse du prix du mil'],
    ['politiques-economiques', 'Politiques économiques', 'Politique budgétaire, monétaire, effets', 'Une politique budgétaire expansive soutient la demande à court terme', 'Ignorer les délais de mise en œuvre', 'Plan de relance budgétaire'],
  ],
  gestion_projet: [
    ['planification-risques', 'Planification et gestion des risques', 'Jalons, chemin critique, registre des risques', 'Le chemin critique détermine la durée minimale du projet', 'Oublier de mettre à jour le registre des risques', 'Projet de digitalisation'],
    ['agilite-echelle', 'Agilité à l’échelle', 'Sprints, backlog, cérémonies, indicateurs', 'Un incrément livrable vaut mieux qu’un plan parfait', 'Confondre agilité et absence de planification', 'Train de releases'],
  ],
  cybersecurite: [
    ['gestion-incidents', 'Gestion des incidents de sécurité', 'Détection, confinement, éradication, retour d’expérience', 'Confiner avant de comprendre pour limiter la propagation', 'Redémarrer un serveur compromis avant analyse', 'Rançongiciel en PME'],
    ['securite-applicative', 'Sécurité applicative', 'Injections, authentification, chiffrement', 'Toute donnée d’entrée doit être validée côté serveur', 'Faire confiance à la validation côté client', 'Formulaire de connexion'],
  ],
  francais: [
    ['commentaire-compose', 'Commentaire composé', 'Axes de lecture, procédés, citations', 'Chaque axe se prouve par un procédé et une citation', 'Paraphraser le texte sans analyser', 'Texte de Césaire'],
    ['dissertation-litteraire', 'Dissertation littéraire', 'Problématique, plan dialectique, exemples', 'La problématique doit découler du sujet, pas du cours', 'Réciter le cours sans répondre au sujet', 'Sujet sur le roman'],
  ],
  histoire_geo: [
    ['colonisation-decolonisation', 'Colonisation et décolonisation', 'Conférence de Berlin, indépendances, non-alignement', 'Les indépendances s’inscrivent dans un contexte mondial bipolaire', 'Réduire la décolonisation à un seul acteur', 'Indépendance du Tchad'],
    ['geographie-urbaine', 'Géographie urbaine et croissance', 'Urbanisation, exode rural, métropolisation', 'La croissance urbaine précède souvent les équipements', 'Confondre croissance et développement urbain', 'Croissance de N’Djamena'],
  ],
  anglais: [
    ['temps-aspects', 'Temps et aspects verbaux', 'Present perfect, past simple, marqueurs', 'Le present perfect relie le passé au présent', 'Employer le past simple avec since', 'CV et lettre de motivation'],
    ['argumentation-anglaise', 'Argumentation et débat', 'Connecteurs, concession, opinion étayée', 'Une opinion s’appuie sur un exemple concret', 'Empiler les arguments sans concession', 'Débat sur l’éducation'],
  ],
  informatique: [
    ['structures-donnees', 'Structures de données', 'Listes, piles, files, arbres, complexité', 'Le choix de structure fixe le coût des opérations', 'Choisir une liste pour des recherches répétées', 'File d’impression'],
    ['tri-recherche', 'Algorithmes de tri et de recherche', 'Tri par comparaison, dichotomie, complexité', 'La dichotomie exige un tableau trié', 'Appliquer la dichotomie sur un tableau non trié', 'Recherche dans un annuaire'],
  ],
  comptabilite: [
    ['operations-courantes', 'Opérations courantes et journaux', 'Achats, ventes, TVA, règlements', 'Toute écriture respecte le principe de la partie double', 'Oublier la TVA collectée', 'Facture fournisseur'],
    ['etats-financiers', 'États financiers SYSCOHADA', 'Bilan, compte de résultat, notes annexes', 'Le résultat relie le compte de résultat et le bilan', 'Confondre charge et immobilisation', 'Clôture annuelle'],
  ],
  chimie_bio: [
    ['fonctions-organiques', 'Fonctions organiques et réactivité', 'Alcools, aldéhydes, acides, esters', 'Le groupe fonctionnel commande la réactivité', 'Confondre aldéhyde et cétone', 'Synthèse d’un ester'],
    ['metabolisme-energetique', 'Métabolisme énergétique', 'Glycolyse, cycle de Krebs, ATP', 'L’ATP est la monnaie énergétique de la cellule', 'Confondre respiration et fermentation', 'Effort musculaire'],
  ],
  psychotechnique: [
    ['series-logiques', 'Séries logiques et analogies', 'Raisonnement inductif, régularités', 'Chercher d’abord la différence ou le rapport constant', 'Sauter l’étape de vérification', 'Test de recrutement'],
    ['problemes-debit', 'Problèmes de débit et de partage', 'Proportionnalité, débits, mélanges', 'Un débit s’exprime en volume par unité de temps', 'Additionner des débits sans convertir', 'Remplissage de cuve'],
  ],
  statistiques: [
    ['echantillonnage-estimation', 'Échantillonnage et estimation', 'Population, échantillon, intervalle de confiance', 'Un intervalle de confiance dépend de la taille de l’échantillon', 'Confondre intervalle de confiance et de fluctuation', 'Sondage électoral'],
    ['tests-hypotheses', 'Tests d’hypothèses', 'Hypothèses nulle et alternative, risque α', 'On ne prouve jamais H0, on la rejette ou non', 'Conclure que H0 est vraie après un test', 'Contrôle qualité'],
  ],
  pedagogie: [
    ['evaluation-competences', 'Évaluation par compétences', 'Critères, indicateurs, niveaux de maîtrise', 'Un critère s’évalue par un indicateur observable', 'Noter sans grille explicite', 'Grille d’évaluation'],
    ['differentiation-classe', 'Différenciation en classe', 'Besoins, groupes, remédiation', 'Différencier les chemins, pas l’objectif', 'Baisser l’exigence au lieu d’adapter', 'Classe à niveaux'],
  ],
  marketing_entrep: [
    ['etude-marche', 'Étude de marché', 'Segmentation, cible, positionnement', 'Le positionnement se construit face aux concurrents', 'Confondre cible et clientèle totale', 'Lancement d’un produit'],
    ['tunnel-conversion', 'Tunnel de conversion', 'Acquisition, activation, fidélisation', 'Chaque étape du tunnel a son propre indicateur', 'Optimiser le trafic sans mesurer la conversion', 'Boutique en ligne'],
  ],
  educ_civique: [
    ['droits-devoirs', 'Droits et devoirs du citoyen', 'Constitution, libertés, obligations', 'Un droit s’exerce dans la limite du droit d’autrui', 'Confondre liberté et absence de règle', 'Liberté d’expression'],
    ['institutions-locales', 'Institutions et vie locale', 'Commune, région, participation', 'La commune est la collectivité de proximité', 'Ignorer les compétences transférées', 'Conseil municipal'],
  ],
  espagnol: [
    ['subjonctif-usage', 'Subjonctif et modalisation', 'Subjonctif, indicatif, volonté, doute', 'Le subjonctif exprime le subjectif, pas le constat', 'Employer l’indicatif après quiero que', 'Expression du souhait'],
    ['texte-argumentatif-espagnol', 'Texte argumentatif', 'Thèse, connecteurs, exemples', 'Les connecteurs signalent la structure logique', 'Traduire mot à mot depuis le français', 'Débat sur le tourisme'],
  ],
  anatomie_physio: [
    ['systeme-cardiovasculaire', 'Système cardiovasculaire', 'Cœur, circulation, pression artérielle', 'Le débit cardiaque dépend de la fréquence et du volume d’éjection', 'Confondre systole et diastole', 'Mesure de tension'],
    ['systeme-respiratoire', 'Système respiratoire', 'Ventilation, échanges gazeux, volumes', 'L’échange gazeux se fait par diffusion alvéolo-capillaire', 'Confondre ventilation et respiration cellulaire', 'Spirométrie'],
  ],
  sante_publique: [
    ['surveillance-epidemiologique', 'Surveillance épidémiologique', 'Taux, incidence, prévalence, alertes', 'L’incidence compte les nouveaux cas, la prévalence les cas existants', 'Confondre incidence et prévalence', 'Alerte de rougeole'],
    ['promotion-sante', 'Promotion de la santé', 'Prévention primaire, secondaire, tertiaire', 'Prévenir avant de traiter, dépister avant de compliquer', 'Confondre prévention et dépistage', 'Campagne de vaccination'],
  ],
  finances_publiques: [
    ['budget-etat-cycle', 'Cycle budgétaire de l’État', 'Élaboration, vote, exécution, contrôle', 'Aucune dépense sans crédit autorisé', 'Engager une dépense hors crédits', 'Loi de finances'],
    ['fiscalite-assiette', 'Fiscalité et assiette', 'Impôt, assiette, taux, recouvrement', 'L’assiette détermine la base, le taux le montant', 'Confondre exonération et abattement', 'TVA et droits d’accises'],
  ],
  droit_ohada: [
    ['societes-commerciales-ohada', 'Sociétés commerciales OHADA', 'SARL, SA, SAS, gérance', 'La responsabilité des associés dépend de la forme sociale', 'Confondre capital social et compte courant d’associé', 'Constitution d’une SARL'],
    ['suretes-ohada', 'Sûretés OHADA', 'Cautionnement, hypothèque, nantissement', 'La sûreté doit être publiée pour être opposable', 'Omettre l’inscription au RCCM', 'Crédit bancaire garanti'],
  ],
  data_ia: [
    ['apprentissage-supervise', 'Apprentissage supervisé', 'Variables, cible, surapprentissage', 'Un modèle s’évalue sur des données qu’il n’a jamais vues', 'Évaluer sur les données d’entraînement', 'Prédiction de rendement'],
    ['qualite-donnees', 'Qualité et préparation des données', 'Valeurs manquantes, valeurs extrêmes, normalisation', 'Une donnée sale produit un modèle faux', 'Imputer sans comprendre le mécanisme du manque', 'Nettoyage d’un fichier'],
  ],
  arabe: [
    ['grammaire-arabe', 'Grammaire arabe', 'Racines, cas, déclinaisons', 'La racine trilitère structure le vocabulaire', 'Confondre les cas du nom', 'Analyse d’une phrase'],
    ['expression-ecrite-arabe', 'Expression écrite', 'Plan, connecteurs, style', 'La phrase arabe classique privilégie la coordination', 'Calquer la syntaxe française', 'Rédaction d’un exposé'],
  ],
  relations_inter: [
    ['organisations-regionales', 'Organisations régionales africaines', 'CEMAC, CEDEAO, Union africaine, intégration', 'L’intégration régionale suppose des institutions contraignantes', 'Confondre coopération et intégration', 'Zone de libre-échange'],
    ['diplomatie-negociation', 'Diplomatie et négociation', 'Intérêts, positions, compromis', 'Négocier sur les intérêts, pas sur les positions', 'Confondre position et intérêt', 'Sommet bilatéral'],
  ],
  agronomie_env: [
    ['fertilite-sols', 'Fertilité des sols', 'Humus, pH, éléments minéraux', 'La fertilité se maintient par la matière organique', 'Remplacer l’humus par des engrais seuls', 'Analyse de sol'],
    ['adaptation-climatique-agri', 'Adaptation climatique agricole', 'Variétés, calendrier, eau', 'Décaler les semis sans changer les variétés expose à la sécheresse', 'Garder le même calendrier malgré le climat', 'Semis du mil'],
  ],
  energies_renouv: [
    ['photovoltaique-dimensionnement', 'Photovoltaïque et dimensionnement', 'Irradiance, panneaux, onduleurs, batteries', 'L’énergie produite dépend de l’irradiance et de l’orientation', 'Dimensionner sans tenir compte des pertes', 'Pompage solaire'],
    ['reseaux-electriques', 'Réseaux électriques et stabilité', 'Fréquence, tension, équilibre production-consommation', 'L’équilibre production-consommation maintient la fréquence', 'Injecter sans régulation', 'Micro-réseau rural'],
  ],
  pharmacologie: [
    ['pharmacocinetique', 'Pharmacocinétique', 'Absorption, distribution, métabolisme, élimination', 'La demi-vie fixe le rythme des prises', 'Confondre dose administrée et concentration plasmatique', 'Antibiotique en pédiatrie'],
    ['effets-indesirables', 'Effets indésirables et interactions', 'Mécanismes, gravité, interactions', 'Toute association médicamenteuse doit être vérifiée', 'Additionner deux molécules sans contrôle', 'Prescription chez la personne âgée'],
  ],
  logistique_ci: [
    ['incoterms-douane', 'Incoterms et dédouanement', 'Incoterms 2020, transfert de risque, documents', 'L’Incoterm fixe le transfert de risque et de coût', 'Confondre transfert de risque et de propriété', 'Fret maritime CIF'],
    ['entrepot-flux', 'Entrepôt et gestion des flux', 'Réception, stockage, prélèvement, expédition', 'Un entrepôt se conçoit par la fréquence de prélèvement', 'Stocker sans référence de rotation', 'Implantation d’un magasin'],
  ],
  grh_travail: [
    ['contrats-travail', 'Contrats de travail', 'CDD, CDI, période d’essai, rupture', 'Le CDD exige un motif légal écrit', 'Recourir au CDD pour un besoin permanent', 'Embauche saisonnière'],
    ['paie-charges', 'Paie et charges sociales', 'Brut, net, cotisations, retenues', 'Le net dépend des cotisations et de l’impôt', 'Confondre salaire brut et coût employeur', 'Bulletin de paie'],
  ],
  reseaux_telecoms: [
    ['adressage-routage', 'Adressage et routage IP', 'Sous-réseaux, masque, passerelle, routage', 'Deux hôtes communiquent directement s’ils partagent le même sous-réseau', 'Confondre adresse réseau et adresse hôte', 'Découpage d’un /24'],
    ['fibre-transmission', 'Fibre et transmission', 'Atténuation, épissure, réflectométrie', 'Chaque épissure ajoute une perte à budgéter', 'Négliger le budget optique', 'Liaison FTTH'],
  ],
  genie_civil_btp: [
    ['beton-arme-calcul', 'Béton armé et calcul', 'Section, acier, enrobage, fissuration', 'Le béton résiste à la compression, l’acier à la traction', 'Ferruiller sans respecter l’enrobage', 'Poutre de bâtiment'],
    ['geotechnique-fondations', 'Géotechnique et fondations', 'Portance, tassement, essais de sol', 'La fondation dépend de la portance réelle du sol', 'Dimensionner sans essai de sol', 'Fondation d’un pont'],
  ],
  journalisme_comm: [
    ['enquete-journalistique', 'Enquête journalistique', 'Sources, recoupement, droit de réponse', 'Deux sources indépendantes valent mieux qu’une', 'Publier sur une source unique', 'Affaire locale'],
    ['communication-institutionnelle', 'Communication institutionnelle', 'Message, cible, canal, crise', 'En crise, la transparence précède la communication', 'Communiquer avant d’avoir établi les faits', 'Conférence de presse'],
  ],
  nutrition_sante: [
    ['besoins-nutritionnels', 'Besoins nutritionnels', 'Macronutriments, micronutriments, apports conseillés', 'Les besoins varient avec l’âge, le sexe et l’activité', 'Appliquer un besoin unique à tous', 'Ration scolaire'],
    ['hygiene-alimentaire', 'Hygiène et sécurité alimentaire', 'Chaîne du froid, HACCP, contamination', 'Une rupture de la chaîne du froid ouvre la porte aux germes', 'Se fier à l’odeur pour juger un aliment', 'Cantine municipale'],
  ],
  tourisme_hotel: [
    ['patrimoine-valorisation', 'Valorisation du patrimoine', 'Médiation, itinéraires, publics', 'Un site se valorise par un récit accessible', 'Muséifier sans raconter', 'Circuit historique'],
    ['hotellerie-exploitation', 'Exploitation hôtelière', 'Taux d’occupation, prix moyen, rendement', 'Le rendement par chambre combine prix moyen et occupation', 'Confondre recette et rentabilité', 'Tarification saisonnière'],
  ],
  methodo_redaction: [
    ['note-synthese', 'Note de synthèse', 'Sélection, reformulation, plan', 'La synthèse reformule, elle ne cite pas', 'Recopier des extraits du dossier', 'Dossier de cinq pièces'],
    ['redaction-administrative', 'Rédaction administrative', 'Circulaire, note, compte rendu', 'Une note administrative conclut par une proposition', 'Décrire sans proposer', 'Compte rendu de réunion'],
  ],
  aeronautique_meteo: [
    ['navigation-aerienne', 'Navigation aérienne', 'Caps, dérive, instruments', 'La route vraie tient compte du vent', 'Confondre cap et route', 'Plan de vol'],
    ['meteo-aeronautique', 'Météorologie aéronautique', 'METAR, TAF, orages, cisaillement', 'Un TAF se lit par évolution horaire', 'Ignorer un TEMPO dans le TAF', 'Décollage orageux'],
  ],
  geologie_mines: [
    ['prospection-miniere', 'Prospection minière', 'Indices, géochimie, géophysique', 'Un indice doit être confirmé par plusieurs méthodes', 'Forer sur un seul indice', 'Permis d’exploration'],
    ['hydrogeologie-nappes', 'Hydrogéologie et nappes', 'Aquifère, piézométrie, pompage', 'Le niveau piézométrique fixe la profondeur de pompage', 'Pomper au-delà de la recharge', 'Forage villageois'],
  ],
  veterinaire_elevage: [
    ['pathologies-animales', 'Pathologies animales', 'Étiologie, symptômes, prophylaxie', 'Le diagnostic suppose un examen et un contexte', 'Traiter sans diagnostic', 'Troupeau bovin'],
    ['alimentation-ration', 'Alimentation et ration', 'Besoins, rationnement, conversion', 'La ration s’équilibre en énergie et en protéines', 'Augmenter la quantité sans équilibrer', 'Ration laitière'],
  ],
  fintech_microfinance: [
    ['mobile-money', 'Mobile money et inclusion', 'Portefeuille, agent, vérification d’identité', 'La vérification d’identité protège l’institution et le client', 'Ouvrir un compte sans vérification', 'Ouverture de portefeuille'],
    ['scoring-credit', 'Scoring de crédit', 'Historique, garanties, défaut', 'Le score estime un risque, il ne garantit pas le remboursement', 'Prêter sans évaluer la capacité de remboursement', 'Prêt à un commerçant'],
  ],
  psychologie_cog: [
    ['memoire-travail', 'Mémoire de travail', 'Charge cognitive, empan, consolidation', 'La mémoire de travail est limitée : segmenter l’information', 'Surcharger l’apprenant d’informations simultanées', 'Apprentissage d’une langue'],
    ['motivation-apprentissage', 'Motivation et apprentissage', 'Motivation intrinsèque, extrinsèque, sentiment d’efficacité', 'La motivation se nourrit de réussites progressives', 'Promettre une récompense pour tout effort', 'Classe de terminale'],
  ],
  ethique_gouvernance: [
    ['marches-publics', 'Marchés publics', 'Appel d’offres, seuils, conflits d’intérêts', 'La transparence de la procédure protège l’acheteur', 'Fractionner un marché pour éviter l’appel d’offres', 'Marché de fournitures'],
    ['integrite-publique', 'Intégrité et lutte contre la corruption', 'Conflit d’intérêts, cadeaux, déclaration', 'Tout conflit d’intérêts se déclare, même potentiel', 'Accepter un cadeau dit symbolique', 'Déclaration de patrimoine'],
  ],
  urbanisme_sig: [
    ['planification-urbaine', 'Planification urbaine', 'Plan directeur, zonage, permis', 'Le zonage organise les usages avant de construire', 'Construire sans conformité au plan', 'Lotissement'],
    ['sig-cartographie', 'SIG et cartographie', 'Couches, projections, géoréférencement', 'Une carte n’est valide que si sa projection est connue', 'Superposer des couches en projections différentes', 'Carte de risques'],
  ],
  obstetrique_pediatrie: [
    ['suivi-grossesse', 'Suivi de grossesse', 'Consultations, dépistage, signes d’alerte', 'Une grossesse se surveille par consultations régulières', 'Négliger un signe d’alerte', 'Consultation prénatale'],
    ['sante-nouveau-ne', 'Santé du nouveau-né', 'Score d’Apgar, allaitement, dépistages', 'Le score d’Apgar s’évalue à une et cinq minutes', 'Confondre détresse et prématurité', 'Accouchement à domicile'],
  ],
  commerce_maritime: [
    ['connaissement-documents', 'Connaissement et documents', 'Connaissement, manifeste, certificat d’origine', 'Le connaissement est un titre de transport et de propriété', 'Confondre connaissement et lettre de voiture', 'Import de conteneurs'],
    ['transit-portuaire', 'Transit portuaire', 'Escales, surestaries, magasinage', 'Les surestaries coûtent dès le dépassement du délai', 'Laisser un conteneur en souffrance', 'Dédouanement au port'],
  ],
  droit_numerique: [
    ['donnees-personnelles', 'Données personnelles', 'Consentement, finalité, minimisation', 'Toute collecte exige une finalité déterminée', 'Collecter des données au cas où', 'Application mobile'],
    ['preuve-numerique', 'Contrats et preuve numérique', 'Signature électronique, archivage, valeur probante', 'La preuve numérique doit garantir intégrité et attribution', 'Conserver une capture d’écran sans métadonnées', 'Contrat en ligne'],
  ],
  chimie_organique: [
    ['stereochimie', 'Stéréochimie', 'Chiralité, énantiomères, configuration', 'Un carbone asymétrique engendre deux énantiomères', 'Confondre conformation et configuration', 'Médicament chiral'],
    ['spectroscopie-ir-rmn', 'Spectroscopie IR et RMN', 'Bandes d’absorption, déplacements chimiques', 'L’IR identifie les fonctions, la RMN la connectivité', 'Interpréter un spectre sans le corréler à la structure', 'Identification d’une molécule'],
  ],
};
