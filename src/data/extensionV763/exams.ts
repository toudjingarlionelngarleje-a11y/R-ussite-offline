import { Annale, ExamTrack, Question } from '../../types';

/**
 * v76.3 — Quinze nouveaux parcours d’examen (100 → 115).
 *
 * Aucune matière n’est créée : chaque parcours réunit six matières déjà
 * présentes, en croisant les métiers historiques et les dix matières
 * professionnelles créées en v76.2 (travail social, protection de l’enfance,
 * maintenance biomédicale, code de la route, comptabilité des ONG,
 * suivi-évaluation, paie et CNPS, coopératives, forage, métré).
 */
export const V763_EXAMS: ExamTrack[] = [
  {
    id: 'concours-travail-social-communaute',
    name: 'Concours Travail Social & Développement Communautaire',
    shortName: 'Travail social',
    category: 'Concours social & développement',
    description:
      'Intervention sociale et diagnostic de terrain, protection de l’enfance, gestion humanitaire de crise, démographie des populations vulnérables, sociologie des communautés et rédaction des rapports sociaux.',
    level: 'Bac / Licence',
    subjectIds: [
      'travail_social_intervention',
      'protection_enfance',
      'gestion_crises',
      'demographie',
      'sociologie_anthropo',
      'methodo_redaction',
    ],
    badgeColor: '#0F766E',
  },
  {
    id: 'certif-protection-enfance-droits',
    name: 'Certification Protection de l’Enfance & Droits de l’Enfant',
    shortName: 'Droits de l’enfant',
    category: 'Certification sociale & juridique',
    description:
      'Cadre juridique de la protection, droit de la famille et des successions, recueil de la parole de l’enfant, psychologie du développement, institution civique et écrits professionnels du dossier social.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'protection_enfance',
      'travail_social_intervention',
      'droit_famille_successions',
      'psychologie_cog',
      'educ_civique',
      'methodo_redaction',
    ],
    badgeColor: '#BE185D',
  },
  {
    id: 'certif-maintenance-biomedicale',
    name: 'Certification Maintenance Biomédicale Hospitalière',
    shortName: 'Maintenance biomédicale',
    category: 'Certification santé & technique',
    description:
      'Sécurité et métrologie des dispositifs médicaux, électronique et électrotechnique de mesure, soins infirmiers et gestes associés, imagerie médicale, démarche qualité QHSE et traçabilité des interventions.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'maintenance_biomedicale',
      'metrologie_instrumentation',
      'electronique_electrotech',
      'soins_infirmiers',
      'imagerie_medicale',
      'qualite_hse_iso',
    ],
    badgeColor: '#0891B2',
  },
  {
    id: 'concours-securite-routiere-transports',
    name: 'Concours Sécurité Routière & Régulation des Transports',
    shortName: 'Sécurité routière',
    category: 'Concours sécurité & mobilité',
    description:
      'Code de la route et priorités, mobilité urbaine et partage de la voirie, procédure pénale routière, sûreté des personnes et des sites, gestion de crise sur accident et tests psychotechniques.',
    level: 'Bac',
    subjectIds: [
      'securite_routiere_code',
      'mobilite_urbaine',
      'droit_penal_proc',
      'securite_privee',
      'gestion_crises',
      'psychotechnique',
    ],
    badgeColor: '#DC2626',
  },
  {
    id: 'certif-comptabilite-ong-subventions',
    name: 'Certification Comptabilité des ONG & Gestion des Subventions',
    shortName: 'Compta ONG',
    category: 'Certification gestion & finance',
    description:
      'Comptabilité de projet et pièces justificatives, comptabilité générale, audit et contrôle interne, cycle de projet bailleur, droit OHADA des associations et rédaction des rapports financiers.',
    level: 'Licence / Master',
    subjectIds: [
      'comptabilite_ong_projets',
      'comptabilite',
      'audit_controle_interne',
      'gestion_projet',
      'droit_ohada',
      'methodo_redaction',
    ],
    badgeColor: '#7C3AED',
  },
  {
    id: 'certif-suivi-evaluation-redevabilite',
    name: 'Certification Suivi-Évaluation & Redevabilité Bailleurs',
    shortName: 'Suivi-évaluation',
    category: 'Certification gestion de projets',
    description:
      'Cadre logique et indicateurs, statistiques appliquées et sondages, économétrie et prévision, pilotage de projet, économie du développement et démographie pour la mesure d’impact.',
    level: 'Licence / Master',
    subjectIds: [
      'suivi_evaluation_projets',
      'statistiques',
      'econometrie_prevision',
      'gestion_projet',
      'economie_developpement',
      'demographie',
    ],
    badgeColor: '#0D9488',
  },
  {
    id: 'concours-paie-cnps',
    name: 'Concours Paie, CNPS & Protection Sociale',
    shortName: 'Paie & CNPS',
    category: 'Concours droit social',
    description:
      'Bulletins de paie et cotisations, inspection du travail, GRH et relations sociales, obligations contractuelles, comptabilité des charges de personnel et déontologie de l’agent public.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'paie_protection_sociale',
      'inspection_travail',
      'grh_travail',
      'droit_civil_obligations',
      'comptabilite',
      'ethique_gouvernance',
    ],
    badgeColor: '#B45309',
  },
  {
    id: 'certif-cooperatives-mutuelles',
    name: 'Certification Coopératives & Mutuelles de Santé',
    shortName: 'Coopératives',
    category: 'Certification économie sociale',
    description:
      'Gouvernance coopérative et parts sociales, économie des filières agricoles, création d’entreprise collective, comptabilité de caisse, droit OHADA des sociétés et financement mutualiste.',
    level: 'Bac / Licence',
    subjectIds: [
      'cooperatives_mutuelles',
      'economie_agricole_filieres',
      'entrepreneuriat',
      'comptabilite',
      'droit_ohada',
      'finance_marches_banque',
    ],
    badgeColor: '#15803D',
  },
  {
    id: 'concours-forage-hydraulique-villageoise',
    name: 'Concours Forage & Hydraulique Villageoise',
    shortName: 'Forage & hydraulique',
    category: 'Concours eau & infrastructures',
    description:
      'Hydrogéologie et implantation de forage, hydrologie et climat, mécanique des fluides et pompes, énergies renouvelables pour le pompage solaire, qualité HSE et gestion communautaire de l’ouvrage.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'forage_hydraulique',
      'hydrologie_eau_climat',
      'mecanique_fluides_pompes',
      'energies_renouv',
      'qualite_hse_iso',
      'gestion_projet',
    ],
    badgeColor: '#0369A1',
  },
  {
    id: 'certif-metre-economie-construction',
    name: 'Certification Métré & Économie de la Construction',
    shortName: 'Métré & devis',
    category: 'Certification bâtiment',
    description:
      'Métré et devis quantitatifs, génie civil et résistance des matériaux, lecture architecturale, plomberie et lots techniques, électricité du bâtiment et suivi budgétaire de chantier.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'metre_devis_batiment',
      'genie_civil_btp',
      'architecture_design',
      'plomberie_sanitaire',
      'electronique_electrotech',
      'controle_gestion_budget',
    ],
    badgeColor: '#475569',
  },
  {
    id: 'concours-douanes-transit-cemac',
    name: 'Concours Douanes, Transit & Commerce CEMAC',
    shortName: 'Douanes & transit',
    category: 'Concours commerce & fiscalité',
    description:
      'Fiscalité douanière et tarif extérieur commun, transit et commerce maritime, droit OHADA des contrats, relations internationales, logistique internationale et comptabilité des opérations d’import-export.',
    level: 'Bac / Licence',
    subjectIds: [
      'droit_fiscal_douanes',
      'commerce_maritime',
      'droit_ohada',
      'relations_inter',
      'logistique_ci',
      'comptabilite',
    ],
    badgeColor: '#1E3A8A',
  },
  {
    id: 'certif-logistique-chaine-approvisionnement',
    name: 'Certification Logistique & Chaîne d’Approvisionnement',
    shortName: 'Logistique & achats',
    category: 'Certification supply chain',
    description:
      'Logistique internationale et douane, achats et approvisionnement, transport ferroviaire, mobilité urbaine et derniers kilomètres, contrôle budgétaire des stocks et qualité QHSE des entrepôts.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'logistique_ci',
      'achats_approvisionnement',
      'transport_ferroviaire',
      'mobilite_urbaine',
      'controle_gestion_budget',
      'qualite_hse_iso',
    ],
    badgeColor: '#92400E',
  },
  {
    id: 'concours-sante-communautaire-epidemiologie',
    name: 'Concours Santé Communautaire & Épidémiologie de Terrain',
    shortName: 'Santé communautaire',
    category: 'Concours santé publique',
    description:
      'Santé publique et épidémiologie, soins infirmiers communautaires, santé materno-infantile, nutrition et HACCP, microbiologie biomédicale et démographie pour l’analyse des populations.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'sante_publique',
      'soins_infirmiers',
      'obstetrique_pediatrie',
      'nutrition_sante',
      'microbiologie_biomed',
      'demographie',
    ],
    badgeColor: '#065F46',
  },
  {
    id: 'certif-energies-renouvelables-solaire',
    name: 'Certification Énergies Renouvelables & Solaire Hors Réseau',
    shortName: 'Solaire hors réseau',
    category: 'Certification énergie',
    description:
      'Systèmes photovoltaïques et électrotechnique, thermodynamique et froid, climat et adaptation, hydrologie et ressources en eau, conduite de projet et sécurité des installations.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'energies_renouv',
      'electronique_electrotech',
      'thermodynamique_froid',
      'climat_adaptation',
      'hydrologie_eau_climat',
      'gestion_projet',
    ],
    badgeColor: '#CA8A04',
  },
  {
    id: 'concours-enseignement-pedagogie',
    name: 'Concours Enseignement, Pédagogie & Didactique',
    shortName: 'Enseignement',
    category: 'Concours éducation',
    description:
      'Pédagogie et évaluation des apprentissages, didactique du français langue étrangère, psychologie cognitive de l’élève, méthodes de travail et orientation, maîtrise de la langue et école inclusive.',
    level: 'Bac / Licence',
    subjectIds: [
      'pedagogie',
      'fle_didactique',
      'psychologie_cog',
      'methodes_travail',
      'francais',
      'inclusion_handicap',
    ],
    badgeColor: '#6D28D9',
  },
];

/** Index inverse matière → parcours v76.3 (fusionné dans `examIds` des matières). */
export const V763_EXAM_LINKS: Record<string, string[]> = V763_EXAMS.reduce(
  (links, exam) => {
    exam.subjectIds.forEach((subjectId) => {
      const list = links[subjectId] ?? [];
      if (!list.includes(exam.id)) list.push(exam.id);
      links[subjectId] = list;
    });
    return links;
  },
  {} as Record<string, string[]>
);

const SESSIONS_V763: Array<{
  year: number;
  session: string;
  difficulty: Annale['difficulty'];
  duration: number;
}> = [
  { year: 2026, session: 'Session principale', difficulty: 'difficile', duration: 180 },
  { year: 2025, session: 'Session de rattrapage', difficulty: 'moyen', duration: 150 },
  { year: 2024, session: 'Session principale', difficulty: 'moyen', duration: 150 },
  { year: 2023, session: 'Session unique', difficulty: 'facile', duration: 120 },
];

const QUESTIONS_PER_PAPER_V763 = 12;

/**
 * Construit 60 annales inédites (15 parcours × 4 sessions) à partir des
 * questions déjà présentes. Chaque épreuve couvre plusieurs matières du
 * parcours et reste ancrée sur la matière la plus représentée.
 */
export function buildAnnalesV763(questions: Question[]): Annale[] {
  const bySubject = new Map<string, Question[]>();
  questions.forEach((q) => {
    if (!q.chapterId) return;
    const bucket = bySubject.get(q.subjectId);
    if (bucket) bucket.push(q);
    else bySubject.set(q.subjectId, [q]);
  });

  const annales: Annale[] = [];
  V763_EXAMS.forEach((exam, examIndex) => {
    const pool: Question[] = [];
    exam.subjectIds.forEach((subjectId) => {
      pool.push(...(bySubject.get(subjectId) ?? []));
    });
    if (pool.length === 0) return;
    SESSIONS_V763.forEach((cfg, sessionIndex) => {
      const picked: Question[] = [];
      const step = Math.max(1, Math.floor(pool.length / QUESTIONS_PER_PAPER_V763));
      for (let i = 0; i < QUESTIONS_PER_PAPER_V763; i += 1) {
        const start = (examIndex * 17 + sessionIndex * 43 + i * step) % pool.length;
        let candidate = pool[start];
        let guard = 0;
        while (picked.some((p) => p.id === candidate.id) && guard < pool.length) {
          candidate = pool[(start + guard + 1) % pool.length];
          guard += 1;
        }
        picked.push(candidate);
      }
      const chapterIds = Array.from(new Set(picked.map((q) => q.chapterId).filter(Boolean)));
      const points = (20 / picked.length).toFixed(1).replace('.0', '');
      const weights = new Map<string, number>();
      picked.forEach((q) => weights.set(q.subjectId, (weights.get(q.subjectId) ?? 0) + 1));
      const anchorSubjectId = Array.from(weights.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
      )[0][0];
      annales.push({
        id: `annale-v763-${exam.id}-${cfg.year}`,
        title: `${exam.shortName} — Épreuve ${cfg.year} (${cfg.session})`,
        examId: exam.id,
        subjectId: anchorSubjectId,
        chapterIds,
        year: cfg.year,
        difficulty: cfg.difficulty,
        durationMinutes: cfg.duration,
        questionIds: picked.map((q) => q.id),
        examType: exam.shortName,
        language: 'Français',
        responseFormat: cfg.duration >= 180 ? 'Étude de cas' : 'QCM & Problèmes',
        sizeKb: 30,
        shareable: true,
        countryOrZone: 'Afrique francophone / CEMAC-UEMOA',
        instructions: `Traitez les ${picked.length} questions en ${cfg.duration} minutes. Justifiez chaque réponse et gérez votre temps : ${points} point(s) par question.`,
        bareme: `20 points (${points} pt par question ; aucune pénalité en entraînement, −0,25 pt optionnel en simulation concours).`,
      });
    });
  });
  return annales;
}
