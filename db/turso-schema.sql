-- v80.13 — Base de données Turso (libSQL/SQLite) pour les données Cloud.
--
-- Une seule table de documents typés : chaque ligne est une donnée Cloud
-- (profil, session d’étude, note, révision de flashcard, contenu enseignant,
-- réglages du propriétaire, archive, journal de sécurité, signalement) et porte
-- son propriétaire (`owner_uid`) et son type (`kind`).
--
--   • un élève ne peut lire/écrire que ses lignes (filtre `owner_uid` ajouté
--     côté serveur, jamais fourni par le client) ;
--   • le Propriétaire lit tout ;
--   • aucune donnée n’est supprimée par cette base : les écritures sont des
--     upserts.
--
-- Cette table est créée par `POST /api/data {action:'init'}` (réservé au
-- Propriétaire) ; le fichier est conservé dans le dépôt comme source de vérité
-- du schéma.

create table if not exists app_data (
  owner_uid text not null,
  kind text not null,
  id text not null,
  email text,
  payload text not null,
  updated_at text not null,
  primary key (kind, id)
);

create index if not exists app_data_owner_kind on app_data (owner_uid, kind);
create index if not exists app_data_kind on app_data (kind, updated_at);

create table if not exists app_meta (
  key text primary key,
  value text not null
);

insert into app_meta (key, value) values ('schema_version', '1')
  on conflict (key) do nothing;
