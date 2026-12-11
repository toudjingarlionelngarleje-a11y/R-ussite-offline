import { Chapter, Course, Fiche, Question, Subject } from '../types';
import { DisciplineFamily, classifyDisciplineFamily } from './courseEnricher';
import { getClassLevelMeta } from '../data/hyperExpansion72/classLevels';

/**
 * v76.3 — Données de terrain de chaque cours.
 *
 * Une **nouvelle couche de données** est attachée à chacun des 130 000 cours
 * du catalogue, sans réseau et de façon déterministe (même cours = mêmes
 * données) :
 *
 *  - **8 mesures recalculées** sur le cours réel : volume de mots, notions
 *    distinctes, densité notionnelle, charge d’entraînement (QCM + flashcards),
 *    indice de difficulté composite, empreinte à l’examen (part des annales de
 *    la matière qui citent le chapitre), fenêtre de révision optimale et temps
 *    de maîtrise total ;
 *  - **métiers et gestes professionnels** mobilisant la notion ;
 *  - **contexte d’exercice** (zone CEMAC/UEMOA, monnaie, cadres et normes,
 *    exemples locaux) ;
 *  - **seuils de maîtrise** vérifiables, **risques** en cas de mauvaise
 *    application, **questions d’entretien** avec la réponse attendue ;
 *  - **calendrier de consolidation** J0 → J+21 calibré sur le volume réel.
 *
 * Aucune donnée n’est inventée : les mesures sont calculées à partir du cours,
 * de la fiche, des QCM et des annales fournis ; les contenus éditoriaux
 * (métiers, contexte, risques) sont écrits par domaine et, pour les matières
 * professionnelles, par matière.
 */

export interface FieldMeasure {
  label: string;
  value: string;
  unit?: string;
  how: string;
}

export interface FieldJob {
  title: string;
  mission: string;
  geste: string;
}

export interface FieldContext {
  zone: string;
  monnaie: string;
  cadres: string[];
  exemples: string[];
}

export interface FieldThreshold {
  critere: string;
  seuil: string;
  preuve: string;
}

export interface FieldRisk {
  risque: string;
  consequence: string;
  prevention: string;
}

export interface FieldInterview {
  question: string;
  attendu: string;
}

export interface FieldScheduleEntry {
  jour: number;
  objectif: string;
  charge: string;
}

export interface CourseFieldData {
  version: '76.3';
  family: DisciplineFamily;
  familyLabel: string;
  levelLabel: string;
  mesures: FieldMeasure[];
  metiers: FieldJob[];
  contexte: FieldContext;
  seuils: FieldThreshold[];
  risques: FieldRisk[];
  entretien: FieldInterview[];
  calendrier: FieldScheduleEntry[];
  totalDonnees: number;
  exportTexte: string;
}

interface FamilyProfile {
  label: string;
  metiers: FieldJob[];
  contexte: FieldContext;
  risques: FieldRisk[];
}

const FAMILY_PROFILES: Record<DisciplineFamily, FamilyProfile> = {
  exact_sciences: {
    label: 'Sciences exactes & modélisation',
    metiers: [
      {
        title: 'Enseignant de sciences physiques ou mathématiques',
        mission: 'Faire construire la relation avant la formule et vérifier l’unité de chaque résultat.',
        geste: 'Écrire les hypothèses, calculer, puis contrôler l’ordre de grandeur au tableau.',
      },
      {
        title: 'Technicien de laboratoire d’analyses',
        mission: 'Produire une mesure fiable, traçable et reproductible.',
        geste: 'Étalonner l’appareil, mesurer trois fois, consigner l’écart-type.',
      },
      {
        title: 'Assistant ingénieur études et dimensionnement',
        mission: 'Traduire un besoin réel en modèle calculable et en marge de sécurité.',
        geste: 'Poser le schéma, appliquer la relation, majorer par un coefficient de sécurité.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Programmes officiels de mathématiques et de sciences physiques (lycée)',
        'Unités du Système international, notation scientifique',
        'Normes de mesure AFNOR / ISO pour les essais de laboratoire',
      ],
      exemples: [
        'Dimensionner une pompe pour un château d’eau de village',
        'Calculer la facture d’électricité d’un ménage au tarif de la société nationale',
        'Vérifier la dose d’engrais par hectare sur une parcelle de 0,5 ha',
      ],
    },
    risques: [
      {
        risque: 'Appliquer la formule sans vérifier ses conditions de validité',
        consequence: 'Résultat faux mais crédible : erreur silencieuse en examen et incident réel sur le terrain.',
        prevention: 'Nommer les hypothèses avant tout calcul, puis contrôler unité et ordre de grandeur.',
      },
      {
        risque: 'Négliger les unités et les conversions',
        consequence: 'Écart d’un facteur 1 000 (g/kg, mL/L, W/kW) et conclusion inversée.',
        prevention: 'Écrire l’unité à chaque ligne de calcul et convertir avant de remplacer les valeurs.',
      },
      {
        risque: 'Arrondir trop tôt dans le calcul',
        consequence: 'Dérive du résultat final au-delà de la tolérance demandée.',
        prevention: 'Garder les valeurs exactes jusqu’au résultat, arrondir seulement à l’écriture finale.',
      },
    ],
  },
  tech_engineering: {
    label: 'Technologies & ingénierie',
    metiers: [
      {
        title: 'Technicien de maintenance industrielle ou biomédicale',
        mission: 'Rétablir le service sans dégrader la sécurité des personnes et des équipements.',
        geste: 'Consigner, diagnostiquer du général au particulier, tracer l’intervention.',
      },
      {
        title: 'Conducteur de travaux / chef de chantier',
        mission: 'Tenir le planning, la qualité et le budget d’un ouvrage.',
        geste: 'Lire le plan, métrer, ordonnancer les tâches, contrôler à la réception.',
      },
      {
        title: 'Exploitant de réseau technique (eau, énergie, télécoms)',
        mission: 'Garantir la continuité et la qualité du service rendu aux usagers.',
        geste: 'Mesurer les paramètres, comparer aux seuils, planifier la maintenance préventive.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Normes NF C 15-100 / CEI pour les installations électriques',
        'Directives CEMAC sur les marchés publics d’infrastructures',
        'Plans de maintenance du constructeur et registre de sécurité',
      ],
      exemples: [
        'Contrôle de terre d’une installation de dispensaire rural',
        'Réhabilitation d’une pompe solaire après une saison des pluies',
        'Métré d’une salle de classe de 60 m² en agglos de 15',
      ],
    },
    risques: [
      {
        risque: 'Intervenir sans consignation ni contrôle préalable',
        consequence: 'Accident électrique, électrisation d’un patient, endommagement irréversible de l’appareil.',
        prevention: 'Consigner, vérifier l’absence de tension, puis intervenir avec l’EPI adapté.',
      },
      {
        risque: 'Remplacer une pièce sans diagnostic',
        consequence: 'Panne qui revient, coût inutile et immobilisation prolongée du service.',
        prevention: 'Tester du général au particulier et documenter chaque mesure avant remplacement.',
      },
      {
        risque: 'Sous-dimensionner un ouvrage ou une installation',
        consequence: 'Rupture, fuite ou panne en pointe de charge, avec risque pour les usagers.',
        prevention: 'Recalculer la charge, appliquer les coefficients de sécurité et les marges de dimensionnement.',
      },
    ],
  },
  life_health: {
    label: 'Sciences de la vie & santé',
    metiers: [
      {
        title: 'Infirmier / infirmière diplômé(e) d’État',
        mission: 'Surveiller, alerter et appliquer les protocoles sans dépasser son champ de compétence.',
        geste: 'Prendre les constantes, comparer aux seuils, tracer dans le dossier de soins.',
      },
      {
        title: 'Technicien de laboratoire ou de santé publique',
        mission: 'Produire une analyse fiable pour orienter la décision clinique.',
        geste: 'Prélever, étiqueter, analyser, contrôler qualité et rendre le résultat.',
      },
      {
        title: 'Agent de santé communautaire',
        mission: 'Relayer la prévention auprès des familles et repérer les signes d’alerte.',
        geste: 'Sensibiliser, dépister, orienter vers la structure de santé compétente.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Recommandations OMS et protocoles nationaux de prise en charge',
        'Classification internationale des maladies (CIM-11)',
        'Normes d’hygiène et de stérilisation des structures de soins',
      ],
      exemples: [
        'Triage d’un enfant fébrile au dispensaire de district',
        'Contrôle d’un cycle d’autoclave à 121 °C',
        'Suivi nutritionnel d’un enfant de moins de cinq ans',
      ],
    },
    risques: [
      {
        risque: 'Poser une conclusion sans croiser plusieurs signes',
        consequence: 'Erreur diagnostique, retard de prise en charge, complication évitable.',
        prevention: 'Croiser signes cliniques, antécédents et examens avant toute conclusion.',
      },
      {
        risque: 'Négliger l’hygiène des mains et l’asepsie',
        consequence: 'Infection associée aux soins, transmission croisée entre patients.',
        prevention: 'Appliquer les cinq indications de l’hygiène des mains et vérifier la stérilisation.',
      },
      {
        risque: 'Sortir de son champ de compétence',
        consequence: 'Acte dangereux, responsabilité engagée, perte de confiance du patient.',
        prevention: 'Appliquer le protocole, tracer, alerter le médecin dès la limite du champ de compétence.',
      },
    ],
  },
  law_public: {
    label: 'Droit, administration & sécurité',
    metiers: [
      {
        title: 'Agent de l’administration publique / collectivité',
        mission: 'Appliquer la règle écrite, motivement et dans le délai légal.',
        geste: 'Vérifier la compétence, la procédure et le délai avant de décider.',
      },
      {
        title: 'Juriste d’entreprise ou d’ONG',
        mission: 'Sécuriser les actes et prévenir le contentieux.',
        geste: 'Qualifier les faits, identifier la règle applicable, rédiger l’acte motivé.',
      },
      {
        title: 'Officier de police judiciaire / agent de sécurité',
        mission: 'Constaters les infractions dans le strict respect de la procédure.',
        geste: 'Constate, rédige le procès-verbal, respecte les droits de la personne mise en cause.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Actes uniformes OHADA (droit des affaires)',
        'Constitution et codes nationaux (pénal, civil, travail)',
        'Textes CEMAC et conventions internationales ratifiées',
      ],
      exemples: [
        'Rédaction d’un arrêté municipal de fermeture d’un local insalubre',
        'Procès-verbal d’un contrôle routier avec garanties de la personne contrôlée',
        'Statuts d’une association déposés au greffe',
      ],
    },
    risques: [
      {
        risque: 'Décider sans base légale ni motivation écrite',
        consequence: 'Acte annulable, contentieux perdu et responsabilité de l’agent engagée.',
        prevention: 'Citer le texte applicable, motiver la décision et respecter le contradictoire.',
      },
      {
        risque: 'Méconnaître un délai de recours ou de procédure',
        consequence: 'Déchéance du droit, irrecevabilité, préjudice définitif pour l’administré.',
        prevention: 'Tenir un calendrier procédural et vérifier les délais avant chaque acte.',
      },
      {
        risque: 'Confondre les compétences entre autorités',
        consequence: 'Incompétence de l’auteur de l’acte et nullité de la procédure.',
        prevention: 'Contrôler la chaîne de compétence (territoire, matière, moment) avant d’agir.',
      },
    ],
  },
  econ_management: {
    label: 'Économie & gestion',
    metiers: [
      {
        title: 'Comptable / gestionnaire de projet',
        mission: 'Produire des états fiables et justifier chaque dépense.',
        geste: 'Enregistrer, rapprocher, justifier, puis rapporter au bailleur ou à la direction.',
      },
      {
        title: 'Chargé de suivi-évaluation',
        mission: 'Mesurer l’effet réel d’un programme et éclairer la décision.',
        geste: 'Construire les indicateurs, collecter, analyser et restituer.',
      },
      {
        title: 'Analyste financier / chargé de clientèle',
        mission: 'Évaluer la rentabilité et le risque avant d’engager des ressources.',
        geste: 'Lire les états, calculer les ratios, comparer aux références du secteur.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'SYSCOHADA révisé (états financiers et plan de comptes)',
        'Règles de passation des marchés des bailleurs (Banque mondiale, UE, BAD)',
        'Réglementation bancaire COBAC / BCEAO',
      ],
      exemples: [
        'Budget prévisionnel d’un projet financé en trois tranches',
        'Rapprochement de caisse d’une ONG après une mission terrain',
        'Calcul du seuil de rentabilité d’une unité de transformation',
      ],
    },
    risques: [
      {
        risque: 'Mélanger les exercices ou les financements',
        consequence: 'Comptes non justifiables, audit avec réserve, remboursement exigé par le bailleur.',
        prevention: 'Imputer chaque pièce au bon projet et au bon exercice, rapprocher chaque mois.',
      },
      {
        risque: 'Utiliser un indicateur sans valeur de départ',
        consequence: 'Impossible de prouver l’effet du projet, décision pilotée à l’aveugle.',
        prevention: 'Fixer la baseline et la cible avant le démarrage, documenter la méthode de collecte.',
      },
      {
        risque: 'Confondre trésorerie et résultat',
        consequence: 'Structure solvable sur le papier mais incapable de payer ses charges.',
        prevention: 'Tenir un plan de trésorerie mensuel distinct du compte de résultat.',
      },
    ],
  },
  letters_langs: {
    label: 'Lettres, langues & communication',
    metiers: [
      {
        title: 'Enseignant de français ou de langue vivante',
        mission: 'Faire produire une langue correcte, adaptée au destinataire et à la situation.',
        geste: 'Modeler, faire manipuler, corriger avec une grille explicite.',
      },
      {
        title: 'Rédacteur / chargé de communication',
        mission: 'Rendre un message clair, fidèle et vérifiable.',
        geste: 'Structurer (qui, quoi, quand, où, pourquoi), relire, sourcer.',
      },
      {
        title: 'Traducteur / interprète de proximité',
        mission: 'Transmettre le sens exact sans ajouter ni retirer d’information.',
        geste: 'Reformuler, vérifier le registre, faire confirmer les termes techniques.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Cadre européen commun de référence pour les langues (A1 → C2)',
        'Normes typographiques françaises (Imprimerie nationale)',
        'Référentiels d’examen nationaux (BEPC, BAC, concours)',
      ],
      exemples: [
        'Rédaction d’une demande de stage en français administratif',
        'Présentation orale de cinq minutes devant un jury',
        'Traduction d’une notice de santé en langue locale',
      ],
    },
    risques: [
      {
        risque: 'Répondre hors sujet',
        consequence: 'Note effondrée malgré une langue correcte.',
        prevention: 'Reformuler la consigne et vérifier chaque paragraphe contre les mots-clés du sujet.',
      },
      {
        risque: 'Confondre registre familier et registre soutenu',
        consequence: 'Message décrédibilisé dans un contexte professionnel ou d’examen.',
        prevention: 'Identifier le destinataire et le support avant de rédiger, relire à voix haute.',
      },
      {
        risque: 'Recopier sans citer la source',
        consequence: 'Plagiat, note annulée, perte de crédibilité professionnelle.',
        prevention: 'Citer systématiquement auteur, titre et date, reformuler avec ses propres mots.',
      },
    ],
  },
  humanities_social: {
    label: 'Sciences humaines & intervention sociale',
    metiers: [
      {
        title: 'Travailleur social / éducateur spécialisé',
        mission: 'Accompagner la personne sans décider à sa place, dans le respect du secret professionnel.',
        geste: 'Écouter, diagnostiquer avec la personne, écrire les faits, orienter vers le bon service.',
      },
      {
        title: 'Chargé de programme humanitaire',
        mission: 'Couvrir les besoins vitaux et rendre compte aux communautés et aux bailleurs.',
        geste: 'Évaluer les besoins, cibler, distribuer, documenter et restituer.',
      },
      {
        title: 'Agent de développement communautaire',
        mission: 'Faire émerger et structurer la demande locale.',
        geste: 'Animer un groupe, formaliser un comité, suivre les engagements pris.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Convention internationale des droits de l’enfant (CDE)',
        'Principes humanitaires (humanité, impartialité, neutralité, indépendance)',
        'Codes nationaux de l’action sociale et de la protection de l’enfance',
      ],
      exemples: [
        'Accueil d’une famille déplacée après une inondation',
        'Signalement d’un enfant en danger au service social de district',
        'Comité de gestion d’un point d’eau villageois',
      ],
    },
    risques: [
      {
        risque: 'Décider à la place de la personne accompagnée',
        consequence: 'Perte d’adhésion, projet abandonné, dépendance installée.',
        prevention: 'Co-construire le projet, faire signer et réviser les objectifs avec la personne.',
      },
      {
        risque: 'Rompre la confidentialité ou exposer publiquement une situation',
        consequence: 'Mise en danger de la personne, rupture de confiance, faute professionnelle.',
        prevention: 'Anonymiser les données, limiter le partage au cadre institutionnel nécessaire.',
      },
      {
        risque: 'Promettre une aide non disponible',
        consequence: 'Désespoir des familles, conflit communautaire, crédibilité de l’organisation détruite.',
        prevention: 'Vérifier les ressources réelles avant d’annoncer, dire clairement les limites.',
      },
    ],
  },
  earth_agro: {
    label: 'Terre, agriculture & environnement',
    metiers: [
      {
        title: 'Technicien agricole / conseiller de filière',
        mission: 'Augmenter le rendement en préservant la ressource et la santé du producteur.',
        geste: 'Diagnostiquer la parcelle, calculer les doses, planifier le calendrier cultural.',
      },
      {
        title: 'Technicien eau, hygiène et assainissement',
        mission: 'Garantir un accès durable à une eau de qualité et un assainissement sûr.',
        geste: 'Analyser l’eau, dimensionner l’ouvrage, former le comité de gestion.',
      },
      {
        title: 'Agent de suivi environnemental',
        mission: 'Mesurer les impacts et proposer des mesures de réduction.',
        geste: 'Échantillonner, comparer aux normes, rédiger le plan d’action.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Directives OMS sur la qualité de l’eau de boisson',
        'Normes de l’Union africaine sur les pesticides homologués',
        'Plans nationaux d’adaptation au changement climatique (PNA)',
      ],
      exemples: [
        'Contrôle du chlore résiduel d’un forage communautaire',
        'Itinéraire technique du maïs en zone soudano-sahélienne',
        'Calcul de la dose d’engrais NPK par hectare',
      ],
    },
    risques: [
      {
        risque: 'Utiliser un produit phytosanitaire non homologué ou surdosé',
        consequence: 'Résidus dans les aliments, intoxication du producteur, sol dégradé.',
        prevention: 'Respecter la dose homologuée, porter les EPI, observer le délai avant récolte.',
      },
      {
        risque: 'Négliger l’analyse de l’eau avant mise en service',
        consequence: 'Épidémie de maladies hydriques dans la communauté desservie.',
        prevention: 'Analyser turbidité, pH et chlore résiduel, chlorer et contrôler après chaque réparation.',
      },
      {
        risque: 'Ignorer la saisonnalité dans le dimensionnement',
        consequence: 'Ouvrage ou culture inutilisable en saison sèche, pertes économiques majeures.',
        prevention: 'Utiliser les séries pluviométriques locales et dimensionner sur l’année la plus défavorable.',
      },
    ],
  },
  finance_trading: {
    label: 'Finance & marchés',
    metiers: [
      {
        title: 'Analyste financier / gestionnaire de portefeuille',
        mission: 'Mesurer le risque avant de rechercher le rendement.',
        geste: 'Calculer la performance ajustée du risque, dimensionner la position, tenir un journal.',
      },
      {
        title: 'Chargé de microfinance',
        mission: 'Financer l’activité réelle en maîtrisant le risque de crédit.',
        geste: 'Analyser la capacité de remboursement, garantir, suivre les impayés.',
      },
      {
        title: 'Trésorier d’entreprise ou d’ONG',
        mission: 'Assurer la liquidité et la sécurité des fonds.',
        geste: 'Prévoir les encaissements, placer les excédents, séparer les tâches.',
      },
    ],
    contexte: {
      zone: 'Afrique francophone — CEMAC / UEMOA',
      monnaie: 'FCFA (XAF / XOF)',
      cadres: [
        'Réglementation COBAC / BCEAO et agrément des intermédiaires',
        'Normes comptables SYSCOHADA pour les instruments financiers',
        'Obligations de lutte contre le blanchiment (GABAC / GIABA)',
      ],
      exemples: [
        'Dimensionnement d’une position avec 1 % de risque par opération',
        'Analyse d’une demande de crédit de 500 000 FCFA',
        'Rapprochement des flux Mobile Money d’une caisse',
      ],
    },
    risques: [
      {
        risque: 'Engager une position sans règle de risque écrite',
        consequence: 'Perte unique qui efface des mois de gains, compte vidé.',
        prevention: 'Fixer taille de position, perte maximale et stop avant toute entrée.',
      },
      {
        risque: 'Confondre rendement passé et performance future',
        consequence: 'Sur-allocation sur un actif surévalué, perte en capital.',
        prevention: 'Analyser la performance ajustée du risque sur plusieurs périodes, diversifier.',
      },
      {
        risque: 'Négliger la conformité et la traçabilité des fonds',
        consequence: 'Blocage des comptes, sanctions réglementaires, réputation détruite.',
        prevention: 'Appliquer le contrôle des origines des fonds et conserver les pièces justificatives.',
      },
    ],
  },
};

/**
 * v76.3 — Famille disciplinaire explicite pour les matières dont le nom ne
 * suffit pas au classement automatique (métiers composites, matières v76.2).
 */
const FAMILY_OVERRIDES: Record<string, DisciplineFamily> = {
  travail_social_intervention: 'humanities_social',
  protection_enfance: 'humanities_social',
  maintenance_biomedicale: 'tech_engineering',
  securite_routiere_code: 'law_public',
  comptabilite_ong_projets: 'econ_management',
  suivi_evaluation_projets: 'econ_management',
  paie_protection_sociale: 'econ_management',
  cooperatives_mutuelles: 'econ_management',
  forage_hydraulique: 'earth_agro',
  metre_devis_batiment: 'tech_engineering',
  maintenance_informatique_support: 'tech_engineering',
  maintenance_automobile: 'tech_engineering',
  metre_devis: 'tech_engineering',
  genetique_biotech: 'life_health',
  sante_mentale_psychiatrie: 'life_health',
  esthetique_cosmetologie: 'life_health',
  kinesitherapie_reeducation: 'life_health',
  orthophonie_langage: 'life_health',
  inclusion_handicap: 'humanities_social',
  gerontologie: 'humanities_social',
  mediation_conflits: 'humanities_social',
  commerce_maritime: 'econ_management',
  transport_ferroviaire: 'tech_engineering',
  mobilite_urbaine: 'tech_engineering',
  energies_renouv: 'tech_engineering',
  irrigation_agricole: 'earth_agro',
  apiculture_ruche: 'earth_agro',
  aviculture_production: 'earth_agro',
  elevage_bovin_laitier: 'earth_agro',
  protection_cultures: 'earth_agro',
  horticulture_paysage: 'earth_agro',
  machinisme_agricole: 'earth_agro',
  agronomie_env: 'earth_agro',
  foresterie_biodiversite: 'earth_agro',
  peche_aquaculture: 'earth_agro',
  hydrologie_eau_climat: 'earth_agro',
  climat_adaptation: 'earth_agro',
  economie_circulaire: 'econ_management',
  economie_sante: 'econ_management',
  economie_agricole_filieres: 'econ_management',
  finance_marches_banque: 'finance_trading',
  fintech_microfinance: 'finance_trading',
  blockchain_actifs_numeriques: 'finance_trading',
  trading_marches: 'finance_trading',
  education_financiere: 'finance_trading',
  audiovisuel_cinema_podcast: 'letters_langs',
  animation_3d_vfx: 'tech_engineering',
  jeu_video_esport: 'tech_engineering',
  design_ux_infographie: 'tech_engineering',
  imprimerie_graphique: 'tech_engineering',
  mode_stylisme: 'letters_langs',
  coiffure_barbier: 'life_health',
  arts_culinaires: 'econ_management',
  tourisme_hotel: 'econ_management',
};

/** Précisions par matière pour les métiers les plus techniques (les 10 matières v76.2 incluses). */
const SUBJECT_OVERRIDES: Record<string, { metiers?: FieldJob[]; cadres?: string[]; exemples?: string[] }> = {
  travail_social_intervention: {
    metiers: [
      {
        title: 'Travailleur social de district',
        mission: 'Évaluer les situations, co-construire un projet individuel et le faire vivre.',
        geste: 'Entretien d’écoute, diagnostic social écrit, orientation vers les droits ouverts.',
      },
      {
        title: 'Agent de protection communautaire',
        mission: 'Repérer les enfants en danger et alerter dans le délai.',
        geste: 'Recueillir la parole sans suggestion, écrire les faits, transmettre au service compétent.',
      },
    ],
    exemples: [
      'Projet individuel d’accompagnement signé avec une mère de trois enfants',
      'Signalement écrit d’un enfant présentant des bleus répétés',
    ],
  },
  maintenance_biomedicale: {
    metiers: [
      {
        title: 'Technicien biomédical d’hôpital de district',
        mission: 'Maintenir en service les dispositifs qui conditionnent la survie des patients.',
        geste: 'Contrôle électrique, étalonnage, fiche d’intervention, stock de pièces critiques.',
      },
    ],
    cadres: [
      'Norme CEI 60601 pour la sécurité des appareils électromédicaux',
      'Plan de maintenance du constructeur et registre des équipements',
    ],
  },
  securite_routiere_code: {
    metiers: [
      {
        title: 'Moniteur d’auto-école / agent de sécurité routière',
        mission: 'Faire appliquer la règle de circulation et protéger les usagers vulnérables.',
        geste: 'Expliquer la priorité, faire circuler, verbaliser avec discernement.',
      },
    ],
    exemples: [
      'Analyse d’un carrefour giratoire très fréquenté le matin',
      'Constat amiable après un accrochage sans blessé',
    ],
  },
  comptabilite_ong_projets: {
    metiers: [
      {
        title: 'Comptable de projet financé',
        mission: 'Justifier chaque franc dépensé devant le bailleur.',
        geste: 'Pièces justificatives, imputation par projet, rapport financier semestriel.',
      },
    ],
    cadres: [
      'SYSCOHADA révisé appliqué aux associations',
      'Règles d’éligibilité des bailleurs (UE, Banque mondiale, BAD)',
    ],
  },
  suivi_evaluation_projets: {
    metiers: [
      {
        title: 'Chargé de suivi-évaluation et redevabilité',
        mission: 'Prouver l’effet du projet et écouter les bénéficiaires.',
        geste: 'Indicateurs SMART, collecte KoBo, analyse, mécanisme de plaintes.',
      },
    ],
  },
  paie_protection_sociale: {
    metiers: [
      {
        title: 'Gestionnaire de paie',
        mission: 'Payer juste, à temps, et déclarer les cotisations.',
        geste: 'Calcul des cotisations, déclaration CNPS, archivage des bulletins.',
      },
    ],
    cadres: [
      'Code du travail national et conventions collectives',
      'Barèmes CNPS (prestations familiales, accidents du travail, retraite)',
    ],
  },
  cooperatives_mutuelles: {
    metiers: [
      {
        title: 'Gestionnaire de coopérative / mutuelle',
        mission: 'Garantir la transparence et l’équilibre du modèle collectif.',
        geste: 'Tenue de caisse, AG annuelle, contrôle interne, recouvrement.',
      },
    ],
  },
  protection_enfance: {
    metiers: [
      {
        title: 'Éducateur de protection de l’enfance',
        mission: 'Protéger l’enfant tout en travaillant avec sa famille quand c’est possible.',
        geste: 'Recueil de parole, évaluation, signalement, accompagnement éducatif.',
      },
    ],
    cadres: [
      'Convention internationale des droits de l’enfant (CDE)',
      'Code pénal et code de protection de l’enfance national',
    ],
  },
  forage_hydraulique: {
    metiers: [
      {
        title: 'Technicien forage et hydraulique villageoise',
        mission: 'Livrer de l’eau potable en quantité et en qualité, durablement.',
        geste: 'Étude géophysique, essai de pompage, formation du comité de gestion.',
      },
    ],
    cadres: [
      'Directives OMS sur la qualité de l’eau de boisson',
      'Normes de forage et de développement des ouvrages (DTU / guides nationaux)',
    ],
  },
  metre_devis_batiment: {
    metiers: [
      {
        title: 'Métreur / économiste de la construction',
        mission: 'Chiffrer juste pour éviter le dépassement et la malfaçon.',
        geste: 'Lecture de plans, métré, sous-détail de prix, décompte final.',
      },
    ],
    cadres: [
      'Normes de béton armé BAEL / Eurocode 2',
      'Bordereau des prix unitaires des marchés publics',
    ],
  },
  comptabilite: {
    cadres: ['SYSCOHADA révisé (plan de comptes et états financiers)'],
  },
  sante_publique: {
    cadres: ['Recommandations OMS et protocoles nationaux de santé publique'],
  },
  francais: {
    cadres: ['Normes typographiques françaises et référentiels d’examen'],
  },
  maths: {
    cadres: ['Programmes officiels de mathématiques et notation scientifique'],
  },
};

const LEVEL_MINUTES: Record<string, number> = {
  '6e': 15,
  '5e': 15,
  '4e': 18,
  '3e': 20,
  '2nde': 22,
  '1ere': 25,
  terminale: 28,
  l1: 30,
  l2: 30,
  l3: 32,
  master: 35,
};

const DIFFICULTY_BASE: Record<string, number> = {
  facile: 32,
  moyen: 56,
  difficile: 76,
};

const words = (text: string | undefined | null): number =>
  (text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((token) => token.length > 0).length;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const fr = (value: number, digits = 0): string =>
  value
    .toFixed(digits)
    .replace('.', ',')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export interface CourseFieldInput {
  course: Course;
  chapter?: Chapter;
  subject?: Subject;
  fiche?: Fiche;
  questions?: Question[];
  annales?: { id: string; year: number; examId: string }[];
  subjectAnnaleCount?: number;
  subjectChapterCount?: number;
  chapterIndexInSubject?: number;
}

/**
 * Compose les données de terrain d’un cours. Déterministe : les mêmes entrées
 * produisent exactement les mêmes données, sans réseau ni aléatoire.
 */
export function buildCourseFieldData(input: CourseFieldInput): CourseFieldData {
  const { course, chapter, subject, fiche, questions = [], annales = [] } = input;
  const family: DisciplineFamily =
    (subject && FAMILY_OVERRIDES[subject.id]) ||
    (subject && /^lang_/.test(subject.id) ? 'letters_langs' : classifyDisciplineFamily(subject));
  const profile = FAMILY_PROFILES[family];
  const override = subject ? SUBJECT_OVERRIDES[subject.id] : undefined;
  const levelMeta = chapter?.classLevel ? getClassLevelMeta(chapter.classLevel) : undefined;
  const levelLabel = levelMeta?.label ?? chapter?.classLevel ?? 'niveau non précisé';
  const levelKey = chapter?.classLevel ?? 'terminale';

  // ---- mesures calculées sur le cours réel --------------------------------
  const courseWords =
    course.sections.reduce(
      (total, section) => total + words(section.content) + words(section.keyTakeaway),
      0
    ) + words(course.title);
  const ficheWords = fiche
    ? words(fiche.resumeExpress) +
      words(fiche.notionsEssentielles.join(' ')) +
      words(fiche.definitions.map((item) => item.definition).join(' '))
    : 0;
  const sectionCount = course.sections.length;
  const formulaCount = course.sections.filter((section) => Boolean(section.formula)).length;
  const notions = sectionCount + formulaCount + (fiche ? 2 : 0);
  const densityPer100 = courseWords > 0 ? (notions / courseWords) * 100 : 0;

  const questionCount = questions.length;
  // 1,5 min par QCM + 2 min par section (exercices guidés) + 6 min de fiche.
  const trainingMinutes = Math.round(questionCount * 1.5 + sectionCount * 2 + (fiche ? 6 : 0));
  const readingMinutes = Math.max(
    4,
    Math.round(courseWords / 180) + Math.round(ficheWords / 200)
  );
  const masteryMinutes = readingMinutes + trainingMinutes + (LEVEL_MINUTES[levelKey] ?? 25);

  const annalesOfChapters = annales.length;
  const subjectAnnaleCount = input.subjectAnnaleCount ?? 0;
  const examFootprint =
    subjectAnnaleCount > 0 ? clamp(Math.round((annalesOfChapters / subjectAnnaleCount) * 100), 0, 100) : 0;

  const difficultyIndex = clamp(
    (DIFFICULTY_BASE[chapter?.difficulty ?? 'moyen'] ?? 56) +
      Math.round(densityPer100 * 4) +
      formulaCount * 3 +
      (chapter?.isPremium ? 4 : 0) +
      (levelKey === 'master' ? 6 : levelKey.startsWith('l') ? 4 : 0),
    10,
    100
  );

  const windowDays = difficultyIndex >= 75 ? [0, 1, 3, 7, 21] : difficultyIndex >= 55 ? [0, 1, 4, 10, 21] : [0, 2, 5, 12, 21];

  const positionLabel = input.chapterIndexInSubject
    ? `chapitre ${input.chapterIndexInSubject}/${input.subjectChapterCount ?? '?'}`
    : 'position non calculée';

  const mesures: FieldMeasure[] = [
    {
      label: 'Volume du cours',
      value: fr(courseWords),
      unit: 'mots',
      how: 'Somme des mots des sections, de la synthèse et du titre du cours (espaces normalisés).',
    },
    {
      label: 'Notions distinctes',
      value: fr(notions),
      unit: 'notions',
      how: 'Sections du cours + formules explicites + repères de la fiche.',
    },
    {
      label: 'Densité notionnelle',
      value: fr(densityPer100, 1),
      unit: 'notions / 100 mots',
      how: 'Notions divisées par le volume du cours, multipliées par 100.',
    },
    {
      label: 'Charge d’entraînement',
      value: fr(trainingMinutes),
      unit: 'minutes',
      how: '1,5 min par QCM + 2 min par section (exercices guidés) + 6 min de fiche.',
    },
    {
      label: 'Indice de difficulté composite',
      value: `${difficultyIndex}`,
      unit: '/ 100',
      how: 'Difficulté déclarée + densité + formules + niveau + caractère Premium.',
    },
    {
      label: 'Empreinte à l’examen',
      value: `${examFootprint}`,
      unit: '% des annales de la matière',
      how: `${annalesOfChapters} annale(s) citent ce chapitre sur ${subjectAnnaleCount || '—'} dans la matière.`,
    },
    {
      label: 'Fenêtre de révision optimale',
      value: windowDays.map((day) => (day === 0 ? 'J0' : `J+${day}`)).join(' → '),
      how: 'Intervalles espacés calibrés sur l’indice de difficulté composite.',
    },
    {
      label: 'Temps de maîtrise total',
      value: fr(masteryMinutes),
      unit: 'minutes',
      how: `Lecture ${readingMinutes} min + entraînement ${trainingMinutes} min + consolidation ${LEVEL_MINUTES[levelKey] ?? 25} min (${positionLabel}).`,
    },
  ];

  const seuils: FieldThreshold[] = [
    {
      critere: 'Restituer la règle sans support',
      seuil: `Énoncer les ${Math.min(notions, 6)} points clés en moins de 3 minutes, sans notes`,
      preuve: 'Enregistrement audio de 3 minutes comparé à la synthèse du cours.',
    },
    {
      critere: 'Traiter un cas type dans le temps imparti',
      seuil: `Résoudre un exercice de niveau ${levelLabel} en ${Math.max(10, Math.round(masteryMinutes / 3))} minutes`,
      preuve: 'Chronométrage réel et grille de barème du chapitre appliquée.',
    },
    {
      critere: 'Réussir les QCM du chapitre',
      seuil: `Score ≥ 80 % sur ${questionCount || 'les'} QCM, sans indice`,
      preuve: 'Résultat du QCM enregistré dans la progression.',
    },
    {
      critere: 'Transférer la notion à un cas voisin',
      seuil: 'Expliquer la notion à un pair et l’appliquer à un exemple différent du cours',
      preuve: 'Explication orale ou écrite corrigée par un pair ou un enseignant.',
    },
  ];

  const risques = profile.risques.map((risk) => ({ ...risk }));

  const entretien: FieldInterview[] = [
    {
      question: `En une minute : à quoi sert « ${course.title} » et à qui ?`,
      attendu: `Réponse structurée en trois temps : le problème traité, la règle ${profile.label.toLowerCase()} mobilisée, le destinataire du résultat (${(override?.metiers ?? profile.metiers)[0].title.toLowerCase()}).`,
    },
    {
      question: 'Quelle erreur commettent le plus souvent les candidats sur cette notion, et comment l’évitez-vous ?',
      attendu: `Citer le piège réel du chapitre, puis la procédure de contrôle qui l’écarte (${risques[0].prevention}).`,
    },
    {
      question: `Comment vérifieriez-vous, sur le terrain, que la notion a été correctement appliquée ?`,
      attendu: `Décrire la preuve observable : mesure, pièce justificative ou traçabilité attendue (${seuils[1].preuve}).`,
    },
  ];

  const calendrier: FieldScheduleEntry[] = windowDays.map((day, index) => {
    const charge = Math.max(5, Math.round(masteryMinutes / (index + 2)));
    const objectifs = [
      'Première lecture active et fiche personnelle',
      'Rappel actif sans notes',
      'Exercices d’application et QCM',
      'Cas de terrain et transfert',
      'Bilan de maîtrise et consolidation longue',
    ];
    return {
      jour: day,
      objectif: objectifs[index] ?? 'Révision espacée',
      charge: `${charge} min`,
    };
  });

  const metiers: FieldJob[] = [];
  for (const job of [...(override?.metiers ?? []), ...profile.metiers]) {
    if (metiers.length >= 3) break;
    if (!metiers.some((item) => item.title === job.title)) metiers.push(job);
  }
  const contexte: FieldContext = {
    zone: profile.contexte.zone,
    monnaie: profile.contexte.monnaie,
    cadres: Array.from(new Set([...(override?.cadres ?? []), ...profile.contexte.cadres])).slice(0, 4),
    exemples: Array.from(new Set([...(override?.exemples ?? []), ...profile.contexte.exemples])).slice(0, 4),
  };

  const totalDonnees =
    mesures.length +
    seuils.length +
    risques.length +
    entretien.length +
    calendrier.length +
    metiers.length +
    contexte.cadres.length +
    contexte.exemples.length;

  const exportTexte = [
    `DONNÉES DE TERRAIN — ${course.title}`,
    `Matière : ${subject?.name ?? course.subjectId} · Niveau : ${levelLabel} · Domaine : ${profile.label}`,
    '',
    'MESURES',
    ...mesures.map((measure) => `- ${measure.label} : ${measure.value}${measure.unit ? ` ${measure.unit}` : ''} (${measure.how})`),
    '',
    'MÉTIERS',
    ...metiers.map((job) => `- ${job.title} : ${job.mission} — geste : ${job.geste}`),
    '',
    'CONTEXTE',
    `- Zone : ${contexte.zone} · Monnaie : ${contexte.monnaie}`,
    ...contexte.cadres.map((cadre) => `- Cadre : ${cadre}`),
    ...contexte.exemples.map((exemple) => `- Exemple : ${exemple}`),
    '',
    'SEUILS DE MAÎTRISE',
    ...seuils.map((seuil) => `- ${seuil.critere} : ${seuil.seuil} (preuve : ${seuil.preuve})`),
    '',
    'RISQUES',
    ...risques.map((risk) => `- ${risk.risque} → ${risk.consequence} ; prévention : ${risk.prevention}`),
    '',
    'ENTRETIEN',
    ...entretien.map((item) => `Q : ${item.question}\n  Réponse attendue : ${item.attendu}`),
    '',
    'CALENDRIER',
    ...calendrier.map((entry) => `- ${entry.jour === 0 ? 'J0' : `J+${entry.jour}`} : ${entry.objectif} (${entry.charge})`),
  ].join('\n');

  return {
    version: '76.3',
    family,
    familyLabel: profile.label,
    levelLabel,
    mesures,
    metiers,
    contexte,
    seuils,
    risques,
    entretien,
    calendrier,
    totalDonnees,
    exportTexte,
  };
}
