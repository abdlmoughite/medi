# MEDI

MEDI est un prototype frontend de gestion de cabinets médicaux marocains. Il comprend un espace cabinet, un portail patient, des pages de réservation par cabinet, un espace Super Admin et un assistant IA local.

## Démarrage

Prérequis utilisés pour la vérification locale : Node.js 20 et npm 10.

```sh
npm install
npm run dev
```

Ouvrez `http://localhost:5173`. Au premier lancement, MEDI ouvre le tableau de bord du médecin propriétaire de démonstration. La page publique se trouve sur `/accueil` et la connexion sur `/login`. Utilisez le menu du profil pour ouvrir le site public, changer de rôle ou quitter la session. Le sélecteur de cabinet est accessible en haut de la barre latérale.

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Sur Windows, Chrome installé localement peut être utilisé via `$env:MEDI_BROWSER_CHANNEL='chrome'` avant `npm run test:e2e`. Le fichier de configuration Playwright démarre Vite sur le port 4173.

## Comptes de démonstration

Mot de passe commun fictif : `medi-demo`. La page de connexion affiche également des accès directs à ces comptes.

| Rôle | Identifiant |
| --- | --- |
| Super administrateur | admin@medi.test |
| Médecin propriétaire | cabinet@medi.test |
| Médecin | medecin@medi.test |
| Secrétaire médicale | secretariat@medi.test |
| Assistant médical | assistant@medi.test |
| Comptable | compta@medi.test |
| Patient | patient@medi.test |

Les trois cabinets fictifs ont pour adresses publiques `/booking/al-wifaq`, `/booking/atlas-sante` et `/booking/oasis-medicale`. Le jeu initial comprend 150 patients, 300 rendez-vous, 210 consultations, 180 factures, 150 paiements, 42 dépenses, 30 articles de stock, 12 fournisseurs, 51 documents, 30 tâches, 42 notifications, 15 conversations et 12 tickets.

La base est propre à l’origine du navigateur et à son profil. Pour vérifier une réservation dans l’agenda, utilisez le même navigateur et la même adresse locale. Les paramètres du cabinet permettent de restaurer le jeu fictif après confirmation. Les dates sont calculées avec le fuseau Africa/Casablanca. Les montants sont en MAD et l’affichage des dates courtes utilise JJ/MM/AAAA.

## Architecture

- `src/app` installe le routeur et le shell, applique les préférences et protège les espaces.
- `src/layouts` et `src/components/ui` portent la navigation, les dialogues, les formulaires, les tables et les retours utilisateur.
- `src/features` regroupe les pages par domaine. Les listes qui partagent le même comportement réutilisent le module `records`.
- `src/types` définit les entités et leurs contrats. `src/mocks/seed.ts` construit le jeu de données.
- `src/stores` conserve les données et la session simulée via Zustand et LocalStorage.
- `src/services/mockApi.ts` est le point d’entrée des opérations. Les transactions vérifient la session au début et après la latence simulée, appliquent les contrôles de portée et enregistrent un audit.
- `src/services/selectors.ts` produit les vues autorisées et les indicateurs dérivés. Les relations des entités utilisent `tenantId` et des identifiants locaux.
- `src/services/assistant.ts` interprète des commandes structurées, calcule les rapports et prépare les mutations confirmables.
- `src/lib/export.ts` charge les bibliothèques PDF et Excel lors de leur utilisation. Les PDFs générés portent la mention de démonstration.

## Permissions

| Rôle | Accès par défaut |
| --- | --- |
| Super administrateur | Cabinets, offres, comptes du personnel, métriques SaaS, support et configuration de plateforme |
| Médecin propriétaire | Opérations, données cliniques et administratives, personnel et finances de son cabinet |
| Médecin | Patients, agenda, consultations, documents, tâches et assistant du cabinet |
| Secrétaire | Agenda, arrivées, données administratives, tâches, notifications et encaissements autorisés |
| Assistant médical | Dossiers administratifs assignés, planning, stock en lecture et tâches |
| Comptable | Factures, paiements, dépenses et statistiques financières |
| Patient | Ses rendez-vous, données de profil, factures, notifications et documents partagés |

Les actions `read`, `create`, `update`, `archive`, `export` et `manage` sont gérées dans `src/services/permissions.ts`. Une ligne configurée dans la matrice remplace les droits par défaut pour la ressource. Les services appliquent ensuite les restrictions de rôle, de cabinet, d’affectation et de partage. L’interface du Super Admin affiche uniquement les informations administratives et les données agrégées de la plateforme.

## MEDI AI

Exemples : « Rendez-vous de demain », « Rapport mensuel », « Ch7al mn patient ja lyoum ? », « Créer un rendez-vous pour Salma Benali demain à 17h00 », « Compare les revenus de ce mois avec le mois précédent ».

| Fonction | Données ou action |
| --- | --- |
| `getDailyStatistics`, `getMonthlyStatistics`, `getRevenue` | Calculs sur la période et le cabinet actifs |
| `getAppointments`, `getAvailableSlots` | Agenda et créneaux disponibles |
| `searchPatients`, `getPatientSummary` | Recherche et coordonnées administratives |
| `getUnpaidInvoices`, `getFollowUpPatients`, `getStockAlerts` | Impayés, contrôles enregistrés et articles en alerte |
| `createAppointment`, `rescheduleAppointment`, `cancelAppointment` | Actions confirmables avec vérification du cabinet et des créneaux |
| `createPatient`, `updatePatient`, `createInvoiceDraft` | Création administrative, coordonnées, brouillon de facture |
| `createTask`, `prepareNotification`, `createDocument` | Tâche, communication simulée et brouillon administratif |
| `generateReport`, `exportReportPDF`, `exportReportExcel` | Rapports calculés, fichiers PDF et Excel |

Le moteur couvre des intentions et formulations limitées en français, anglais et darija. La confirmation applique l’action via les mêmes services que les écrans du cabinet. Les notes cliniques confidentielles, diagnostics et médicaments sont hors du périmètre de l’assistant.

## Scénarios vérifiés

- Parcours patient, arrivée, consultation, ordonnance fictive, facture et paiement partiel suivi du solde.
- Rapport IA calculé et téléchargements PDF et Excel depuis l’interface.
- Proposition de rendez-vous IA, confirmation et enregistrement dans le journal.
- Création SaaS d’un cabinet, connexion propriétaire et isolation du nouvel espace.
- Refus des notes cliniques pour la secrétaire via la route et l’assistant.
- Réservation publique, contrôle de conflit et synchronisation agenda et notification.
- Mouvements de stock et contrôle des quantités.
- Persistance après rechargement, recherche globale, thème sombre, bascule RTL et navigation sur écran mobile.

Le détail des assertions est disponible dans `src/services/workflows.test.ts` et `tests/e2e/medi.spec.ts`.

## Périmètre et intégrations futures

Le prototype utilise des dossiers fictifs et des mécanismes d’accès simulés. Le navigateur dispose du jeu de données local. Installez ce prototype avec des données de démonstration uniquement. La traduction couvre la navigation et les libellés principaux. Les formulaires métier, les messages IA et les contenus détaillés restent majoritairement en français. Les vues administratives, la comptabilité, le planning d’équipe, les communications et l’abonnement utilisent des flux simplifiés.

Les prochaines intégrations prévues sont :

- API Django REST Framework et PostgreSQL avec contrôles de portée au niveau des requêtes et des objets.
- Authentification sécurisée, récupération de compte, invitations et gestion des sessions.
- Stockage documentaire avec contrôle d’accès, exports côté serveur et sauvegardes.
- Messagerie et paiement via prestataires, consentements, webhooks et rapprochement.
- Assistant côté serveur avec contrôle des outils, journal d’audit et gestion des quotas.
- Investigation réglementaire et validation de la conformité marocaine applicable, notamment la loi 09-08 et les exigences de la CNDP.
#   m e d i  
 