import { Annale, ExamTrack, Question } from '../../types';

/**
 * v38.0 — Dix nouveaux parcours d’examen, sans recouvrement avec les 87 déjà
 * servis : greffes judiciaires, trésor et dette publique, éducation inclusive,
 * patrimoine et musées, agroalimentaire, foncier-immobilier, santé mentale,
 * transport ferroviaire, langues régionales appliquées au commerce et
 * maintenance industrielle.
 */
export const V38_EXAMS: ExamTrack[] = [
  {
    id: 'concours-greffe-judiciaire',
    name: 'Concours Greffes, Secrétariat Judiciaire & Voies d’Exécution',
    shortName: 'Greffes & Exécution',
    category: 'Concours juridiques & judiciaires',
    description:
      'Procédure civile et saisies, procédure pénale, famille et successions, obligations, administration pénitentiaire et rédaction des actes judiciaires.',
    level: 'Bac+2 / Licence / Master',
    subjectIds: [
      'procedure_civile_execution',
      'droit_penal_proc',
      'droit_famille_successions',
      'droit_civil_obligations',
      'administration_penitentiaire',
      'methodo_redaction',
    ],
    badgeColor: '#7C2D12',
  },
  {
    id: 'concours-tresor-dette-publique',
    name: 'Concours Trésor Public, Dette & Contrôle Budgétaire',
    shortName: 'Trésor & Dette',
    category: 'Concours économiques & financiers',
    description:
      'Comptabilité publique et budget de l’État, finances publiques, contrôle de gestion, comptabilité SYSCOHADA, audit interne et économie générale.',
    level: 'Licence / Master',
    subjectIds: [
      'comptabilite_publique',
      'finances_publiques',
      'controle_gestion_budget',
      'comptabilite',
      'audit_controle_interne',
      'economie',
    ],
    badgeColor: '#115E59',
  },
  {
    id: 'certif-education-inclusive',
    name: 'Certification Éducation Inclusive & Accessibilité Scolaire',
    shortName: 'Éducation inclusive',
    category: 'Certification éducation',
    description:
      'Adaptations pédagogiques et langue des signes, évaluation par compétences, psychologie des apprentissages, troubles du langage, méthodes de travail et didactique du français.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'inclusion_handicap',
      'pedagogie',
      'psychologie_cog',
      'orthophonie_langage',
      'methodes_travail',
      'fle_didactique',
    ],
    badgeColor: '#7E22CE',
  },
  {
    id: 'certif-patrimoine-musees',
    name: 'Certification Patrimoine, Musées & Archives',
    shortName: 'Patrimoine & Musées',
    category: 'Certification culture',
    description:
      'Archivistique et gestion documentaire, restauration des œuvres, histoire des arts et patrimoine, médiation touristique, bibliothéconomie et histoire africaine.',
    level: 'Bac à Master',
    subjectIds: [
      'archives_gestion_documentaire',
      'sculpture_restauration_art',
      'arts_musique_patrimoine',
      'tourisme_hotel',
      'bibliotheconomie',
      'archeologie_histoire_afrique',
    ],
    badgeColor: '#92400E',
  },
  {
    id: 'certif-agroalimentaire-qualite',
    name: 'Certification Agroalimentaire, Qualité & Chaîne du Froid',
    shortName: 'Agroalimentaire',
    category: 'Certification agro-industrie',
    description:
      'Transformation et conservation, nutrition et sécurité alimentaire, management QHSE, chimie analytique de contrôle, économie des filières et protection des cultures.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'agroalimentaire_transformation',
      'nutrition_sante',
      'qualite_hse_iso',
      'chimie_analytique',
      'economie_agricole_filieres',
      'protection_cultures',
    ],
    badgeColor: '#4D7C0F',
  },
  {
    id: 'certif-foncier-immobilier',
    name: 'Certification Foncier, Immobilier & Cadastre',
    shortName: 'Foncier & Immobilier',
    category: 'Certification foncière',
    description:
      'Droit foncier et environnemental, transaction immobilière, actes notariés, urbanisme et SIG, gestion des collectivités et droit des obligations.',
    level: 'Licence / Master',
    subjectIds: [
      'droit_foncier_environnement',
      'immobilier_transaction',
      'droit_notarial',
      'urbanisme_sig',
      'collectivites_territoriales',
      'droit_civil_obligations',
    ],
    badgeColor: '#A16207',
  },
  {
    id: 'certif-sante-mentale-psychosociale',
    name: 'Certification Santé Mentale & Accompagnement Psychosocial',
    shortName: 'Santé mentale',
    category: 'Certification santé',
    description:
      'Sémiologie psychiatrique et accompagnement, psychologie cognitive, gérontologie, soins infirmiers, éducation inclusive et santé publique.',
    level: 'Bac+2 / Licence',
    subjectIds: [
      'sante_mentale_psychiatrie',
      'psychologie_cog',
      'gerontologie',
      'soins_infirmiers',
      'inclusion_handicap',
      'sante_publique',
    ],
    badgeColor: '#0E7490',
  },
  {
    id: 'concours-transport-ferroviaire',
    name: 'Concours Transport Ferroviaire, Exploitation & Sécurité',
    shortName: 'Ferroviaire',
    category: 'Concours professionnel',
    description:
      'Exploitation et sécurité des circulations, mobilité urbaine, génie civil et infrastructures, chaîne logistique, management QHSE et sûreté des sites.',
    level: 'Bac / Bac+2 / Licence',
    subjectIds: [
      'transport_ferroviaire',
      'mobilite_urbaine',
      'genie_civil_btp',
      'logistique_ci',
      'qualite_hse_iso',
      'securite_privee',
    ],
    badgeColor: '#1E3A8A',
  },
  {
    id: 'certif-langues-regionales-commerce',
    name: 'Certification Langues Régionales & Médiation Commerciale',
    shortName: 'Langues & Commerce',
    category: 'Certification langues',
    description:
      'Swahili et haoussa appliqués aux affaires, langues nationales, traduction professionnelle, relations internationales et opérations logistiques.',
    level: 'Bac à Master',
    subjectIds: [
      'swahili_langue',
      'haoussa_langue',
      'langues_nationales',
      'traduction_professionnelle',
      'relations_inter',
      'logistique_ci',
    ],
    badgeColor: '#9D174D',
  },
  {
    id: 'certif-maintenance-industrielle',
    name: 'Certification Maintenance Industrielle, Métrologie & Fiabilité',
    shortName: 'Maintenance & Métrologie',
    category: 'Certification industrielle',
    description:
      'Maintenance et usinage, métrologie et instrumentation, automatique et régulation, pompes et réseaux fluides, énergie nucléaire et management QHSE.',
    level: 'Bac+2 / Licence / Ingénieur',
    subjectIds: [
      'genie_mecanique',
      'metrologie_instrumentation',
      'automatique_controle',
      'mecanique_fluides_pompes',
      'energie_nucleaire',
      'qualite_hse_iso',
    ],
    badgeColor: '#334155',
  },
];

/**
 * Rattachement des dix nouveaux parcours aux matières existantes.
 * Aucune matière n’est créée : les 200 matières gagnent simplement de
 * nouveaux débouchés d’examen.
 */
export const V38_EXAM_LINKS: Record<string, string[]> = {
  procedure_civile_execution: ['concours-greffe-judiciaire'],
  droit_penal_proc: ['concours-greffe-judiciaire'],
  droit_famille_successions: ['concours-greffe-judiciaire', 'certif-foncier-immobilier'],
  droit_civil_obligations: ['concours-greffe-judiciaire', 'certif-foncier-immobilier'],
  administration_penitentiaire: ['concours-greffe-judiciaire'],
  methodo_redaction: ['concours-greffe-judiciaire'],
  comptabilite_publique: ['concours-tresor-dette-publique'],
  finances_publiques: ['concours-tresor-dette-publique'],
  controle_gestion_budget: ['concours-tresor-dette-publique'],
  comptabilite: ['concours-tresor-dette-publique'],
  audit_controle_interne: ['concours-tresor-dette-publique'],
  economie: ['concours-tresor-dette-publique'],
  inclusion_handicap: ['certif-education-inclusive', 'certif-sante-mentale-psychosociale'],
  pedagogie: ['certif-education-inclusive'],
  psychologie_cog: ['certif-education-inclusive', 'certif-sante-mentale-psychosociale'],
  orthophonie_langage: ['certif-education-inclusive'],
  methodes_travail: ['certif-education-inclusive'],
  fle_didactique: ['certif-education-inclusive'],
  archives_gestion_documentaire: ['certif-patrimoine-musees'],
  sculpture_restauration_art: ['certif-patrimoine-musees'],
  arts_musique_patrimoine: ['certif-patrimoine-musees'],
  tourisme_hotel: ['certif-patrimoine-musees'],
  bibliotheconomie: ['certif-patrimoine-musees'],
  archeologie_histoire_afrique: ['certif-patrimoine-musees'],
  agroalimentaire_transformation: ['certif-agroalimentaire-qualite'],
  nutrition_sante: ['certif-agroalimentaire-qualite'],
  qualite_hse_iso: ['certif-agroalimentaire-qualite', 'concours-transport-ferroviaire', 'certif-maintenance-industrielle'],
  chimie_analytique: ['certif-agroalimentaire-qualite'],
  economie_agricole_filieres: ['certif-agroalimentaire-qualite'],
  protection_cultures: ['certif-agroalimentaire-qualite'],
  droit_foncier_environnement: ['certif-foncier-immobilier'],
  immobilier_transaction: ['certif-foncier-immobilier'],
  droit_notarial: ['certif-foncier-immobilier'],
  urbanisme_sig: ['certif-foncier-immobilier'],
  collectivites_territoriales: ['certif-foncier-immobilier'],
  sante_mentale_psychiatrie: ['certif-sante-mentale-psychosociale'],
  gerontologie: ['certif-sante-mentale-psychosociale'],
  soins_infirmiers: ['certif-sante-mentale-psychosociale'],
  sante_publique: ['certif-sante-mentale-psychosociale'],
  transport_ferroviaire: ['concours-transport-ferroviaire'],
  mobilite_urbaine: ['concours-transport-ferroviaire'],
  genie_civil_btp: ['concours-transport-ferroviaire'],
  logistique_ci: ['concours-transport-ferroviaire', 'certif-langues-regionales-commerce'],
  securite_privee: ['concours-transport-ferroviaire'],
  swahili_langue: ['certif-langues-regionales-commerce'],
  haoussa_langue: ['certif-langues-regionales-commerce'],
  langues_nationales: ['certif-langues-regionales-commerce'],
  traduction_professionnelle: ['certif-langues-regionales-commerce'],
  relations_inter: ['certif-langues-regionales-commerce'],
  genie_mecanique: ['certif-maintenance-industrielle'],
  metrologie_instrumentation: ['certif-maintenance-industrielle'],
  automatique_controle: ['certif-maintenance-industrielle'],
  mecanique_fluides_pompes: ['certif-maintenance-industrielle'],
  energie_nucleaire: ['certif-maintenance-industrielle'],
};

const SESSIONS: Array<{ year: number; session: string; difficulty: Annale['difficulty']; duration: number }> = [
  { year: 2026, session: 'Session principale', difficulty: 'difficile', duration: 180 },
  { year: 2025, session: 'Session de rattrapage', difficulty: 'moyen', duration: 150 },
  { year: 2024, session: 'Session principale', difficulty: 'moyen', duration: 150 },
  { year: 2023, session: 'Session unique', difficulty: 'facile', duration: 120 },
];

const QUESTIONS_PER_PAPER = 12;

/**
 * Construit 40 annales inédites (10 parcours × 4 sessions) à partir des
 * questions déjà présentes : seuls les assemblages, durées et barèmes sont
 * nouveaux, aucune question n’est dupliquée.
 */
export function buildAnnalesV38(questions: Question[]): Annale[] {
  const bySubject = new Map<string, Question[]>();
  questions.forEach((q) => {
    if (!q.chapterId) return;
    const bucket = bySubject.get(q.subjectId);
    if (bucket) bucket.push(q);
    else bySubject.set(q.subjectId, [q]);
  });

  const annales: Annale[] = [];
  V38_EXAMS.forEach((exam) => {
    const pool: Question[] = [];
    exam.subjectIds.forEach((subjectId) => {
      pool.push(...(bySubject.get(subjectId) ?? []));
    });
    if (pool.length === 0) return;
    SESSIONS.forEach((cfg, sessionIndex) => {
      const picked: Question[] = [];
      const step = Math.max(1, Math.floor(pool.length / QUESTIONS_PER_PAPER));
      for (let i = 0; i < QUESTIONS_PER_PAPER; i += 1) {
        const start = (sessionIndex * 41 + i * step) % pool.length;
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
      // L’épreuve couvre plusieurs matières du concours : on l’ancre sur la matière
      // la plus représentée pour que l’annale soit filtrable et cohérente.
      const weights = new Map<string, number>();
      picked.forEach((q) => weights.set(q.subjectId, (weights.get(q.subjectId) ?? 0) + 1));
      const anchorSubjectId = Array.from(weights.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      annales.push({
        id: `annale-v38-${exam.id}-${cfg.year}`,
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
