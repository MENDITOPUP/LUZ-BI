# DARK — boutique numérique minimaliste

DARK est une boutique numérique multi-pages (MPA) Next.js au design minimaliste inspiré des interfaces Apple, conçue pour Vercel + Neon PostgreSQL + authentification e-mail/mot de passe + LUZ PAY. Chaque section possède sa propre URL et son propre rendu serveur. La navigation entre pages utilise des liens HTML classiques (`<a href>`), avec chargement complet de la page, et non une navigation SPA centralisée.
Les comptes et sessions sont stockés dans Neon. Les mots de passe sont hachés avec scrypt côté serveur. Les paiements sont créés côté serveur, les retours client ne valident jamais seuls une commande et les webhooks sont vérifiés sur le corps HTTP brut.

## Installation
1. Décompresser puis ouvrir le dossier dans Termux ou un ordinateur.
2. Installer Node.js 20+ puis `npm install`.
3. Créer une base Neon PostgreSQL et copier sa chaîne `DATABASE_URL`.
4. Copier `.env.example` vers `.env.local` et remplir les variables.
5. Exécuter `npm run db:init` (voir section SQL ci-dessous) ou coller `db/schema.sql` dans le SQL Editor Neon.
6. Générer `AUTH_SECRET` avec `openssl rand -base64 32`.
7. `npm run dev` puis ouvrir http://localhost:3000. Créez un compte depuis la page Connexion.

## Déploiement Vercel
Importer le dépôt GitHub, ajouter les variables `.env.example` dans Vercel, définir `APP_URL` et `AUTH_URL` sur le domaine HTTPS, puis déployer. Neon reste la base unique de l'application. Aucun Firebase ni Firebase Functions requis.

## LUZ PAY
- TEST : `LUZPAY_ENV=test`, clé `lp_test_...`, appels `/sandbox/v1`.
- LIVE : `LUZPAY_ENV=live`, clé `lp_live_...`, compte LUZ PAY vérifié et permissions nécessaires.
- Configurez l'URL webhook de la boutique dans le compte marchand LUZ PAY : `https://VOTRE-DOMAINE/api/webhooks/luzpay`.
- Événements traités : `payment.succeeded` et `payment.failed`. Signature HMAC `x-luz-signature-v2` (timestamp limité à 5 minutes) ou `x-luz-signature`, déduplication `delivery_id`, contrôle du montant, validation idempotente.
- URL de retour : `https://VOTRE-DOMAINE/payment/return`.
- Le retour client déclenche une vérification serveur; la commande n'est jamais déclarée payée sur la seule valeur `status` dans l'URL.

## Portefeuille DARK
Le solde est calculé à partir du registre `wallet_ledger`. Les clients peuvent recharger par MonCash, NatCash, USSD ou carte via LUZ PAY. Le crédit n’est inscrit qu’après vérification serveur du statut `succeeded` et du montant. Les rechargements sont idempotents. Les achats peuvent aussi être débités directement du portefeuille; le débit et le passage de commande à `paid` sont effectués dans une transaction PostgreSQL.

**Migration :** après mise à jour, exécuter à nouveau le fichier `db/schema.sql` dans Neon pour créer `wallet_topups` et ses index (les commandes `IF NOT EXISTS` préservent les données existantes).

## Connexion et administration
L’inscription et la connexion utilisent l’adresse e-mail et un mot de passe haché avec scrypt côté serveur. Les utilisateurs, empreintes de sessions et expirations sont conservés dans Neon. Aucun compte Google ni service OAuth externe n’est requis. Pour promouvoir un administrateur, exécuter dans Neon : `UPDATE users SET role='admin' WHERE email='votre@email.com';` après la création du compte.

## Produits
Les produits initiaux sont des exemples désactivés/non réels. Ajouter les vrais articles et prix dans `products` via Neon. Les livraisons numériques nécessitent une intégration fournisseur ou une action admin; aucun code de recharge fictif n'est créé.

## Sécurité à finaliser avant LIVE
- Ajouter un service de livraison fournisseur réel, règles de remboursement et gestion des stocks spécifiques.
- Restreindre les actions admin à une liste d'adresses e-mail autorisées.
- Définir les politiques de confidentialité/CGU et les taxes.
- Tester avec la sandbox LUZ PAY puis basculer LIVE uniquement après vérification.
- Ne jamais placer `LUZPAY_SECRET_KEY`, `LUZPAY_WEBHOOK_SECRET` ou `DATABASE_URL` dans le frontend.

## Routes
- `/` boutique
- `/login` inscription et connexion e-mail/mot de passe
- `/account` espace client / portefeuille DARK (solde, rechargement, historique)
- `/admin` administration minimale
- `/api/checkout` création de commande et paiement (LUZ PAY ou solde wallet)
- `/api/wallet/topup` création d’un rechargement du portefeuille
- `/api/webhooks/luzpay` webhook LUZ PAY
- `/api/payment/verify` vérification serveur
- `/payment/return` retour client
\n\n## Interface et médias\nLes icônes d'interface sont des SVG inline. Aucun emoji n'est utilisé comme icône ou illustration de l'interface. Les pages sont responsives et disposent de routes distinctes.\n