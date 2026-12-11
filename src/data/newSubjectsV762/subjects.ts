import { Subject } from '../../types';

/**
 * v76.2 — Dix nouvelles matières professionnelles : le catalogue passe de
 * 240 à 250 matières. Chacune reçoit 12 modules dédiés × 10 étapes, soit
 * 120 chapitres rédigés pour elle, puis rejoint les 520 chapitres du
 * catalogue par la vague de complétude (déficit calculé matière par matière).
 */
export const NEW_SUBJECTS_V762: Subject[] = [
  {
    id: 'travail_social_intervention',
    name: 'Travail social & intervention sociale',
    shortName: 'Travail social',
    examIds: ['certif-wash-humanitaire', 'concours-ensp-sante-publique', 'certif-pro'],
    classLevels: ['3e', '2nde', '1ere', 'terminale', 'l1', 'l2', 'l3'],
    color: '#0F766E',
    icon: 'Users',
    description:
      '120 chapitres : posture et secret professionnel, écoute active, diagnostic social, droits sociaux et démarches, protection de l’enfance, familles vulnérables, addictions, handicap et inclusion, précarité alimentaire, projet individuel d’accompagnement, partenariats ONG et écrits professionnels.',
    sizeKb: 330,
  },
  {
    id: 'maintenance_biomedicale',
    name: 'Maintenance biomédicale & équipements hospitaliers',
    shortName: 'Maintenance biomédicale',
    examIds: ['concours-paramedical', 'certif-maintenance-industrielle', 'bts-genie-electrique'],
    classLevels: ['terminale', 'l1', 'l2', 'l3', 'master'],
    color: '#0891B2',
    icon: 'Activity',
    description:
      '120 chapitres : sécurité électrique des dispositifs médicaux, métrologie et étalonnage, maintenance préventive, moniteurs multiparamétriques, autoclaves, pompes à perfusion, radiologie et radioprotection, fluides médicaux, analyseurs de laboratoire, stocks de pièces, contrats et traçabilité.',
    sizeKb: 340,
  },
  {
    id: 'securite_routiere_code',
    name: 'Sécurité routière & code de la route',
    shortName: 'Code de la route',
    examIds: ['concours-gendarmerie-opj', 'concours-police-douanes', 'certif-pro'],
    classLevels: ['3e', '2nde', '1ere', 'terminale'],
    color: '#DC2626',
    icon: 'ShieldCheck',
    description:
      '120 chapitres : signalisation et priorités, vitesse et distances, alcool et fatigue, deux-roues et casque, transport de personnes, poids lourds, giratoires, dépassements, stationnement, secours aux victimes, constat amiable et sanctions CEMAC.',
    sizeKb: 320,
  },
  {
    id: 'comptabilite_ong_projets',
    name: 'Comptabilité & finance des ONG et projets',
    shortName: 'Compta ONG',
    examIds: ['certif-suivi-evaluation-projets', 'concours-audit-expertise-comptable', 'certif-pro'],
    classLevels: ['terminale', 'l1', 'l2', 'l3', 'master'],
    color: '#7C3AED',
    icon: 'Calculator',
    description:
      '120 chapitres : cadre SYSCOHADA des ONG, budget et trésorerie de projet, accords de subvention, pièces justificatives, dons et subventions, dépenses éligibles, rapprochements, avances à justifier, contrôle interne, achats bailleurs et rapports financiers.',
    sizeKb: 335,
  },
  {
    id: 'suivi_evaluation_projets',
    name: 'Suivi-évaluation & performance des projets',
    shortName: 'Suivi-évaluation',
    examIds: ['certif-suivi-evaluation-projets', 'concours-ena-territorial', 'certif-pro'],
    classLevels: ['l1', 'l2', 'l3', 'master'],
    color: '#0D9488',
    icon: 'ClipboardCheck',
    description:
      '120 chapitres : cadre logique, théorie du changement, indicateurs SMART, collecte terrain, échantillonnage, KoBo et tablettes, tableaux de bord, évaluations à mi-parcours et finale, redevabilité, gestion adaptative et capitalisation.',
    sizeKb: 330,
  },
  {
    id: 'paie_protection_sociale',
    name: 'Paie & protection sociale (CNPS)',
    shortName: 'Paie & CNPS',
    examIds: ['certif-inspection-travail-paie', 'certif-supply-rh', 'concours-admin'],
    classLevels: ['terminale', 'l1', 'l2', 'l3'],
    color: '#B45309',
    icon: 'Wallet',
    description:
      '120 chapitres : bulletin de paie et cotisations, déclarations d’embauche, SMIG et conventions, heures supplémentaires, congés, maladies et accidents du travail, CNPS et retraite, licenciement, contentieux et audit de paie.',
    sizeKb: 330,
  },
  {
    id: 'cooperatives_mutuelles',
    name: 'Gestion des coopératives & mutuelles',
    shortName: 'Coopératives',
    examIds: ['certif-entrepreneuriat-agricole', 'certif-fintech-microfinance', 'certif-pro'],
    classLevels: ['2nde', '1ere', 'terminale', 'l1', 'l2'],
    color: '#15803D',
    icon: 'Handshake',
    description:
      '120 chapitres : statuts et gouvernance, assemblée générale, parts sociales, épargne et crédit interne, caisse et comptabilité coopérative, achats groupés, commercialisation, mutuelle de santé, prévention des impayés, audit interne et fédérations.',
    sizeKb: 325,
  },
  {
    id: 'protection_enfance',
    name: 'Protection de l’enfance & droits de l’enfant',
    shortName: 'Protection de l’enfance',
    examIds: ['certif-education-inclusive', 'certif-wash-humanitaire', 'concours-ensp-sante-publique'],
    classLevels: ['2nde', '1ere', 'terminale', 'l1', 'l2', 'l3'],
    color: '#DB2777',
    icon: 'Baby',
    description:
      '120 chapitres : cadre juridique de la CDE, repérage de la maltraitance, recueil de la parole, signalement, travail avec les familles, placement, enfants des rues, travail des enfants, violences basées sur le genre, enfants en conflit avec la loi et réunification.',
    sizeKb: 330,
  },
  {
    id: 'forage_hydraulique',
    name: 'Forage & maintenance des ouvrages hydrauliques',
    shortName: 'Forage & hydraulique',
    examIds: ['certif-wash-humanitaire', 'concours-eaux-forets-environnement', 'concours-enstp-travaux-publics'],
    classLevels: ['terminale', 'l1', 'l2', 'l3'],
    color: '#0369A1',
    icon: 'Droplets',
    description:
      '120 chapitres : hydrogéologie, implantation et forage rotatif, tubage et massif filtrant, essais de pompage, pompes manuelles India Mark II, pompes solaires, château d’eau, qualité de l’eau, diagnostic de panne, comité de gestion et maintenance préventive.',
    sizeKb: 340,
  },
  {
    id: 'metre_devis_batiment',
    name: 'Métré, devis & économie de la construction',
    shortName: 'Métré & devis',
    examIds: ['concours-enstp-travaux-publics', 'concours-genie-civil', 'concours-energie-btp'],
    classLevels: ['terminale', 'l1', 'l2', 'l3'],
    color: '#475569',
    icon: 'Ruler',
    description:
      '120 chapitres : lecture de plans, terrassements, béton et coffrages, maçonnerie, enduits, charpente, menuiserie, lots techniques, bordereau et prix unitaires, sous-détail de prix, planning de chantier et décompte final.',
    sizeKb: 335,
  },
];
