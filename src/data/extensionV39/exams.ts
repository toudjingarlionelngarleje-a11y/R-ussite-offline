import { Annale, ExamTrack, Question } from '../../types';

/**
 * v39.0 — Treize nouveaux parcours d’examen pour atteindre 100 examens.
 * Aucune matière n’est créée : chaque parcours réunit six matières existantes
 * et reçoit quatre annales (2023-2026) assemblées sur les questions réelles.
 */
export const V39_EXAMS: ExamTrack[] = [
  {
    id: 'concours-gendarmerie-opj',
    name: 'Concours Gendarmerie & Officiers de Police Judiciaire',
    shortName: 'Gendarmerie & OPJ',
    category: 'Concours sécurité & défense',
    description:
      'Criminologie et police scientifique, procédure pénale, maintien de l’ordre et gestion de crise, sûreté des sites, tests psychotechniques et instruction civique.',
    level: 'Bac / Licence',
    subjectIds: [
      'criminologie_securite',
      'droit_penal_proc',
      'gestion_crises',
      'securite_privee',
      'psychotechnique',
      'educ_civique',
    ],
    badgeColor: '#312E81',
  },
  {
    id: 'certif-secretariat-medical',
    name: 'Certification Secrétariat Médical & Accueil des Patients',
    shortName: 'Secrétariat médical',
    category: 'Certification santé & administratif',
    description:
      'Bureautique et gestion du dossier patient, protocoles de soins, sémiologie et urgences, rédaction administrative, communication écrite et psychologie de l’accueil.',
    level: 'Bac / Bac+2',
    subjectIds: [
      'bureautique_secretariat',
      'soins_infirmiers',
      'medecine_clinique',
      'methodo_redaction',
      'francais',
      'psychologie_cog',
    ],
    badgeColor: '#831843',
  },
  {
    id: 'certif-inspection-travail-paie',
    name: 'Certification Inspection du Travail, Paie & Relations Sociales',
    shortName: 'Inspection & Paie',
    category: 'Certification droit social',
    description:
      'Droit du travail et inspection, ressources humaines, obligations contractuelles, paie et comptabilité, rédaction des procès-verbaux et déontologie publique.',
    level: 'Licence / Master',
    subjectIds: [
      'inspection_travail',
      'grh_travail',
      'droit_civil_obligations',
      'comptabilite',
      'methodo_redaction',
      'ethique_gouvernance',
    ],
    badgeColor: '#14532D',
  },
  {
    id: 'certif-suivi-evaluation-projets',
    name: 'Certification Suivi-Évaluation de Projets & Programmes',
    shortName: 'Suivi-évaluation',
    category: 'Certification gestion de projets',
    description:
      'Cadrage et pilotage de projet, indicateurs démographiques, économie du développement, statistiques appliquées, gestion de crise et rédaction des rapports bailleurs.',
    level: 'Licence / Master',
    subjectIds: [
      'gestion_projet',
      'demographie',
      'economie_developpement',
      'statistiques',
      'gestion_crises',
      'methodo_redaction',
    ],
    badgeColor: '#7F1D1D',
  },
  {
    id: 'certif-wash-humanitaire',
    name: 'Certification Eau, Hygiène & Assainissement (WASH Humanitaire)',
    shortName: 'WASH humanitaire',
    category: 'Certification environnement & humanitaire',
    description:
      'Hydrologie et eau potable, santé publique en situation d’urgence, coordination humanitaire, adaptation climatique, ouvrages d’assainissement et normes QHSE.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'hydrologie_eau_climat',
      'sante_publique',
      'gestion_crises',
      'climat_adaptation',
      'genie_civil_btp',
      'qualite_hse_iso',
    ],
    badgeColor: '#1E293B',
  },
  {
    id: 'certif-journalisme-donnees',
    name: 'Certification Journalisme de Données & Fact-Checking',
    shortName: 'Journalisme de données',
    category: 'Certification médias & numérique',
    description:
      'Enquête et éthique journalistique, analyse de données et IA, requêtes SQL sur bases publiques, visualisation et infographie, droit du numérique et déontologie.',
    level: 'Licence / Master',
    subjectIds: [
      'journalisme_comm',
      'data_ia',
      'bases_donnees_bigdata',
      'design_ux_infographie',
      'droit_numerique',
      'ethique_gouvernance',
    ],
    badgeColor: '#365314',
  },
  {
    id: 'certif-entrepreneuriat-agricole',
    name: 'Certification Entrepreneuriat Agricole & Coopératives',
    shortName: 'Entrepreneuriat agricole',
    category: 'Certification agro-entrepreneuriat',
    description:
      'Économie des filières, agronomie et sols, montage de projet, création d’entreprise, gestion financière personnelle et approvisionnement des coopératives.',
    level: 'Bac / Bac+2',
    subjectIds: [
      'economie_agricole_filieres',
      'agronomie_env',
      'gestion_projet',
      'entrepreneuriat',
      'education_financiere',
      'achats_approvisionnement',
    ],
    badgeColor: '#713F12',
  },
  {
    id: 'concours-enstp-travaux-publics',
    name: 'Concours ENSTP — Travaux Publics & Infrastructures',
    shortName: 'ENSTP Travaux publics',
    category: 'Grandes écoles d’ingénierie',
    description:
      'Génie civil et résistance des matériaux, géologie et matériaux de carrière, topographie et SIG, sciences de l’ingénieur, mathématiques et conduite de chantier.',
    level: 'Bac C/D/E / Licence',
    subjectIds: [
      'genie_civil_btp',
      'geologie_mines',
      'urbanisme_sig',
      'sciences_ingenieur',
      'maths',
      'gestion_projet',
    ],
    badgeColor: '#134E4A',
  },
  {
    id: 'concours-ensp-sante-publique',
    name: 'Concours ENSP — Santé Publique & Épidémiologie',
    shortName: 'ENSP Santé publique',
    category: 'Concours santé publique',
    description:
      'Épidémiologie et surveillance, biostatistiques, économie de la santé, démographie sanitaire, microbiologie médicale et éthique des politiques de santé.',
    level: 'Licence / Master',
    subjectIds: [
      'sante_publique',
      'statistiques',
      'economie_sante',
      'demographie',
      'microbiologie_biomed',
      'ethique_gouvernance',
    ],
    badgeColor: '#4C1D95',
  },
  {
    id: 'concours-injs-sport-animation',
    name: 'Concours INJS — Jeunesse, Sport & Animation',
    shortName: 'INJS Sport & animation',
    category: 'Concours jeunesse & sport',
    description:
      'Sciences du sport et motricité, athlétisme et préparation physique, gestion d’un club et événementiel, psychologie de la motivation, éducation civique et football.',
    level: 'Bac / Licence STAPS',
    subjectIds: [
      'eps_sciences_sport',
      'athletisme_preparation',
      'gestion_club_sportif',
      'psychologie_cog',
      'educ_civique',
      'football_entrainement',
    ],
    badgeColor: '#064E3B',
  },
  {
    id: 'certif-froid-genie-climatique',
    name: 'Certification Froid Industriel & Génie Climatique',
    shortName: 'Froid & climatisation',
    category: 'Certification énergie & froid',
    description:
      'Thermodynamique et machines frigorifiques, électricité et automatismes, énergies renouvelables, normes QHSE, métrologie des installations et hydraulique des réseaux.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'thermodynamique_froid',
      'electronique_electrotech',
      'energies_renouv',
      'qualite_hse_iso',
      'metrologie_instrumentation',
      'mecanique_fluides_pompes',
    ],
    badgeColor: '#0C4A6E',
  },
  {
    id: 'certif-peche-aquaculture-durable',
    name: 'Certification Pêche, Aquaculture & Économie Bleue',
    shortName: 'Pêche & aquaculture',
    category: 'Certification économie bleue',
    description:
      'Halieutique et pisciculture, océanographie et milieux marins, conservation de la biodiversité, économie circulaire, chaîne logistique du poisson et qualité sanitaire.',
    level: 'Bac / Bac+2',
    subjectIds: [
      'peche_aquaculture',
      'oceanographie_sciences_marines',
      'foresterie_biodiversite',
      'economie_circulaire',
      'logistique_ci',
      'qualite_hse_iso',
    ],
    badgeColor: '#581C87',
  },
  {
    id: 'certif-patrimoine-assurance',
    name: 'Certification Gestion de Patrimoine & Assurance (Code CIMA)',
    shortName: 'Patrimoine & assurance',
    category: 'Certification finance & assurance',
    description:
      'Droit et technique des assurances CIMA, banque et marchés, fiscalité des placements, comptabilité, audit interne et environnement économique du patrimoine.',
    level: 'Licence / Master',
    subjectIds: [
      'droit_assurances_cima',
      'finance_marches_banque',
      'droit_fiscal_douanes',
      'comptabilite',
      'audit_controle_interne',
      'economie',
    ],
    badgeColor: '#701A75',
  },
];

/** Rattachement réciproque des treize nouveaux parcours aux matières existantes. */
export const V39_EXAM_LINKS: Record<string, string[]> = V39_EXAMS.reduce(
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

const SESSIONS: Array<{ year: number; session: string; difficulty: Annale['difficulty']; duration: number }> = [
  { year: 2026, session: 'Session principale', difficulty: 'difficile', duration: 180 },
  { year: 2025, session: 'Session de rattrapage', difficulty: 'moyen', duration: 150 },
  { year: 2024, session: 'Session principale', difficulty: 'moyen', duration: 150 },
  { year: 2023, session: 'Session unique', difficulty: 'facile', duration: 120 },
];

const QUESTIONS_PER_PAPER = 12;

/**
 * Construit 52 annales inédites (13 parcours × 4 sessions) à partir des
 * questions déjà présentes. Chaque épreuve couvre plusieurs matières du
 * parcours et reste ancrée sur la matière la plus représentée.
 */
export function buildAnnalesV39(questions: Question[]): Annale[] {
  const bySubject = new Map<string, Question[]>();
  questions.forEach((q) => {
    if (!q.chapterId) return;
    const bucket = bySubject.get(q.subjectId);
    if (bucket) bucket.push(q);
    else bySubject.set(q.subjectId, [q]);
  });

  const annales: Annale[] = [];
  V39_EXAMS.forEach((exam, examIndex) => {
    const pool: Question[] = [];
    exam.subjectIds.forEach((subjectId) => {
      pool.push(...(bySubject.get(subjectId) ?? []));
    });
    if (pool.length === 0) return;
    SESSIONS.forEach((cfg, sessionIndex) => {
      const picked: Question[] = [];
      const step = Math.max(1, Math.floor(pool.length / QUESTIONS_PER_PAPER));
      for (let i = 0; i < QUESTIONS_PER_PAPER; i += 1) {
        const start = (examIndex * 13 + sessionIndex * 41 + i * step) % pool.length;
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
      const anchorSubjectId = Array.from(weights.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      annales.push({
        id: `annale-v39-${exam.id}-${cfg.year}`,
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
