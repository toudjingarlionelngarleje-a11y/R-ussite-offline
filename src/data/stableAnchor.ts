/**
 * Ordre canonique des matières — v79.1
 *
 * Figé une fois pour toutes : c’est l’ordre du catalogue complet tel que la
 * v79.0 le construisait. Les générateurs d’annales v45 et v46 s’en servent comme
 * graine (`stableSubjectAnchor`) au lieu de l’index de la matière dans la liste
 * reçue — un index qui variait avec le périmètre chargé.
 *
 * Conséquence : aucun contenu ne change. Les annales gardent exactement les
 * questions que la v79.0 leur donnait, et un build restreint à une matière
 * produit les mêmes objets qu’un build complet.
 */
export const SUBJECT_ORDER: readonly string[] = [
  'maths', 'physique', 'svt', 'philo', 'droit', 'culture_gen', 'economie', 'gestion_projet',
  'cybersecurite', 'francais', 'histoire_geo', 'anglais', 'informatique', 'comptabilite',
  'chimie_bio', 'psychotechnique', 'statistiques', 'pedagogie', 'marketing_entrep',
  'educ_civique', 'espagnol', 'anatomie_physio', 'sante_publique', 'finances_publiques',
  'droit_ohada', 'data_ia', 'arabe', 'relations_inter', 'agronomie_env', 'energies_renouv',
  'pharmacologie', 'logistique_ci', 'grh_travail', 'reseaux_telecoms', 'genie_civil_btp',
  'journalisme_comm', 'nutrition_sante', 'tourisme_hotel', 'methodo_redaction',
  'aeronautique_meteo', 'geologie_mines', 'veterinaire_elevage', 'fintech_microfinance',
  'psychologie_cog', 'ethique_gouvernance', 'urbanisme_sig', 'obstetrique_pediatrie',
  'commerce_maritime', 'droit_numerique', 'chimie_organique', 'gestion_crises',
  'technologie_robotique', 'allemand', 'astronomie_spatial', 'sociologie_anthropo',
  'arts_musique_patrimoine', 'eps_sciences_sport', 'genetique_biotech', 'droit_penal_proc',
  'linguistique_oralite', 'electronique_electrotech', 'architecture_design',
  'medecine_clinique', 'sciences_politiques', 'hydrologie_eau_climat',
  'finance_marches_banque', 'genie_mecanique', 'thermodynamique_froid',
  'genie_chimique_procedes', 'science_materiaux', 'automatique_controle',
  'genie_logiciel_devops', 'bases_donnees_bigdata', 'developpement_mobile_web',
  'design_ux_infographie', 'iot_systemes_embarques', 'soins_infirmiers',
  'microbiologie_biomed', 'chirurgie_traumatologie', 'odontologie_stomato',
  'sante_mentale_psychiatrie', 'droit_fiscal_douanes', 'droit_foncier_environnement',
  'droit_international_public', 'criminologie_securite', 'droit_assurances_cima',
  'audit_controle_interne', 'econometrie_prevision', 'economie_developpement',
  'negociation_commerce_b2b', 'qualite_hse_iso', 'portugais_lusophone', 'chinois_mandarin',
  'litterature_africaine', 'archeologie_histoire_afrique', 'geographie_amenagement',
  'foresterie_biodiversite', 'agroalimentaire_transformation', 'peche_aquaculture',
  'audiovisuel_cinema_podcast', 'trading_marches', 'latin_grec', 'technologie_college',
  'arts_plastiques', 'methodes_travail', 'sciences_ingenieur', 'preparation_bac',
  'education_financiere', 'entrepreneuriat', 'sciences_forensiques', 'mediation_conflits',
  'langues_nationales', 'inclusion_handicap', 'ia_societe', 'climat_adaptation',
  'economie_circulaire', 'gerontologie', 'bibliotheconomie', 'demographie', 'economie_sante',
  'esthetique_cosmetologie', 'securite_privee', 'mobilite_urbaine', 'fle_didactique',
  'traduction_professionnelle', 'droit_notarial', 'kinesitherapie_reeducation',
  'immobilier_transaction', 'blockchain_actifs_numeriques', 'orthophonie_langage',
  'horticulture_paysage', 'menuiserie_ebenisterie', 'jeu_video_esport', 'coiffure_barbier',
  'plomberie_sanitaire', 'maintenance_automobile', 'soudage_chaudronnerie', 'apiculture_ruche',
  'viticulture_oenologie', 'gemmologie_joaillerie', 'protocole_diplomatique',
  'imagerie_medicale', 'optometrie_optique', 'appareillage_orthopedie', 'pharmacie_officine',
  'mode_stylisme', 'arts_culinaires', 'machinisme_agricole', 'imprimerie_graphique',
  'bureautique_secretariat', 'aide_soignant_soins', 'puericulture_petite_enfance',
  'prothese_dentaire', 'podologie_soins_pied', 'audioprothese_audition',
  'pharmacopee_traditionnelle', 'droit_civil_obligations', 'procedure_civile_execution',
  'contentieux_administratif', 'droit_famille_successions', 'administration_penitentiaire',
  'collectivites_territoriales', 'maintenance_informatique_support', 'inspection_travail',
  'controle_gestion_budget', 'achats_approvisionnement', 'comptabilite_publique',
  'management_leadership', 'economie_agricole_filieres', 'mecanique_fluides_pompes',
  'metrologie_instrumentation', 'chimie_analytique', 'biologie_cellulaire_histologie',
  'energie_nucleaire', 'acoustique_environnement', 'oceanographie_sciences_marines',
  'neurosciences_cognitives', 'meteorologie_climatologie', 'ceramique_poterie',
  'sculpture_restauration_art', 'musique_education_musicale', 'theatre_art_dramatique',
  'danse_spectacle', 'publicite_creation', 'community_management', 'animation_3d_vfx',
  'archives_gestion_documentaire', 'italien_lv2', 'russe_langue', 'swahili_langue',
  'haoussa_langue', 'football_entrainement', 'athletisme_preparation', 'natation_sauvetage',
  'gestion_club_sportif', 'elevage_bovin_laitier', 'aviculture_production',
  'irrigation_agricole', 'protection_cultures', 'transport_ferroviaire', 'lang_japonais',
  'lang_coreen', 'lang_turc', 'lang_hindi', 'lang_neerlandais', 'lang_yoruba', 'lang_bambara',
  'lang_peul', 'lang_tamazight', 'lang_zoulou', 'lang_vietnamien', 'lang_amharique',
  'lang_igbo', 'lang_lingala', 'lang_wolof', 'lang_malgache', 'lang_somali', 'lang_afrikaans',
  'lang_kinyarwanda', 'lang_shona', 'lang_sesotho', 'lang_tigrinya', 'lang_arabe_tchadien',
  'lang_grec', 'lang_polonais', 'lang_suedois', 'lang_norvegien', 'lang_danois',
  'lang_finnois', 'lang_ukrainien', 'lang_roumain', 'lang_persan', 'lang_hebreu',
  'lang_ourdou', 'lang_bengali', 'lang_tamoul', 'lang_thai', 'lang_indonesien', 'lang_tagalog',
  'lang_khmer', 'travail_social_intervention', 'maintenance_biomedicale',
  'securite_routiere_code', 'comptabilite_ong_projets', 'suivi_evaluation_projets',
  'paie_protection_sociale', 'cooperatives_mutuelles', 'protection_enfance',
  'forage_hydraulique', 'metre_devis_batiment',
];

const POSITION = new Map<string, number>(SUBJECT_ORDER.map((id, index) => [id, index]));

/** Position figée de la matière (0-249), ou empreinte stable pour une matière inconnue. */
export function stableSubjectAnchor(subjectId: string): number {
  const frozen = POSITION.get(subjectId);
  if (frozen !== undefined) return frozen;
  let hash = 7;
  for (let i = 0; i < subjectId.length; i += 1) {
    hash = (hash * 31 + subjectId.charCodeAt(i)) % 100003;
  }
  return hash;
}
