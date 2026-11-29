import { ExtensionSubjectModules } from '../extensionV23/types';

/** v37.0 — deux modules de consolidation pour les matières 51 à 100. */
export const MODULES_V37_2: ExtensionSubjectModules = {
  gestion_crises: [
    ['cellule-crise', 'Cellule de crise', 'Commandement, information, coordination', 'Une cellule de crise se réunit autour d’un objectif unique', 'Multiplier les porte-parole', 'Inondation'],
    ['evaluation-besoins-urgence', 'Évaluation des besoins d’urgence', 'Analyse rapide, secteurs, priorisation', 'Évaluer avant de distribuer', 'Distribuer sans évaluation', 'Camp de déplacés'],
  ],
  technologie_robotique: [
    ['capteurs-actionneurs', 'Capteurs et actionneurs', 'Mesure, commande, boucle fermée', 'Un asservissement compare consigne et mesure', 'Commander sans retour capteur', 'Bras articulé'],
    ['conception-mecanique-3d', 'Conception mécanique et impression 3D', 'CAO, tolérances, matériaux', 'Une pièce imprimée se conçoit selon l’orientation de dépôt', 'Ignorer le retrait du matériau', 'Prototype imprimé'],
  ],
  allemand: [
    ['declinaisons-cas', 'Déclinaisons et cas', 'Nominatif, accusatif, datif, génitif', 'Le cas dépend de la fonction grammaticale', 'Confondre accusatif et datif après préposition', 'Description d’un lieu'],
    ['civilisation-allemande', 'Civilisation allemande', 'Histoire, institutions, société', 'Le fédéralisme structure les institutions allemandes', 'Réduire l’Allemagne à un seul Land', 'Présentation des Länder'],
  ],
  astronomie_spatial: [
    ['systeme-solaire', 'Système solaire', 'Orbites, lois de Kepler, planètes', 'La troisième loi de Kepler relie période et demi-grand axe', 'Confondre masse et poids sur une planète', 'Observation des planètes'],
    ['astrophysique-etoiles', 'Astrophysique stellaire', 'Spectre, magnitude, évolution', 'Le spectre révèle température et composition', 'Déduire une distance de la seule magnitude apparente', 'Diagramme de Hertzsprung-Russell'],
  ],
  sociologie_anthropo: [
    ['methodes-enquete', 'Méthodes d’enquête', 'Qualitatif, quantitatif, échantillon', 'La méthode se choisit selon la question posée', 'Généraliser depuis un petit échantillon', 'Enquête de quartier'],
    ['dynamiques-sociales', 'Dynamiques sociales', 'Groupes, normes, mobilité', 'Les normes se transmettent par socialisation', 'Confondre changement individuel et changement social', 'Mariage et urbanisation'],
  ],
  arts_musique_patrimoine: [
    ['lecture-image', 'Lecture de l’image', 'Composition, cadre, lumière', 'Une image s’analyse par son cadrage et ses choix plastiques', 'Décrire sans interpréter', 'Affiche de film'],
    ['patrimoine-conservation', 'Patrimoine et conservation', 'Inventaire, restauration, médiation', 'Conserver, c’est documenter avant d’intervenir', 'Restaurer sans documentation préalable', 'Masque ancien'],
  ],
  eps_sciences_sport: [
    ['physiologie-effort', 'Physiologie de l’effort', 'Consommation maximale d’oxygène, filières énergétiques, récupération', 'Chaque filière domine selon l’intensité et la durée', 'Échauffer sans progressivité', 'Course de 1 500 m'],
    ['planification-entrainement', 'Planification de l’entraînement', 'Charge, périodisation, récupération', 'La progression vient de l’alternance charge-récupération', 'Augmenter la charge sans récupération', 'Préparation d’un championnat'],
  ],
  genetique_biotech: [
    ['transmission-genetique', 'Transmission génétique', 'Lois de Mendel, dominance, enjambement', 'Les proportions observées suivent les lois de Mendel', 'Confondre génotype et phénotype', 'Échiquier de croisement'],
    ['biotechnologies-appliquees', 'Biotechnologies appliquées', 'ADN recombinant, amplification en chaîne, OGM', 'L’amplification en chaîne cible une séquence par amorces', 'Oublier le témoin négatif', 'Détection d’un gène'],
  ],
  droit_penal_proc: [
    ['elements-infraction', 'Éléments de l’infraction', 'Élément légal, matériel, moral', 'Sans intention ou faute, pas d’infraction en principe', 'Confondre tentative et infraction consommée', 'Vol à l’étalage'],
    ['procedure-penale-garanties', 'Procédure pénale et garanties', 'Garde à vue, présomption d’innocence', 'La procédure protège les droits de la défense', 'Confondre suspicion et culpabilité', 'Audition d’un suspect'],
  ],
  linguistique_oralite: [
    ['phonetique-articulatoire', 'Phonétique articulatoire', 'Phonèmes, voyelles, consonnes', 'Un phonème se définit par ses traits distinctifs', 'Confondre son et lettre', 'Transcription phonétique'],
    ['oralite-tradition', 'Oralité et tradition', 'Conte, épopée, proverbe, performance', 'L’oralité vit par la performance et la variation', 'Figer une version orale en texte unique', 'Conte du soir'],
  ],
  electronique_electrotech: [
    ['amplificateurs-filtres', 'Amplificateurs et filtres', 'Gain, bande passante, contre-réaction', 'La contre-réaction stabilise le gain', 'Négliger la saturation de l’amplificateur', 'Amplificateur audio'],
    ['machines-electriques', 'Machines électriques', 'Moteur asynchrone, couple, rendement', 'Le glissement caractérise le moteur asynchrone', 'Confondre puissance absorbée et puissance utile', 'Moteur de pompe'],
  ],
  architecture_design: [
    ['composition-espace', 'Composition de l’espace', 'Circulation, orientation, lumière', 'Un espace se lit par ses circulations', 'Dessiner sans étudier l’ensoleillement', 'Maison bioclimatique'],
    ['materiaux-construction', 'Matériaux et construction', 'Blocs de terre, béton, bois, isolation', 'Chaque matériau impose son mode de mise en œuvre', 'Mélanger des matériaux incompatibles', 'Chantier en zone sahélienne'],
  ],
  medecine_clinique: [
    ['interrogatoire-examen', 'Interrogatoire et examen clinique', 'Anamnèse, inspection, palpation, auscultation', 'L’examen se compare toujours au côté sain', 'Conclure avant d’examiner', 'Douleur abdominale'],
    ['urgence-vitale', 'Urgences vitales', 'Voies aériennes, ventilation, circulation, triage', 'Traiter d’abord ce qui tue en premier', 'Perdre du temps sur le diagnostic', 'Arrêt cardiaque'],
  ],
  sciences_politiques: [
    ['regimes-politiques', 'Régimes politiques', 'Démocratie, autoritarisme, séparation des pouvoirs', 'Un régime se caractérise par la distribution du pouvoir', 'Confondre régime et gouvernement', 'Alternance politique'],
    ['politiques-publiques', 'Politiques publiques', 'Problème, instrument, évaluation', 'Une politique publique se juge à ses effets', 'Annoncer sans évaluer', 'Politique de l’eau'],
  ],
  hydrologie_eau_climat: [
    ['cycle-eau-bassin', 'Cycle de l’eau et bassin versant', 'Précipitations, ruissellement, infiltration', 'Le bilan hydrologique équilibre entrées et sorties', 'Ignorer l’évapotranspiration', 'Barrage de retenue'],
    ['assainissement-eaux', 'Assainissement et traitement des eaux', 'Réseaux, décantation, lagunage', 'Un réseau se dimensionne sur les débits de pointe', 'Négliger les eaux pluviales', 'Station de lagunage'],
  ],
  finance_marches_banque: [
    ['evaluation-entreprise', 'Évaluation d’entreprise', 'Flux actualisés, multiples, actif net', 'La valeur dépend des flux futurs actualisés', 'Confondre valeur et prix de marché', 'Cession d’une PME'],
    ['gestion-risque-financier', 'Gestion du risque financier', 'Duration, sensibilité, couverture', 'La duration mesure la sensibilité au taux', 'Couvrir sans mesurer l’exposition', 'Portefeuille obligataire'],
  ],
  genie_mecanique: [
    ['usinage-tolerances', 'Usinage et tolérances', 'Cotation, ajustements, rugosité', 'Un ajustement se définit par le jeu ou le serrage', 'Confondre tolérance dimensionnelle et géométrique', 'Arbre dans un palier'],
    ['maintenance-industrielle', 'Maintenance industrielle', 'Préventive, corrective, prédictive', 'La maintenance prédictive s’appuie sur la mesure', 'Attendre la panne pour intervenir', 'Ligne de production'],
  ],
  thermodynamique_froid: [
    ['cycles-frigorifiques', 'Cycles frigorifiques', 'Compression, détente, coefficient de performance', 'Le coefficient de performance mesure l’efficacité du cycle', 'Confondre chaleur et température', 'Climatiseur'],
    ['transferts-thermiques', 'Transferts thermiques', 'Conduction, convection, rayonnement', 'L’isolant réduit le flux sans l’annuler', 'Négliger les ponts thermiques', 'Isolation d’un local'],
  ],
  genie_chimique_procedes: [
    ['bilans-matiere-energie', 'Bilans matière et énergie', 'Réacteur, rendement, pertes', 'Le bilan matière conserve la masse, pas la composition', 'Oublier les pertes de procédé', 'Distillation'],
    ['securite-procedes', 'Sécurité des procédés', 'Analyse de risques, atmosphères explosives, pression', 'Tout procédé sous pression exige des soupapes', 'Contourner les sécurités', 'Cuve sous pression'],
  ],
  science_materiaux: [
    ['structures-cristallines', 'Structures cristallines', 'Réseau, défauts, phases', 'Les défauts expliquent la déformation plastique', 'Confondre structure cristalline et microstructure', 'Acier trempé'],
    ['traitements-thermiques', 'Traitements thermiques', 'Trempe, recuit, revenu', 'La vitesse de refroidissement change la dureté', 'Tremper sans revenu', 'Pièce mécanique'],
  ],
  automatique_controle: [
    ['asservissements-pid', 'Asservissements et correcteurs', 'Consigne, erreur, correction', 'Le correcteur agit sur l’erreur mesurée', 'Augmenter le gain jusqu’à l’instabilité', 'Régulation de niveau'],
    ['automates-programmation', 'Automates et programmation', 'Automate, grafcet, sécurité', 'Un automatisme se conçoit par états et transitions', 'Programmer sans arrêt d’urgence', 'Ligne d’embouteillage'],
  ],
  genie_logiciel_devops: [
    ['tests-qualite-logiciel', 'Tests et qualité logicielle', 'Tests unitaires, intégration, non-régression', 'Un test décrit un comportement attendu', 'Tester seulement le cas nominal', 'Mise en production'],
    ['integration-deploiement', 'Intégration et déploiement continus', 'Pipeline, environnements, retour arrière', 'Tout déploiement doit être réversible', 'Déployer sans sauvegarde', 'Release hebdomadaire'],
  ],
  bases_donnees_bigdata: [
    ['modelisation-relationnelle', 'Modélisation relationnelle', 'Entités, relations, normalisation', 'La troisième forme normale évite la redondance', 'Stocker la même donnée à deux endroits', 'Base de scolarité'],
    ['requetes-optimisation', 'Requêtes et optimisation', 'Index, plans d’exécution, jointures', 'Un index accélère la lecture mais ralentit l’écriture', 'Indexer toutes les colonnes', 'Requête lente'],
  ],
  developpement_mobile_web: [
    ['hors-ligne-pwa', 'Applications hors ligne', 'Service worker, cache, synchronisation', 'Le service worker sert d’abord le cache', 'Mettre en cache des réponses personnalisées', 'Application terrain'],
    ['accessibilite-web', 'Accessibilité web', 'Contrastes, navigation clavier, attributs ARIA', 'Une interface accessible se navigue au clavier', 'Utiliser la couleur seule comme information', 'Formulaire public'],
  ],
  design_ux_infographie: [
    ['recherche-utilisateur', 'Recherche utilisateur', 'Personas, parcours, tests d’usage', 'On observe les usages, on ne les suppose pas', 'Concevoir pour soi-même', 'Test de maquette'],
    ['charte-graphique', 'Charte graphique', 'Typographie, couleurs, grille', 'Une charte garantit la cohérence entre supports', 'Multiplier les polices décoratives', 'Identité visuelle'],
  ],
  iot_systemes_embarques: [
    ['capteurs-iot', 'Capteurs et acquisition', 'Mesure, échantillonnage, bruit', 'La fréquence d’échantillonnage doit respecter Shannon', 'Échantillonner trop lentement', 'Station météo connectée'],
    ['energie-embarquee', 'Énergie des objets embarqués', 'Consommation, veille, batterie', 'Le mode veille prolonge l’autonomie', 'Négliger la consommation de veille', 'Capteur solaire'],
  ],
  soins_infirmiers: [
    ['demarche-soins', 'Démarche de soins', 'Recueil, diagnostic infirmier, planification', 'Le plan de soins découle des besoins identifiés', 'Appliquer un protocole sans évaluation', 'Patient diabétique'],
    ['prevention-infections', 'Prévention des infections', 'Hygiène des mains, asepsie, isolement', 'L’hygiène des mains reste le geste premier', 'Porter des gants à la place du lavage', 'Chambre d’isolement'],
  ],
  microbiologie_biomed: [
    ['bacteriologie-diagnostic', 'Bactériologie diagnostique', 'Prélèvement, culture, antibiogramme', 'Un prélèvement mal fait fausse tout le diagnostic', 'Interpréter une culture contaminée', 'Prélèvement urinaire'],
    ['parasitologie', 'Parasitologie', 'Cycle, vecteur, diagnostic', 'Connaître le cycle oriente le diagnostic', 'Chercher le parasite au mauvais moment', 'Paludisme'],
  ],
  chirurgie_traumatologie: [
    ['asepsie-bloc', 'Asepsie au bloc opératoire', 'Stérilisation, champ opératoire, gestes', 'La chaîne d’asepsie ne tolère aucune rupture', 'Rompre la stérilité sans signaler', 'Changement de pansement'],
    ['traumatismes-immobilisation', 'Traumatismes et immobilisation', 'Fractures, luxations, attelles', 'Immobiliser avant de déplacer', 'Mobiliser une fracture non immobilisée', 'Chute d’un motard'],
  ],
  odontologie_stomato: [
    ['caries-prevention', 'Carie et prévention', 'Émail, plaque, fluor', 'La prévention repose sur l’hygiène et le fluor', 'Traiter sans hygiène préalable', 'Enfant de six ans'],
    ['soins-conservateurs', 'Soins conservateurs', 'Cavité, amalgame, composite', 'L’étanchéité de l’obturation conditionne la réussite', 'Obturer sur un tissu infecté', 'Restauration coronaire'],
  ],
  sante_mentale_psychiatrie: [
    ['semio-psychiatrique', 'Sémiologie psychiatrique', 'Humeur, délire, anxiété, conscience', 'Le symptôme se situe dans un contexte et une durée', 'Étiqueter un comportement isolé', 'Consultation de crise'],
    ['accompagnement-psychosocial', 'Accompagnement psychosocial', 'Écoute, alliance, orientation', 'L’alliance thérapeutique précède la technique', 'Donner des conseils avant d’écouter', 'Suivi communautaire'],
  ],
  droit_fiscal_douanes: [
    ['impots-indirects', 'Impôts indirects', 'TVA, accises, fait générateur', 'Le fait générateur fixe l’exigibilité de l’impôt', 'Confondre exigibilité et paiement', 'Facture de prestation'],
    ['regimes-douaniers', 'Régimes douaniers', 'Importation, transit, entrepôt', 'Le régime douanier fixe les droits applicables', 'Choisir un régime sans vérifier les conditions', 'Importation de véhicules'],
  ],
  droit_foncier_environnement: [
    ['titre-foncier', 'Titre foncier et propriété', 'Immatriculation, cadastre, opposabilité', 'Le titre foncier est opposable à tous après immatriculation', 'Acheter sur simple acte sous seing privé', 'Vente de terrain'],
    ['droit-environnement', 'Droit de l’environnement', 'Étude d’impact, pollueur-payeur', 'Un projet soumis à étude d’impact ne démarre qu’après autorisation', 'Démarrer avant l’autorisation', 'Carrière de sable'],
  ],
  droit_international_public: [
    ['traites-ratification', 'Traités et ratification', 'Signature, ratification, entrée en vigueur', 'La signature n’oblige pas avant ratification', 'Confondre signature et engagement définitif', 'Accord frontalier'],
    ['droits-humains-internationaux', 'Droits humains internationaux', 'Instruments, juridictions, recours', 'Un recours suppose l’épuisement des voies internes', 'Saisir une juridiction sans épuiser les recours', 'Requête individuelle'],
  ],
  criminologie_securite: [
    ['police-scientifique', 'Police scientifique', 'Scène, prélèvements, chaîne de conservation', 'Toute preuve doit être traçable de la scène au tribunal', 'Manipuler un scellé sans gants', 'Cambriolage'],
    ['prevention-situations', 'Prévention situationnelle', 'Risque, cible, aménagement', 'Réduire l’opportunité réduit le passage à l’acte', 'Renforcer sans analyser le risque', 'Sécurisation d’un marché'],
  ],
  droit_assurances_cima: [
    ['contrat-assurance', 'Contrat d’assurance CIMA', 'Risque, prime, garantie, exclusion', 'La déclaration du risque engage l’assuré', 'Omettre un risque aggravant', 'Assurance automobile'],
    ['sinistres-indemnisation', 'Sinistres et indemnisation', 'Déclaration, expertise, indemnité', 'Le délai de déclaration conditionne la garantie', 'Attendre pour déclarer un sinistre', 'Dégât d’eau'],
  ],
  audit_controle_interne: [
    ['demarche-audit', 'Démarche d’audit', 'Risques, tests, échantillonnage', 'L’audit s’appuie sur une évaluation des risques', 'Tester au hasard sans cartographie', 'Audit des achats'],
    ['controle-interne', 'Contrôle interne', 'Séparation des tâches, piste d’audit', 'Une même personne ne doit pas ordonner et payer', 'Concentrer les pouvoirs financiers', 'Cycle trésorerie'],
  ],
  econometrie_prevision: [
    ['regression-lineaire', 'Régression linéaire', 'Variables, résidus, coefficient', 'Un coefficient s’interprète toutes choses égales', 'Confondre corrélation et causalité', 'Prévision des ventes'],
    ['series-temporelles', 'Séries temporelles', 'Tendance, saisonnalité, stationnarité', 'Décomposer avant de modéliser', 'Modéliser une série non stationnaire sans précaution', 'Prévision du trafic'],
  ],
  economie_developpement: [
    ['pauvrete-mesures', 'Pauvreté et mesures', 'Seuil, indice, inégalités', 'Un seuil de pauvreté dépend du panier de référence', 'Comparer des seuils non harmonisés', 'Enquête ménages'],
    ['politiques-sociales', 'Politiques sociales', 'Transferts, ciblage, efficacité', 'Le ciblage réduit les fuites mais crée des exclusions', 'Cibler sans registre fiable', 'Transfert monétaire'],
  ],
  negociation_commerce_b2b: [
    ['prospection-commerciale', 'Prospection commerciale', 'Segmentation, qualification, pipeline', 'La qualification évite de prospecter à vide', 'Confondre contact et opportunité', 'Vente de logiciel'],
    ['negociation-technique', 'Négociation commerciale', 'Meilleure solution de repli, concession, conclusion', 'La solution de repli donne le pouvoir de négocier', 'Céder sans contrepartie', 'Marché public'],
  ],
  qualite_hse_iso: [
    ['demarche-iso-9001', 'Démarche qualité ISO 9001', 'Processus, indicateurs, amélioration continue', 'Un processus non mesuré ne s’améliore pas', 'Rédiger des procédures sans les appliquer', 'Audit de certification'],
    ['securite-travail-risques', 'Sécurité au travail', 'Document unique, équipements, plan de prévention', 'Le risque s’évalue avant de choisir les protections', 'Distribuer des protections sans formation', 'Chantier'],
  ],
  portugais_lusophone: [
    ['grammaire-portugaise', 'Grammaire portugaise', 'Conjugaison, pronoms, accords', 'Le portugais du Brésil diffère du portugais européen', 'Appliquer une variante à l’autre', 'Correspondance commerciale'],
    ['civilisations-lusophones', 'Civilisations lusophones', 'Colonisation, identités, PALOP', 'La lusophonie est diverse et non uniforme', 'Réduire la lusophonie au Brésil', 'Sommet de la CPLP'],
  ],
  chinois_mandarin: [
    ['tons-ecriture', 'Tons et écriture', 'Pinyin, tons, sinogrammes', 'Le ton change le sens du mot', 'Ignorer le ton à l’oral', 'Présentation personnelle'],
    ['negociation-chinoise', 'Négociation et affaires', 'Réseau de relations, contrats, étapes', 'La relation précède le contrat', 'Vouloir signer sans construire la relation', 'Joint-venture'],
  ],
  litterature_africaine: [
    ['roman-africain', 'Le roman africain', 'Réalisme, oralité, engagement', 'Le roman africain articule récit et mémoire collective', 'Réduire l’œuvre à son contexte', 'Lecture de Mongo Beti'],
    ['poesie-negritude', 'Poésie et négritude', 'Rythme, images, engagement', 'La négritude se lit dans la langue autant que dans le message', 'Confondre militantisme et qualité poétique', 'Analyse d’un poème'],
  ],
  archeologie_histoire_afrique: [
    ['royaumes-saheliens', 'Royaumes sahéliens', 'Ghana, Mali, Songhaï, commerce transsaharien', 'Le commerce transsaharien a financé les empires', 'Confondre les périodes des empires', 'Cité de Tombouctou'],
    ['archeologie-methodes', 'Méthodes archéologiques', 'Fouille, stratigraphie, datation', 'La stratigraphie donne l’ordre des dépôts', 'Dater à partir d’un seul échantillon', 'Site de fouille'],
  ],
  geographie_amenagement: [
    ['cartographie-thematique', 'Cartographie thématique', 'Échelle, légende, discrétisation', 'La discrétisation choisie change la lecture', 'Changer d’échelle sans précaution', 'Carte de la pauvreté'],
    ['amenagement-territoire', 'Aménagement et développement', 'Pôles, corridors, équilibre', 'L’aménagement corrige les déséquilibres spatiaux', 'Créer un équipement sans étude de flux', 'Corridor routier'],
  ],
  foresterie_biodiversite: [
    ['inventaire-forestier', 'Inventaire forestier', 'Placettes, échantillonnage, biomasse', 'L’inventaire estime, il ne recense pas', 'Extrapoler depuis une seule placette', 'Inventaire de la forêt'],
    ['conservation-aires', 'Conservation et aires protégées', 'Zonage, pression, gestion participative', 'Le zonage concilie protection et usages', 'Interdire sans alternative aux communautés', 'Réserve de faune'],
  ],
  agroalimentaire_transformation: [
    ['conservation-aliments', 'Conservation des aliments', 'Pasteurisation, séchage, fermentation', 'Chaque technique cible un mécanisme de dégradation', 'Stériliser sans respecter le couple temps-température', 'Jus de mangue'],
    ['emballage-qualite', 'Emballage et qualité', 'Barrière, étiquetage, date limite', 'L’emballage protège et informe', 'Étiqueter sans respecter les règles', 'Confiture artisanale'],
  ],
  peche_aquaculture: [
    ['pisciculture-elevage', 'Pisciculture et élevage', 'Bassins, densité, alimentation', 'La densité trop élevée dégrade l’eau', 'Peupler sans gérer l’oxygène', 'Tilapia en étang'],
    ['peche-durable', 'Pêche durable', 'Stocks, engins, quotas', 'Un stock se reconstruit si la capture reste sous le renouvellement', 'Pêcher en période de reproduction', 'Pêche piroguière'],
  ],
  audiovisuel_cinema_podcast: [
    ['langage-cinematographique', 'Langage cinématographique', 'Plan, montage, son', 'Le montage crée le sens entre les plans', 'Empiler des plans sans intention', 'Court-métrage'],
    ['production-podcast', 'Production de podcast', 'Scénario, prise, montage', 'Un podcast se construit sur un fil narratif', 'Enregistrer sans script', 'Podcast éducatif'],
  ],
  trading_marches: [
    ['analyse-technique', 'Analyse technique', 'Tendances, supports, indicateurs', 'Un support n’existe que s’il est confirmé par le prix', 'Prendre un signal isolé', 'Graphique journalier'],
    ['gestion-risque-trading', 'Gestion du risque', 'Taille de position, stop, ratio', 'La taille de position se calcule depuis le risque acceptable', 'Trader sans stop', 'Compte de démonstration'],
  ],
  latin_grec: [
    ['morphologie-latine', 'Morphologie latine', 'Déclinaisons, conjugaisons, cas', 'La terminaison indique la fonction', 'Traduire mot à mot', 'Version latine'],
    ['heritage-antique', 'Héritage antique', 'Mythes, droit, rhétorique', 'L’Antiquité fonde des notions juridiques actuelles', 'Réduire l’héritage au mythe', 'Discours cicéronien'],
  ],
  technologie_college: [
    ['objets-techniques', 'Objets techniques', 'Fonction, usage, évolution', 'Un objet répond à une fonction principale', 'Confondre fonction et solution', 'Le vélo de ville'],
    ['energie-objets', 'Énergie des objets', 'Source, conversion, rendement', 'L’énergie se convertit, elle ne se crée pas', 'Ignorer les pertes de conversion', 'Lampe de poche'],
  ],
  arts_plastiques: [
    ['couleur-matiere', 'Couleur et matière', 'Cercle chromatique, pigments, texture', 'Le mélange pigmentaire soustractif diffère du mélange de lumières', 'Mélanger sans connaître les complémentaires', 'Nature morte'],
    ['dessin-observation', 'Dessin d’observation', 'Proportions, ombre, perspective', 'Mesurer avant de dessiner', 'Dessiner de mémoire sans mesurer', 'Portrait au fusain'],
  ],
  methodes_travail: [
    ['organisation-temps', 'Organisation du temps', 'Priorités, planning, concentration', 'Une tâche se planifie avec sa durée réelle', 'Planifier sans marge', 'Semaine de révisions'],
    ['memorisation-active', 'Mémorisation active', 'Rappel, espacement, cartes', 'Le rappel actif bat la relecture', 'Relire en surlignant passivement', 'Préparation d’examen'],
  ],
  sciences_ingenieur: [
    ['chaine-energie-information', 'Chaîne d’énergie et d’information', 'Capteurs, actionneurs, traitement', 'La chaîne d’information commande la chaîne d’énergie', 'Confondre les deux chaînes', 'Portail automatique'],
    ['materiaux-structures', 'Matériaux et structures', 'Efforts, sections, déformation', 'La structure travaille selon sa géométrie', 'Diminuer une section sans vérifier', 'Passerelle piétonne'],
  ],
  preparation_bac: [
    ['gestion-epreuve', 'Gestion de l’épreuve', 'Temps, ordre, relecture', 'Le temps se répartit avant de commencer', 'Commencer par la question la plus longue', 'Épreuve de quatre heures'],
    ['revisions-efficaces', 'Révisions efficaces', 'Programme, fiches, sujets', 'Réviser, c’est se tester, pas relire', 'Réviser sans sujet d’entraînement', 'Sprint final'],
  ],
  education_financiere: [
    ['budget-familial', 'Budget familial', 'Revenus, charges, épargne', 'Un budget s’équilibre avant d’emprunter', 'Emprunter pour couvrir un déficit courant', 'Budget mensuel'],
    ['epargne-investissement', 'Épargne et investissement', 'Rendement, risque, liquidité', 'Rendement, risque et liquidité ne s’obtiennent pas ensemble', 'Confondre épargne de précaution et placement', 'Tontine familiale'],
  ],
  entrepreneuriat: [
    ['business-model', 'Business model', 'Proposition de valeur, revenus, coûts', 'Un modèle viable dégage une marge après coûts complets', 'Oublier les coûts fixes', 'Lancement d’une boutique'],
    ['financement-demarrage', 'Financement du démarrage', 'Fonds propres, prêt, subvention', 'Le financement suit le besoin, pas l’inverse', 'Financer des charges par l’emprunt', 'Dossier de prêt'],
  ],
  sciences_forensiques: [
    ['empreintes-adn', 'Empreintes et ADN', 'Prélèvement, comparaison, probabilité', 'Un résultat d’ADN s’interprète en probabilité', 'Confondre absence de trace et innocence', 'Scène de crime'],
    ['toxicologie-forensique', 'Toxicologie forensique', 'Prélèvements, seuils, délais', 'Les délais de prélèvement conditionnent les résultats', 'Interpréter sans contexte de consommation', 'Autopsie'],
  ],
  mediation_conflits: [
    ['processus-mediation', 'Processus de médiation', 'Cadre, écoute, accord', 'Le médiateur ne décide pas, il fait décider', 'Imposer une solution aux parties', 'Conflit de voisinage'],
    ['negociation-multipartite', 'Négociation multipartite', 'Coalitions, intérêts, séquençage', 'Cartographier les intérêts avant d’ouvrir la séance', 'Traiter toutes les parties en même temps', 'Conflit foncier'],
  ],
  langues_nationales: [
    ['transcription-orthographe', 'Transcription et orthographe', 'Alphabet, tons, normes', 'Une transcription sans norme divise les lecteurs', 'Transcrire les sons au hasard', 'Texte en langue nationale'],
    ['traduction-culturelle', 'Traduction et équivalence culturelle', 'Sens, proverbes, images', 'Traduire le sens, pas les mots', 'Calquer les proverbes', 'Proverbe traduit'],
  ],
  inclusion_handicap: [
    ['accessibilite-pedagogique', 'Accessibilité pédagogique', 'Adaptations, supports, rythme', 'L’adaptation modifie le support, pas l’objectif', 'Réduire les exigences par principe', 'Élève malvoyant'],
    ['langue-des-signes', 'Langue des signes', 'Structure, expression, interprétation', 'La langue des signes possède sa propre grammaire', 'Signer mot à mot le français', 'Interprétation en classe'],
  ],
  ia_societe: [
    ['biais-algorithmes', 'Biais des algorithmes', 'Données, biais, discrimination', 'Un modèle hérite des biais de ses données', 'Croire l’algorithme neutre', 'Recrutement automatisé'],
    ['regulation-ia', 'Régulation de l’intelligence artificielle', 'Transparence, responsabilité, usage', 'Un système d’IA doit rester sous responsabilité humaine', 'Déléguer une décision sensible sans recours', 'Décision administrative'],
  ],
  climat_adaptation: [
    ['vulnerabilite-territoires', 'Vulnérabilité des territoires', 'Aléa, exposition, vulnérabilité', 'Le risque naît de la rencontre de l’aléa et de l’exposition', 'Confondre aléa et risque', 'Ville inondable'],
    ['strategies-adaptation', 'Stratégies d’adaptation', 'Résilience, infrastructures, gouvernance', 'L’adaptation se planifie à long terme', 'Réagir sans planification', 'Plan climat local'],
  ],
  economie_circulaire: [
    ['cycle-vie-produit', 'Cycle de vie du produit', 'Écoconception, fin de vie, recyclage', 'La circularité se pense dès la conception', 'Recycler sans réduire à la source', 'Emballage plastique'],
    ['valorisation-dechets', 'Valorisation des déchets', 'Tri, compostage, filière', 'Un déchet devient ressource s’il est trié', 'Mélanger les flux', 'Collecte municipale'],
  ],
  gerontologie: [
    ['vieillissement-physiologique', 'Vieillissement physiologique', 'Fragilité, autonomie, polypathologie', 'La fragilité précède la perte d’autonomie', 'Attribuer tout symptôme à l’âge', 'Personne de 82 ans'],
    ['accompagnement-domicile', 'Accompagnement à domicile', 'Aidants, adaptation, sécurité', 'Le maintien à domicile exige un logement adapté', 'Maintenir à domicile sans évaluer les risques', 'Aide à la toilette'],
  ],
  bibliotheconomie: [
    ['classification-indexation', 'Classification et indexation', 'Classification décimale, mots-clés, cote', 'Une cote permet de retrouver et de ranger', 'Classer sans politique documentaire', 'Fonds universitaire'],
    ['numerisation-archives', 'Numérisation et conservation', 'Formats, métadonnées, sauvegarde', 'Numériser ne remplace pas la conservation de l’original', 'Jeter l’original après numérisation', 'Fonds ancien'],
  ],
  demographie: [
    ['structure-population', 'Structure de la population', 'Pyramide des âges, fécondité, mortalité', 'La pyramide révèle l’histoire démographique', 'Lire une pyramide sans son échelle', 'Recensement national'],
    ['projections-demographiques', 'Projections démographiques', 'Hypothèses, scénarios, fécondité', 'Une projection dépend entièrement de ses hypothèses', 'Présenter une projection comme une certitude', 'Projection 2050'],
  ],
  economie_sante: [
    ['financement-soins', 'Financement des soins', 'Assurance, reste à charge, panier de soins', 'Le mode de financement détermine l’accès', 'Confondre dépense et couverture', 'Mutuelle communautaire'],
    ['evaluation-economique-sante', 'Évaluation économique en santé', 'Coût-efficacité, année de vie ajustée, budget', 'L’évaluation compare coûts et résultats', 'Comparer des coûts sans résultats', 'Choix d’un vaccin'],
  ],
  esthetique_cosmetologie: [
    ['soins-peau', 'Soins de la peau', 'Types de peau, actifs, protection', 'Chaque type de peau appelle des actifs adaptés', 'Appliquer un actif agressif sans diagnostic', 'Soin du visage'],
    ['hygiene-securite-institut', 'Hygiène et sécurité en institut', 'Stérilisation, produits, contre-indications', 'Une contre-indication non dépistée engage la responsabilité', 'Traiter sans questionner la cliente', 'Épilation'],
  ],
  securite_privee: [
    ['analyse-risques-sites', 'Analyse des risques de site', 'Menaces, vulnérabilités, mesures', 'La sécurité se dimensionne par l’analyse de risque', 'Multiplier les agents sans analyse', 'Surveillance d’un entrepôt'],
    ['controle-acces', 'Contrôle d’accès', 'Badges, registre, filtrage', 'Un accès se trace pour être vérifiable', 'Laisser entrer sans registre', 'Portail d’entreprise'],
  ],
  mobilite_urbaine: [
    ['transports-collectifs', 'Transports collectifs', 'Lignes, fréquence, intermodalité', 'La fréquence fait l’attractivité d’une ligne', 'Augmenter les véhicules sans revoir les parcours', 'Bus urbain'],
    ['mobilite-douce', 'Mobilité douce', 'Vélo, marche, aménagement', 'Un aménagement cyclable sûr attire les usagers', 'Peindre une bande sans sécuriser', 'Piste cyclable'],
  ],
  fle_didactique: [
    ['methodologie-fle', 'Méthodologie du français langue étrangère', 'Approche communicative, cadre européen', 'On enseigne la langue par des tâches communicatives', 'Enseigner la grammaire hors contexte', 'Cours de niveau A2'],
    ['evaluation-fle', 'Évaluation en français langue étrangère', 'Niveaux, épreuves, critères', 'Un niveau se certifie par quatre compétences', 'Évaluer seulement l’écrit', 'Test de niveau'],
  ],
  traduction_professionnelle: [
    ['traduction-specialisee', 'Traduction spécialisée', 'Terminologie, corpus, normes', 'Le terme juste se vérifie dans le corpus du domaine', 'Inventer un terme technique', 'Notice médicale'],
    ['interpretation-consecutive', 'Interprétation consécutive', 'Prise de notes, restitution, décalage', 'La note symbolique libère la mémoire', 'Noter des mots au lieu du sens', 'Conférence bilingue'],
  ],
  droit_notarial: [
    ['acte-authentique', 'Acte authentique', 'Compétence, forme, force probante', 'L’acte notarié fait foi jusqu’à inscription de faux', 'Confondre acte sous seing privé et acte authentique', 'Vente immobilière'],
    ['successions-notariales', 'Successions notariales', 'Dévolution, partage, droits', 'La dévolution légale s’applique à défaut de testament', 'Partager sans liquider les dettes', 'Succession familiale'],
  ],
  kinesitherapie_reeducation: [
    ['bilan-kinesitherapique', 'Bilan kinésithérapique', 'Évaluation, objectifs, moyens', 'Le bilan fixe les objectifs avant les techniques', 'Traiter sans bilan initial', 'Rééducation du genou'],
    ['reeducation-fonctionnelle', 'Rééducation fonctionnelle', 'Mobilisation, renforcement, proprioception', 'La progression se construit du passif à l’actif', 'Forcer une articulation douloureuse', 'Entorse de cheville'],
  ],
  immobilier_transaction: [
    ['evaluation-bien', 'Évaluation d’un bien', 'Comparables, état, localisation', 'La valeur se démontre par des comparables datés', 'Estimer sans comparables', 'Vente d’un appartement'],
    ['transaction-securisee', 'Transaction sécurisée', 'Mandat, compromis, titre', 'Aucune vente sans vérification du titre', 'Signer sans vérifier la propriété', 'Achat de parcelle'],
  ],
  blockchain_actifs_numeriques: [
    ['consensus-blockchain', 'Consensus et chaîne de blocs', 'Blocs, empreinte, consensus', 'La chaîne se valide par consensus distribué', 'Confondre chaîne de blocs et crypto-actif', 'Registre de traçabilité'],
    ['tokenisation-actifs', 'Tokenisation d’actifs', 'Jetons, contrats intelligents, conformité', 'Un jeton représente un droit, pas seulement un actif', 'Ignorer le cadre juridique', 'Titre de propriété tokenisé'],
  ],
  orthophonie_langage: [
    ['troubles-langage', 'Troubles du langage', 'Retard, dysphasie, dyslexie', 'Le diagnostic différencie retard et trouble durable', 'Confondre retard simple et trouble spécifique', 'Enfant de cinq ans'],
    ['reeducation-orthophonique', 'Rééducation orthophonique', 'Bilan, séances, transfert', 'La rééducation s’appuie sur un bilan chiffré', 'Multiplier les exercices sans objectif', 'Trouble articulatoire'],
  ],
  horticulture_paysage: [
    ['vegetaux-climat', 'Végétaux et climat', 'Exposition, sol, arrosage', 'Planter selon le sol et l’exposition réels', 'Planter sans analyse du sol', 'Jardin sahélien'],
    ['amenagement-paysager', 'Aménagement paysager', 'Plan, masses, circulation', 'Un jardin se compose par volumes et circulations', 'Accumuler les plantes sans plan', 'Cour d’école'],
  ],
  menuiserie_ebenisterie: [
    ['assemblages-bois', 'Assemblages du bois', 'Tenons, mortaises, chevilles', 'L’assemblage choisi dépend de l’effort subi', 'Coller sans ajustement', 'Table en bois massif'],
    ['finition-protection', 'Finition et protection', 'Ponçage, vernis, huile', 'La finition prépare le bois avant de le protéger', 'Vernir sans dépoussiérer', 'Meuble verni'],
  ],
  jeu_video_esport: [
    ['game-design', 'Conception de jeu', 'Règles, boucle de jeu, équilibrage', 'Une boucle de jeu doit récompenser l’apprentissage', 'Équilibrer sans tester', 'Prototype de jeu'],
    ['esport-preparation', 'Préparation e-sport', 'Entraînement, analyse, hygiène de vie', 'L’analyse de partie précède l’entraînement intensif', 'S’entraîner sans revoir les parties', 'Équipe compétitive'],
  ],
  coiffure_barbier: [
    ['diagnostic-cheveu', 'Diagnostic du cheveu', 'Nature, porosité, cuir chevelu', 'Le diagnostic précède tout traitement chimique', 'Colorer sans test cutané', 'Coloration'],
    ['coupe-techniques', 'Techniques de coupe', 'Sections, mèches, dégradé', 'La coupe se construit par sections nettes', 'Couper sans repère', 'Dégradé homme'],
  ],
  plomberie_sanitaire: [
    ['reseau-eau-sanitaire', 'Réseau d’eau sanitaire', 'Diamètres, pression, pentes', 'Le diamètre conditionne le débit et la pression', 'Réduire un diamètre sans calcul', 'Alimentation d’un immeuble'],
    ['evacuation-ventilation', 'Évacuation et ventilation', 'Pentes, siphons, ventilation primaire', 'Une évacuation exige une pente réglementaire', 'Poser une évacuation à contre-pente', 'Rénovation de salle de bain'],
  ],
  maintenance_automobile: [
    ['diagnostic-electronique', 'Diagnostic électronique', 'Codes défaut, capteurs, valise', 'Un code défaut indique une piste, pas une pièce', 'Remplacer la pièce sans mesure', 'Voyant moteur'],
    ['entretien-preventif-auto', 'Entretien préventif', 'Vidanges, filtres, freins', 'Le plan d’entretien suit le constructeur', 'Espacer les vidanges sans raison', 'Révision des 60 000 km'],
  ],
  soudage_chaudronnerie: [
    ['procedes-soudage', 'Procédés de soudage', 'Électrode enrobée, fil fourré, tungstène, épaisseur', 'Le procédé se choisit selon le métal et l’épaisseur', 'Souder l’aluminium au procédé inadapté', 'Châssis métallique'],
    ['controle-soudures', 'Contrôle des soudures', 'Visuel, ressuage, radiographie', 'Un contrôle se choisit selon le défaut recherché', 'Se contenter du contrôle visuel', 'Réservoir soudé'],
  ],
  apiculture_ruche: [
    ['vie-colonie', 'Vie de la colonie', 'Reine, ouvrières, essaimage', 'La colonie se gouverne par la reine et les phéromones', 'Ouvrir la ruche sans protection', 'Visite de printemps'],
    ['recolte-miel', 'Récolte et produits', 'Hausses, extraction, humidité', 'Le miel se récolte opercule', 'Extraire un miel non mûr', 'Extraction annuelle'],
  ],
  viticulture_oenologie: [
    ['vigne-terroir', 'Vigne et terroir', 'Sol, climat, cépage', 'Le terroir combine sol, climat et pratique', 'Attribuer tout au cépage', 'Parcelle viticole'],
    ['vinification-etapes', 'Vinification', 'Fermentation, macération, élevage', 'La macération donne couleur et tanins', 'Presser sans contrôler la température', 'Vin rouge'],
  ],
  gemmologie_joaillerie: [
    ['identification-pierres', 'Identification des pierres', 'Dureté, indice de réfraction, inclusions', 'Les inclusions trahissent l’origine et les traitements', 'Juger sur la couleur seule', 'Diamant suspect'],
    ['monture-joaillerie', 'Monture et sertissage', 'Sertis, métaux, finitions', 'Le sertissage protège la pierre et la met en valeur', 'Sertir sans vérifier l’épaisseur de la pierre', 'Bague de fiançailles'],
  ],
  protocole_diplomatique: [
    ['ordres-priorite', 'Ordres et priorités', 'Préséances, rangs, présentation', 'La préséance suit la fonction, pas l’âge', 'Placer au hasard un invité officiel', 'Dîner officiel'],
    ['visites-officielles', 'Visites officielles', 'Programme, drapeaux, allocutions', 'Chaque étape d’une visite a son protocole', 'Improviser la cérémonie d’accueil', 'Visite d’État'],
  ],
};
