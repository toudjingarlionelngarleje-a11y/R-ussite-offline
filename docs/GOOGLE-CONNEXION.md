# Connexion Google — état réel et procédure

## Ce qui est mesuré aujourd’hui (13 décembre 2026)

Configuration lue sur le projet Supabase `bfccjtyaoiubvlpflyee` :

```
external_google_enabled : false
external_google_client_id : null
external_google_secret   : null
```

Autrement dit : **le fournisseur Google est désactivé et aucun identifiant
Google n’est enregistré**. C’est exactement ce que le serveur répondait à la
photo d’écran :

```json
{ "code": "validation_failed", "msg": "Unsupported provider: provider is not enabled" }
```

Le code de l’application est prêt (parcours OAuth, retour par lien profond
`reussiteoffline://auth-callback` sur Android, échange PKCE, relecture de
l’identité côté serveur). Ce qui manque n’est pas du code : c’est **un
identifiant OAuth créé dans votre compte Google**, que personne d’autre que vous
ne peut créer.

## Ce que je ne fais pas

- Je n’invente pas d’identifiant Google.
- Je ne demande jamais le **secret** ici : un secret ne se colle pas dans une
  conversation. Il se saisit dans Supabase, qui le chiffre.
- Je ne réactive pas le bouton tant que le serveur refuse : un bouton qui mène à
  une page JSON est pire que pas de bouton.

## Procédure (une seule fois, ~5 minutes)

1. **Google Cloud Console** → *APIs & Services → OAuth consent screen* :
   type **External**, nom « Nova Éducation », votre adresse en contact.
2. *Credentials → Create credentials → OAuth client ID → Web application*.
3. **URI de redirection autorisée** — collez exactement :

   ```
   https://bfccjtyaoiubvlpflyee.supabase.co/auth/v1/callback
   ```

4. Google affiche **Client ID** (public) et **Client secret** (privé).
5. **Supabase → Authentication → Providers → Google** :
   `https://supabase.com/dashboard/project/bfccjtyaoiubvlpflyee/auth/providers`
   → coller le Client ID et le Client secret → **Enable** → *Save*.
6. Rien à reconstruire : l’application interroge `/auth/v1/settings` à chaque
   ouverture. Dès que le serveur répond `external.google = true`, le bouton
   « Continuer avec Google » apparaît sur l’écran de connexion.

Vérification après activation :

```bash
npm run google:check     # interroge /auth/v1/settings et dit si Google est prêt
```

## Ce qui protège l’élève en attendant

- Dans l’application, le bouton n’apparaît que si le serveur **accepte** Google
  (`googleProvider.configured === true`).
- Si le serveur répond malgré tout « provider is not enabled » (configuration
  partielle, secret erroné), l’application **retire le bouton immédiatement** et
  affiche : « La connexion Google n’est pas activée sur le serveur. Entre avec
  ton adresse et ton mot de passe : c’est la voie qui fonctionne. »
- Aucun élève ne peut donc plus atterrir sur une page JSON blanche.

## Côté Propriétaire

*Hub Propriétaire → Connexion avec un compte Google* affiche l’état réel
(« Activée » / « À activer »), l’URI de retour à copier en un geste, et les
trois étapes. Le bouton « Revérifier » relit la configuration du serveur sans
recharger l’application.
