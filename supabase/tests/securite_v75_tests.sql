-- ============================================================================
-- Tests de sécurité v75.0 — à rejouer après toute modification des politiques.
-- Chaque bloc affiche le résultat attendu en commentaire.
-- ============================================================================

-- 1. Plus aucun droit direct pour un visiteur non connecté -------------------
-- attendu : false / false / false / true (le catalogue reste public)
select
  has_table_privilege('anon', 'public.user_profiles', 'select')   as anon_lit_profils,     -- false
  has_table_privilege('anon', 'public.user_profiles', 'insert')   as anon_ecrit_profils,   -- false
  has_table_privilege('anon', 'public.payment_orders', 'select')  as anon_lit_paiements,   -- false
  has_table_privilege('anon', 'public.account_backups', 'select') as anon_lit_sauvegardes, -- false
  has_table_privilege('anon', 'public.catalog_releases', 'select') as anon_lit_catalogue;  -- true

-- 2. RLS forcée sur toutes les tables personnelles ---------------------------
-- attendu : aucune ligne (toutes les tables listées ont relforcerowsecurity = true)
select c.relname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('user_profiles','study_sessions','personal_notes','flashcard_reviews',
                     'error_reports','active_method_sessions','security_audit_logs',
                     'payment_orders','teacher_contents','account_backups','auth_attempts','app_owners')
   and c.relforcerowsecurity = false;

-- 3. Un compte ne voit que sa ligne ----------------------------------------
-- (remplacer <UID_TEST> par l'identifiant d'un compte, et créer deux profils)
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<UID_TEST>","role":"authenticated"}';
  -- attendu : 1 (uniquement son propre profil) et true
  select count(*) as profils_visibles, bool_and(owner_uid = auth.uid()) as uniquement_le_sien
    from public.user_profiles;
rollback;

-- 4. Écriture sur la ligne d'un autre compte : 0 ligne ---------------------
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<UID_TEST>","role":"authenticated"}';
  -- attendu : lignes_etrangeres_modifiees = 0, ma_ligne_modifiee = 1
  with u1 as (update public.user_profiles set name = 'pirate' where id = '<AUTRE_PROFIL>' returning 1),
       u2 as (update public.user_profiles set name = name where owner_uid = auth.uid() returning 1)
  select (select count(*) from u1) as lignes_etrangeres_modifiees,
         (select count(*) from u2) as ma_ligne_modifiee;
rollback;

-- 5. Escalade de privilèges refusée ---------------------------------------
-- attendu : ERROR P0001 « Modification de privilèges refusée par la sécurité serveur »
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<UID_TEST>","role":"authenticated"}';
  update public.user_profiles set role = 'admin', plan = 'premium' where owner_uid = auth.uid();
rollback;

-- 6. Montant de paiement falsifié refusé ----------------------------------
-- attendu : ERROR P0001 « Montant non conforme : attendu 6000 FCFA pour la formule mois »
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<UID_TEST>","role":"authenticated"}';
  insert into public.payment_orders (id, profile_id, profile_name, email, plan_id, amount_fcfa,
                                     method, sender_number, reference, status)
  values ('test-order', 'test', 'Test', 'test@example.com', 'mois', 100, 'airtel', '60000000', 'REF', 'valide');
rollback;

-- 7. Montant conforme accepté mais statut forcé côté serveur --------------
-- attendu : statut_force = en_attente, proprietaire_pose = true
begin;
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"<UID_TEST>","role":"authenticated"}';
  insert into public.payment_orders (id, profile_id, profile_name, email, plan_id, amount_fcfa,
                                     method, sender_number, reference, status)
  values ('test-order', 'test', 'Test', 'test@example.com', 'mois', 6000, 'airtel', '60000000', 'REF', 'valide')
  returning status as statut_force, owner_uid is not null as proprietaire_pose;
rollback;

-- 8. Vérification PBKDF2 côté serveur -------------------------------------
-- attendu : true puis false
select public.verify_pbkdf2('MotDePasse123',
  'pbkdf2$120000$ebc0742c757d1f83563e847c2caea4bd$5f95d1c6c45df500d6799d93ec9d603f10b0c8c8654180ed56827603181ef58b') as bon,
       public.verify_pbkdf2('mauvais',
  'pbkdf2$120000$ebc0742c757d1f83563e847c2caea4bd$5f95d1c6c45df500d6799d93ec9d603f10b0c8c8654180ed56827603181ef58b') as mauvais;

-- 9. Les anciennes politiques permissives ont disparu ---------------------
-- attendu : 0 ligne
select policyname, tablename
  from pg_policies
 where schemaname = 'public'
   and (coalesce(qual, '') = 'true' or coalesce(with_check, '') = 'true')
   and tablename <> 'catalog_releases';

-- 10. Aucune fonction de vérification exécutable par un visiteur -----------
-- attendu : false pour les deux
select has_function_privilege('anon', 'public.verify_pbkdf2(text,text)', 'execute') as anon_verifie,
       has_function_privilege('anon', 'public.pbkdf2_sha256(text,bytea,integer)', 'execute') as anon_hache;
