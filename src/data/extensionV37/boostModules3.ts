import { ExtensionSubjectModules } from '../extensionV23/types';

/** v37.0 — deux modules de consolidation pour les matières 141 à 200. */
export const MODULES_V37_3: ExtensionSubjectModules = {
  imagerie_medicale: [
    ['radioprotection', 'Radioprotection', 'Dose, justification, principe d’optimisation', 'Toute exposition doit être justifiée et minimisée', 'Répéter un examen sans justification', 'Radiographie thoracique'],
    ['interpretation-image', 'Interprétation de l’image', 'Contraste, incidence, artefacts', 'Une image s’interprète avec la clinique', 'Conclure sur une seule incidence', 'Échographie abdominale'],
  ],
  optometrie_optique: [
    ['refraction-vision', 'Réfraction et vision', 'Myopie, hypermétropie, astigmatisme', 'La réfraction se mesure œil par œil', 'Corriger sans mesure préalable', 'Bilan visuel'],
    ['lunettes-adaptation', 'Lunettes et adaptation', 'Verres, centrage, montage', 'Le centrage conditionne le confort visuel', 'Monter sans mesurer l’écart pupillaire', 'Montage de verres progressifs'],
  ],
  appareillage_orthopedie: [
    ['prise-mesures-orthopedie', 'Prise de mesures', 'Moulage, appuis, alignement', 'Un appareillage réussi repose sur des mesures exactes', 'Rectifier sans nouvelle mesure', 'Semelle orthopédique'],
    ['protheses-adaptation', 'Prothèses et adaptation', 'Emboîtement, douleur, réglage', 'L’adaptation se vérifie en situation réelle', 'Livrer sans essai fonctionnel', 'Prothèse tibiale'],
  ],
  pharmacie_officine: [
    ['delivrance-medicaments', 'Délivrance des médicaments', 'Ordonnance, posologie, conseils', 'La délivrance vérifie l’ordonnance et le patient', 'Délivrer sans vérifier les interactions', 'Ordonnance pédiatrique'],
    ['galenique-formes', 'Galénique et formes', 'Comprimés, sirops, pommades', 'La forme galénique conditionne l’absorption', 'Écraser un comprimé à libération prolongée', 'Préparation magistrale'],
  ],
  mode_stylisme: [
    ['patronage-coupe', 'Patronage et coupe', 'Mesures, patron, tissu', 'Le patron traduit des mesures en volumes', 'Couper sans sens du droit fil', 'Robe sur mesure'],
    ['collection-tendances', 'Collection et tendances', 'Inspiration, planche, gamme', 'Une collection se construit autour d’un fil conducteur', 'Juxtaposer des pièces sans cohérence', 'Défilé de fin d’études'],
  ],
  arts_culinaires: [
    ['bases-culinaires', 'Bases culinaires', 'Fonds, sauces, cuissons', 'Une sauce réussie repose sur un fond de qualité', 'Saler avant réduction', 'Sauce brune'],
    ['hygiene-cuisine', 'Hygiène en cuisine', 'Analyse des dangers, marche en avant, températures', 'La marche en avant évite les croisements', 'Revenir en arrière dans le circuit', 'Service de banquet'],
  ],
  machinisme_agricole: [
    ['entretien-tracteur', 'Entretien du tracteur', 'Moteur, hydraulique, pneumatiques', 'L’entretien préventif évite la panne en campagne', 'Attendre la panne en pleine récolte', 'Tracteur de labour'],
    ['reglages-materiels', 'Réglages des matériels', 'Semoir, charrue, pulvérisateur', 'Un réglage adapté au sol conditionne le rendement', 'Semer sans régler la profondeur', 'Semis mécanisé'],
  ],
  imprimerie_graphique: [
    ['prepresse-couleurs', 'Prépresse et couleurs', 'Quadrichromie, résolution, fonds perdus', 'Le fichier doit être en quadrichromie avec fonds perdus', 'Imprimer un fichier en synthèse additive', 'Affiche A2'],
    ['impression-finitions', 'Impression et finitions', 'Offset, numérique, dorure, façonnage', 'La finition se prévoit avant l’impression', 'Relier sans prévoir les marges', 'Brochure corporate'],
  ],
  bureautique_secretariat: [
    ['redaction-courrier', 'Rédaction du courrier', 'Formules, objet, pièces jointes', 'Un courrier administratif suit une forme codifiée', 'Oublier l’objet et les références', 'Lettre administrative'],
    ['organisation-agenda', 'Organisation et agenda', 'Priorités, délégation, comptes rendus', 'Un agenda fiable intègre des marges de sécurité', 'Empiler les rendez-vous sans marge', 'Journée de direction'],
  ],
  aide_soignant_soins: [
    ['escarres-prevention-ciblee', 'Escarres : prévention ciblée', 'Points d’appui, matelas, mobilisation', 'La prévention repose sur la mobilisation régulière', 'Laisser un patient immobile sans changer de position', 'Patient alité'],
    ['fin-de-vie-accompagnement', 'Accompagnement de fin de vie', 'Confort, douleur, famille', 'Le confort prime sur la technicité en fin de vie', 'Imposer un soin refusé', 'Patient en fin de vie'],
  ],
  puericulture_petite_enfance: [
    ['rythmes-nourrisson', 'Rythmes du nourrisson', 'Sommeil, repas, pleurs', 'Le rythme se construit par la régularité des soins', 'Imposer un rythme rigide', 'Bébé de quatre mois'],
    ['accidents-domestiques', 'Prévention des accidents domestiques', 'Risques, aménagement, surveillance', 'Sécuriser l’environnement avant de surveiller', 'Laisser un produit ménager à portée', 'Maison avec enfant'],
  ],
  prothese_dentaire: [
    ['empreintes-prothetiques', 'Empreintes prothétiques', 'Porte-empreinte, matériau, coulée', 'Une empreinte sans déformation conditionne la prothèse', 'Couler avec un plâtre mal dosé', 'Couronne céramique'],
    ['prothese-amovible', 'Prothèse amovible', 'Bases, crochets, équilibration', 'L’équilibration conditionne le confort de port', 'Livrer sans équilibrer', 'Stellite partielle'],
  ],
  podologie_soins_pied: [
    ['examen-pied', 'Examen du pied', 'Pouls, sensibilité, déformations', 'Le pied diabétique exige un examen systématique', 'Négliger la perte de sensibilité', 'Pied diabétique'],
    ['semelles-orthoses', 'Semelles et orthèses', 'Appuis, moulage, matériaux', 'L’orthèse corrige un appui identifié', 'Prescrire sans analyse de la marche', 'Pied plat'],
  ],
  audioprothese_audition: [
    ['audiometrie', 'Audiométrie', 'Seuils, fréquences, courbes', 'L’audiogramme se lit fréquence par fréquence', 'Confondre conduction et perception', 'Surdité chez l’adulte'],
    ['appareillage-auditif', 'Appareillage auditif', 'Réglage, gain, suivi', 'Le réglage se vérifie en situation réelle', 'Livrer sans contrôle du gain', 'Premier appareillage'],
  ],
  pharmacopee_traditionnelle: [
    ['plantes-actives', 'Plantes et principes actifs', 'Identification, parties utilisées, dosage', 'L’identification botanique précède tout usage', 'Utiliser une plante non identifiée', 'Décoction de feuilles'],
    ['securite-usage-traditionnel', 'Sécurité des usages traditionnels', 'Dosage, interactions, toxicité', 'Une plante active peut interagir avec un traitement', 'Additionner les remèdes sans avis', 'Tisane et antidiabétique'],
  ],
  droit_civil_obligations: [
    ['preuve-obligations', 'Preuve des obligations', 'Charge de la preuve, modes, force probante', 'La preuve incombe au demandeur', 'Affirmer sans produire de preuve', 'Reconnaissance de dette'],
    ['suretes-personnelles', 'Sûretés personnelles', 'Cautionnement, garantie autonome', 'La caution doit être informée de son engagement', 'Faire signer sans mentions', 'Prêt garanti'],
  ],
  procedure_civile_execution: [
    ['assignation-instance', 'Assignation et instance', 'Acte, délais, conclusions', 'L’assignation fixe l’objet du litige', 'Modifier la demande en cours d’instance', 'Litige de voisinage'],
    ['saisies-execution', 'Saisies et exécution', 'Titre exécutoire, saisie, contestation', 'Aucune saisie sans titre exécutoire', 'Saisir sur simple créance', 'Recouvrement de loyer'],
  ],
  contentieux_administratif: [
    ['recours-administratif', 'Recours administratif', 'Recours gracieux, hiérarchique, délais', 'Le recours gracieux interrompt le délai de recours', 'Laisser expirer le délai', 'Refus de permis'],
    ['office-juge-administratif', 'Office du juge administratif', 'Légalité, annulation, injonction', 'Le juge statue sur la légalité, non sur l’opportunité', 'Demander au juge de refaire la décision', 'Annulation d’une sanction'],
  ],
  droit_famille_successions: [
    ['regimes-matrimoniaux', 'Régimes matrimoniaux', 'Communauté, séparation, liquidation', 'Le régime se choisit avant le mariage', 'Confondre biens propres et biens communs', 'Divorce et partage'],
    ['testament-liberalites', 'Testament et libéralités', 'Réserve, quotité, formes', 'La réserve limite la liberté de tester', 'Donner au-delà de la quotité disponible', 'Testament olographe'],
  ],
  administration_penitentiaire: [
    ['regime-detention', 'Régime de détention', 'Prévenu, condamné, quartiers', 'Le régime dépend du statut pénal', 'Traiter un prévenu comme un condamné', 'Maison d’arrêt'],
    ['reinsertion-sociale', 'Réinsertion sociale', 'Travail, formation, suivi', 'La réinsertion se prépare avant la sortie', 'Attendre la libération pour agir', 'Chantier d’insertion'],
  ],
  collectivites_territoriales: [
    ['budget-collectivite', 'Budget de la collectivité', 'Fonctionnement, investissement, équilibre', 'La section de fonctionnement couvre l’investissement', 'Financer l’investissement par l’emprunt sans capacité', 'Budget communal'],
    ['marches-locaux', 'Marchés et achats locaux', 'Seuils, procédure, contrôle', 'Le seuil fixe la procédure applicable', 'Fractionner un marché', 'Achat de matériel'],
  ],
  maintenance_informatique_support: [
    ['diagnostic-poste', 'Diagnostic d’un poste', 'Matériel, système, logiciel', 'Isoler la couche défaillante avant toute réinstallation', 'Réinstaller sans diagnostic', 'PC qui ne démarre pas'],
    ['support-utilisateurs', 'Support aux utilisateurs', 'Tickets, niveaux, documentation', 'Un incident documenté ne se répète pas', 'Résoudre sans documenter', 'Ticket récurrent'],
  ],
  inspection_travail: [
    ['controle-application-droit', 'Contrôle du droit du travail', 'Visite, observation, mise en demeure', 'L’inspecteur constate puis met en demeure', 'Sanctionner sans constat', 'Travail des mineurs'],
    ['dialogue-social', 'Dialogue social', 'Délégués, conventions, conflits', 'La négociation collective fixe des règles opposables', 'Négocier sans représentants', 'Convention d’entreprise'],
  ],
  controle_gestion_budget: [
    ['budgets-previsionnels', 'Budgets prévisionnels', 'Ventes, production, trésorerie', 'Un budget se construit en cascade', 'Budgéter les ventes sans hypothèses', 'Budget annuel'],
    ['ecarts-performance', 'Écarts et performance', 'Écart, cause, action', 'Un écart s’analyse avant d’être corrigé', 'Sanctionner sans analyser la cause', 'Écart de marge'],
  ],
  achats_approvisionnement: [
    ['selection-fournisseurs', 'Sélection des fournisseurs', 'Cahier des charges, notation, audit', 'Le fournisseur se choisit sur des critères pondérés', 'Choisir au prix seul', 'Appel d’offres'],
    ['gestion-stocks', 'Gestion des stocks', 'Stock de sécurité, rotation, réapprovisionnement', 'Le stock de sécurité couvre le délai et l’aléa', 'Commander au seuil sans délai réel', 'Rupture de pièces'],
  ],
  comptabilite_publique: [
    ['comptabilite-engagement', 'Comptabilité d’engagement', 'Engagement, liquidation, mandatement', 'Aucun paiement sans service fait constaté', 'Payer avant réception', 'Facture publique'],
    ['controle-execution-budget', 'Contrôle de l’exécution budgétaire', 'Crédits, reports, contrôle', 'Un crédit non consommé ne se reporte pas librement', 'Dépasser un crédit disponible', 'Fin d’exercice'],
  ],
  management_leadership: [
    ['styles-management', 'Styles de management', 'Directif, participatif, délégatif', 'Le style s’adapte à la maturité du collaborateur', 'Manager tout le monde de la même façon', 'Nouvelle recrue'],
    ['conduite-changement', 'Conduite du changement', 'Diagnostic, acteurs, communication', 'Le changement réussit par les acteurs, pas par la note de service', 'Décréter sans associer', 'Nouveau logiciel'],
  ],
  economie_agricole_filieres: [
    ['filiere-valeur', 'Chaîne de valeur agricole', 'Production, transformation, marché', 'La valeur se répartit entre les maillons', 'Raisonner à la seule production', 'Filière arachide'],
    ['prix-agricoles', 'Prix et commercialisation', 'Coûts, marge, saisonnalité', 'Le prix de revient précède le prix de vente', 'Vendre sous le prix de revient', 'Campagne cotonnière'],
  ],
  mecanique_fluides_pompes: [
    ['pompes-courbes', 'Pompes et courbes', 'Débit, hauteur, point de fonctionnement', 'Le point de fonctionnement croise les deux courbes', 'Choisir une pompe au débit seul', 'Forage équipé'],
    ['pertes-charge', 'Pertes de charge', 'Frottement, pertes singulières, diamètre', 'La perte de charge croît avec le carré du débit', 'Négliger les pertes singulières', 'Réseau d’irrigation'],
  ],
  metrologie_instrumentation: [
    ['etalonnage-incertitudes', 'Étalonnage et incertitudes', 'Référence, dérive, incertitude', 'Toute mesure s’accompagne d’une incertitude', 'Donner un résultat sans incertitude', 'Balance de laboratoire'],
    ['capteurs-mesure', 'Capteurs et chaîne de mesure', 'Étendue, sensibilité, bruit', 'La chaîne de mesure limite la fidélité', 'Confondre sensibilité et exactitude', 'Capteur de pression'],
  ],
  chimie_analytique: [
    ['dosages-volumetriques', 'Dosages volumétriques', 'Équivalence, indicateur, concentration', 'L’équivalence se repère par un changement net', 'Confondre équivalence et neutralité', 'Dosage acide-base'],
    ['chromatographie', 'Chromatographie', 'Colonne, phases, temps de rétention', 'La séparation dépend de l’affinité des phases', 'Identifier sans étalon', 'Contrôle d’eau'],
  ],
  biologie_cellulaire_histologie: [
    ['cycle-cellulaire', 'Cycle cellulaire', 'Interphase, mitose, points de contrôle', 'Le cycle s’arrête aux points de contrôle', 'Confondre mitose et méiose', 'Renouvellement tissulaire'],
    ['techniques-histologie', 'Techniques histologiques', 'Fixation, coupe, coloration', 'Une fixation réussie conserve la structure', 'Colorer un tissu mal fixé', 'Coupe de foie'],
  ],
  energie_nucleaire: [
    ['fission-reacteur', 'Fission et réacteur', 'Neutrons, modérateur, criticité', 'La réaction en chaîne est contrôlée par les barres', 'Confondre fission et fusion', 'Réacteur de recherche'],
    ['radioprotection-dosimetrie', 'Radioprotection et dosimétrie', 'Dose, blindage, temps d’exposition', 'Réduire le temps, augmenter la distance, blinder', 'Négliger la dosimétrie cumulée', 'Contrôle d’accès'],
  ],
  acoustique_environnement: [
    ['propagation-sonore', 'Propagation sonore', 'Niveau, distance, absorption', 'Le niveau baisse de 6 dB au doublement de distance', 'Confondre niveau et puissance', 'Mesure de bruit routier'],
    ['isolation-acoustique', 'Isolation acoustique', 'Transmission, masse, absorption', 'L’isolation traite la transmission, pas la réverbération', 'Confondre isolation et correction acoustique', 'Salle de classe'],
  ],
  oceanographie_sciences_marines: [
    ['circulation-oceanique', 'Circulation océanique', 'Courants, salinité, température', 'Les courants relient température et salinité', 'Confondre marée et courant', 'Remontée d’eaux froides'],
    ['ecosystemes-marins', 'Écosystèmes marins', 'Plancton, chaîne trophique, pêche', 'Le plancton fonde la chaîne alimentaire marine', 'Pêcher sans suivre le recrutement', 'Récif corallien'],
  ],
  neurosciences_cognitives: [
    ['plasticite-neuronale', 'Plasticité neuronale', 'Synapses, apprentissage, consolidation', 'La répétition renforce les connexions synaptiques', 'Croire le cerveau figé après l’enfance', 'Réapprentissage moteur'],
    ['imagerie-cerebrale', 'Imagerie cérébrale', 'Imagerie par résonance, électroencéphalographie, corrélation', 'Une activation cérébrale ne prouve pas la cause', 'Confondre corrélation et causalité', 'Étude en imagerie'],
  ],
  meteorologie_climatologie: [
    ['prevision-numerique', 'Prévision numérique', 'Modèles, échelles, incertitude', 'La prévision est probabiliste au-delà de quelques jours', 'Lire une prévision comme une certitude', 'Alerte pluies'],
    ['climat-tropical', 'Climat tropical et sahélien', 'Saisons, mousson, harmattan', 'La mousson structure l’année agricole', 'Confondre temps et climat', 'Calendrier cultural'],
  ],
  ceramique_poterie: [
    ['pates-terres', 'Pâtes et terres', 'Argiles, dégraissants, retrait', 'Le retrait de séchage se prévoit dès le façonnage', 'Sécher trop vite une pièce épaisse', 'Jarre en argile'],
    ['cuisson-emaillage', 'Cuisson et émaillage', 'Biscuit, émail, courbe de cuisson', 'L’émail se choisit selon la température de cuisson', 'Émailler avant le biscuit', 'Bol émaillé'],
  ],
  sculpture_restauration_art: [
    ['taille-materiau', 'Taille et matériau', 'Bois, pierre, outils, fil du matériau', 'Le sculpteur suit le fil du matériau', 'Tailler contre le fil', 'Masque en bois'],
    ['restauration-reversible', 'Restauration réversible', 'Diagnostic, réversibilité, documentation', 'Toute intervention doit être réversible et documentée', 'Recoller avec une colle irréversible', 'Statue fissurée'],
  ],
  musique_education_musicale: [
    ['lecture-rythmique', 'Lecture rythmique', 'Mesure, tempo, syncope', 'Le rythme se lit en battements réguliers', 'Accélérer sans métronome', 'Percussion corporelle'],
    ['harmonie-tonalite', 'Harmonie et tonalité', 'Gammes, accords, cadences', 'La cadence conclut le discours tonal', 'Enchaîner des accords sans fonction', 'Chanson tonale'],
  ],
  theatre_art_dramatique: [
    ['interpretation-personnage', 'Interprétation du personnage', 'Objectif, intention, action', 'Chaque réplique porte une intention', 'Réciter sans intention', 'Scène de conflit'],
    ['mise-en-scene', 'Mise en scène', 'Espace, rythme, signes', 'La mise en scène organise le sens de l’espace', 'Occuper la scène sans nécessité', 'Création collective'],
  ],
  danse_spectacle: [
    ['technique-classique', 'Technique classique', 'Placement, appuis, en-dehors', 'Le placement précède la virtuosité', 'Forcer l’en-dehors sans échauffement', 'Barre au sol'],
    ['composition-choregraphique', 'Composition chorégraphique', 'Motif, espace, dynamique', 'Une chorégraphie se construit par motifs', 'Empiler des pas sans motif', 'Duo contemporain'],
  ],
  publicite_creation: [
    ['brief-creation', 'Brief de création', 'Cible, promesse, ton', 'Une bonne campagne tient sur une promesse unique', 'Multiplier les messages', 'Campagne de lancement'],
    ['direction-artistique-pub', 'Direction artistique', 'Visuel, typographie, accroche', 'Le visuel et le texte doivent dire la même chose', 'Illustrer sans lien avec la promesse', 'Affiche presse'],
  ],
  community_management: [
    ['ligne-editoriale', 'Ligne éditoriale', 'Piliers de contenu, ton, fréquence', 'La ligne éditoriale précède la production', 'Publier au hasard', 'Page d’entreprise'],
    ['moderation-communaute', 'Modération et communauté', 'Charte, réactivité, escalade', 'Une charte claire désamorce les conflits', 'Répondre à chaud', 'Crise sur les réseaux'],
  ],
  animation_3d_vfx: [
    ['modelisation-3d', 'Modélisation 3D', 'Maillage, topologie, subdivision', 'Une topologie propre conditionne l’animation', 'Modéliser sans penser à l’animation', 'Personnage 3D'],
    ['compositing-vfx', 'Compositing et effets visuels', 'Calques, masques, étalonnage', 'Le compositing harmonise les prises', 'Forcer un effet sans étalonnage', 'Plan incrusté'],
  ],
  archives_gestion_documentaire: [
    ['cycle-vie-document', 'Cycle de vie du document', 'Création, usage, sort final', 'Chaque document a un sort final planifié', 'Conserver indéfiniment sans plan', 'Fonds administratif'],
    ['indexation-recherche', 'Indexation et recherche', 'Métadonnées, thésaurus, cote', 'Un fonds sans index est un fonds perdu', 'Classer sans plan de classement', 'Archives communales'],
  ],
  italien_lv2: [
    ['grammaire-italienne', 'Grammaire italienne', 'Articles, conjugaisons, accords', 'L’article italien s’accorde selon le son initial', 'Traduire l’article français littéralement', 'Présentation personnelle'],
    ['culture-italienne', 'Culture italienne', 'Régions, histoire, arts', 'L’Italie se comprend par ses régions', 'Réduire l’Italie à un cliché', 'Voyage d’étude'],
  ],
  russe_langue: [
    ['alphabet-cas-russes', 'Alphabet et cas russes', 'Cyrillique, six cas, déclinaisons', 'La terminaison russe indique la fonction', 'Confondre les cas après préposition', 'Présentation en russe'],
    ['civilisation-russe', 'Civilisation russophone', 'Histoire, espace, société', 'L’espace russophone dépasse la Russie', 'Confondre URSS et Russie actuelle', 'Échanges culturels'],
  ],
  swahili_langue: [
    ['classes-nominales', 'Classes nominales', 'Préfixes, accords, pluriels', 'Les classes nominales gouvernent les accords', 'Accorder sans la classe', 'Dialogue en swahili'],
    ['culture-est-africaine', 'Culture est-africaine', 'Commerce, musique, société', 'Le swahili est une langue de contact et d’échange', 'Ignorer les variantes régionales', 'Marché de Zanzibar'],
  ],
  haoussa_langue: [
    ['tons-haoussa', 'Tons et accents', 'Tons, allongement, sens', 'Le ton distingue des mots écrits identiquement', 'Ignorer le ton à l’écrit', 'Salutations haoussa'],
    ['culture-sahel', 'Culture sahélienne', 'Proverbes, commerce, communautés', 'Le proverbe haoussa transmet une norme sociale', 'Traduire un proverbe littéralement', 'Conte haoussa'],
  ],
  football_entrainement: [
    ['tactique-collective', 'Tactique collective', 'Bloc, pressing, transitions', 'La transition rapide crée le déséquilibre', 'Presser sans couverture', 'Match de championnat'],
    ['preparation-physique-football', 'Préparation physique', 'Charge, vitesse, récupération', 'La charge s’individualise selon le poste', 'Appliquer le même programme à tous', 'Semaine de match'],
  ],
  athletisme_preparation: [
    ['techniques-athletiques', 'Techniques athlétiques', 'Course, saut, lancer', 'La technique économise l’énergie', 'Forcer sans apprentissage technique', 'Saut en longueur'],
    ['suivi-performance', 'Suivi de la performance', 'Tests, chronos, progression', 'Le suivi se fait sur des tests reproductibles', 'Changer de protocole à chaque test', 'Suivi annuel'],
  ],
  natation_sauvetage: [
    ['techniques-nage', 'Techniques de nage', 'Crawl, brasse, respiration', 'La respiration rythme la nage', 'Bloquer la respiration en apnée prolongée', 'Séance de crawl'],
    ['sauvetage-aquatique', 'Sauvetage aquatique', 'Approche, prise, remorquage', 'Le sauveteur se protège avant d’intervenir', 'Plonger sans évaluer le risque', 'Noyade en piscine'],
  ],
  gestion_club_sportif: [
    ['gouvernance-club', 'Gouvernance du club', 'Statuts, organes, licences', 'Un club se gouverne par ses statuts', 'Décider hors des organes compétents', 'Assemblée générale'],
    ['financement-evenement', 'Financement et événementiel', 'Budget, sponsors, billetterie', 'Un événement s’équilibre avant d’être annoncé', 'Engager sans budget signé', 'Tournoi régional'],
  ],
  elevage_bovin_laitier: [
    ['reproduction-bovine', 'Reproduction bovine', 'Chaleurs, insémination, gestation', 'La détection des chaleurs conditionne la réussite', 'Inséminer hors période', 'Vache laitière'],
    ['qualite-lait', 'Qualité du lait', 'Traite, chaîne du froid, cellules', 'Le refroidissement immédiat conserve la qualité', 'Laisser le lait tiède', 'Collecte laitière'],
  ],
  aviculture_production: [
    ['conduite-poulailler', 'Conduite du poulailler', 'Densité, litière, ventilation', 'La ventilation régule l’humidité et l’ammoniac', 'Fermer sans aérer', 'Bande de poulets'],
    ['sante-avicole', 'Santé avicole', 'Vaccins, biosécurité, mortalité', 'La biosécurité précède le traitement', 'Négliger le nettoyage entre bandes', 'Bâtiment d’élevage'],
  ],
  irrigation_agricole: [
    ['systemes-irrigation', 'Systèmes d’irrigation', 'Goutte-à-goutte, aspersion, gravitaire', 'Le système se choisit selon la culture et le sol', 'Irriguer sans connaître la réserve du sol', 'Parcelle maraîchère'],
    ['pilotage-irrigation', 'Pilotage de l’irrigation', 'Évapotranspiration, besoins, tour d’eau', 'L’apport compense l’évapotranspiration', 'Irriguer à heure fixe sans mesure', 'Calendrier d’arrosage'],
  ],
  protection_cultures: [
    ['ravageurs-cultures', 'Ravageurs des cultures', 'Insectes, champignons, seuils', 'On traite au-delà du seuil économique', 'Traiter systématiquement sans seuil', 'Attaque de chenilles'],
    ['lutte-integree', 'Lutte intégrée', 'Prévention, auxiliaires, raisonnement', 'La lutte intégrée combine les méthodes avant les produits', 'Abuser des pesticides', 'Verger de manguiers'],
  ],
  transport_ferroviaire: [
    ['securite-circulation', 'Sécurité des circulations', 'Cantonnement, signaux, incidents', 'Un cantonnement garantit l’espacement des trains', 'Franchir un signal fermé', 'Ligne à voie unique'],
    ['exploitation-gares', 'Exploitation des gares', 'Quais, correspondances, flux', 'La gare s’organise par flux voyageurs', 'Saturer un quai sans régulation', 'Gare terminus'],
  ],
};
