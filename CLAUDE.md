# CLAUDE.md — Guide d'architecture et de développement

## 1. Vision du projet
Jeu de simulation de gestion de patrimoine et de choix de vie (tour par tour mensuel).
Le joueur incarne un individu qui démarre avec un capital modeste et doit faire évoluer son portefeuille à travers des choix de vie (carrière, logement, dépenses, formation) et des choix d'investissement débloqués progressivement.
**Objectif pédagogique :** Apprendre les vrais mécanismes financiers (intérêts composés, inflation, diversification, effet de levier, risque/rendement, fiscalité) par l'expérience et les conséquences réelles sur le solde.

## 2. Stack technique (À conserver ou adapter)
- **Moteur / Frontend :** React + TypeScript + Vite (pour UI riche, tableaux de bord et graphiques).
- **Packaging :** Capacitor (iOS / Android) et Tauri ou Electron (Steam / Desktop).
- **Styles :** Tailwind CSS.
- **State Management :** Zustand (store léger et sérialisable pour la sauvegarde).
- **Tests :** Vitest (obligatoire pour le moteur financier).

## 3. Architecture des dossiers (Séparation stricte)
Ne jamais mélanger les calculs financiers et les composants d'interface (UI).

src/
├── core/                  # Moteur de simulation pur (zéro dépendance UI/React)
│   ├── engine.ts          # Boucle de jeu (passer au mois suivant, appliquer les effets)
│   ├── finance.ts         # Formules mathématiques (intérêts, inflation, crédits, impôts)
│   ├── business.ts        # Vie d'une entreprise (lancement, bénéfices, valeur, échec)
│   ├── market.ts          # Simulation des cours (volatilité, cycles économiques, krachs)
│   └── unlocks.ts         # Vérification des conditions de déblocage des actifs
├── data/                  # Données du jeu séparées du code (JSON)
│   ├── assets.json        # Définition des investissements (Livret, ETF, Immo, Crypto...)
│   ├── events.json        # Événements de vie et choix aléatoires ou scénarisés
│   ├── profiles.json      # Situations de départ du personnage
│   ├── goals.json         # Objectifs de vie et leurs conditions
│   └── careers.json       # Métiers, salaires, évolutions
├── store/                 # État global du jeu et sauvegarde (LocalStorage / Fichier)
│   ├── gameStore.ts       # Partie en cours, sauvegarde versionnée et migrations
│   └── settingsStore.ts   # Réglages du joueur (son), gardés d'une partie à l'autre
├── types/                 # Interfaces TypeScript partagées
│   └── index.ts
└── ui/                    # Composants visuels uniquement (affichent l'état, envoient des actions)
    ├── App.tsx            # Choisit entre la création du personnage et la partie en cours
    ├── Onboarding.tsx     # Création du personnage (nouvelle partie seulement)
    ├── Game.tsx           # Partie en cours : en-tête, onglets, fenêtres
    ├── Dashboard.tsx
    ├── EventModal.tsx
    ├── LifeLog.tsx        # Tiroir « Journal de vie »
    ├── Portfolio.tsx
    ├── journalText.ts     # Récit en français des entrées du journal (testé)
    ├── chart.ts           # Géométrie des courbes (fonctions pures, testées)
    ├── sound.ts           # Choix et synthèse des sons (Web Audio API)
    └── components/        # Briques réutilisables (Button, Chart, AnimatedNumber, Dialog...)

## 4. Règles financières réalistes (Immuables)
1. **Unité de temps :** 1 tour = 1 mois. Tous les taux annuels `R_annuel` doivent être convertis en taux mensuels composés :
   `taux_mensuel = Math.pow(1 + R_annuel, 1 / 12) - 1`
   **Exception, les crédits :** ils utilisent le taux proportionnel des banques, `taux_mensuel = R_annuel / 12`.
2. **Arrondis et précision :** Tous les calculs monétaires internes se font en nombres décimaux précis, et ne sont arrondis à 2 décimales (ou à l'entier) qu'au moment de l'affichage. Pas de valeurs `NaN` ou `-0`.
3. **Inflation :** Une inflation annuelle (ex: 2% à 3% par défaut, variable selon les cycles) érode le pouvoir d'achat du cash dormant sur le compte courant et augmente progressivement le coût de la vie.
4. **Liquidité vs Rendement :**
   - Compte courant : 0% de rendement, liquidité immédiate.
   - Livret réglementé : rendement faible et sûr, plafond strict.
   - Actions / ETF : rendement moyen positif sur le long terme, mais volatilité mensuelle et risque de krach temporaire.
   - Immobilier : faible liquidité, frais de notaire à l'achat, crédit amortissable (formule classique d'annuité constante), loyers perçus et charges/vacance locative possibles.
   - Crypto / Startup : très forte volatilité, risque élevé de perte en capital.
5. **Fiscalité simplifiée mais réelle :** Les plus-values ne sont imposées qu'à la vente (retrait), et les revenus du travail/locatifs sont soumis à l'impôt selon le barème défini dans `finance.ts`.
6. **Progression par paliers (Déblocages) :**
   - **Niveau 1 (Départ) :** Compte courant, Livret épargne sécurisé, budget/dépenses de vie.
   - **Niveau 2 :** ETF généraliste, Actions individuelles, Formation / Évolution de carrière.
   - **Niveau 3 :** Immobilier locatif (avec effet de levier / crédit bancaire), SCPI.
   - **Niveau 4 :** Création d'entreprise, Actifs alternatifs / Crypto, Optimisation fiscale.

7. **Situation de départ :** le profil choisi (`profiles.json`) fixe le capital, les revenus, les dépenses, le moral et l'âge. Ses bonus et malus sont des effets, comme ceux des événements (immédiats, différés ou temporaires).

   | Profil | Capital | Revenus / mois | Dépenses / mois | Bonus | Malus |
   |---|---|---|---|---|---|
   | Études avec bourse (20 ans) | 900 € | 1 050 € | 850 € | Diplôme au mois 24 : revenus × 2,05 | Ensuite +520 € de dépenses par mois ; aucun crédit avant le diplôme |
   | Premier CDI (23 ans) | 1 500 € | 1 800 € | 1 220 € | Revenus fixes, comptés à 100 % par la banque | Prêt étudiant de 80 € par mois pendant 36 mois |
   | Reconversion en freelance (34 ans) | 12 000 € | 2 300 € en moyenne | 1 550 € | Capital de départ | Revenus tirés au sort chaque mois, comptés à 70 % par la banque |

   - La régularité des revenus et la part comptée par la banque dépendent de `workStatus` (`WORK_RULES` dans `engine.ts`). Le tirage des revenus variables garde la moyenne annoncée.
   - Les profils doivent rester équilibrés : à jeu prudent égal, des patrimoines médians proches à 20 ans et moins de 2 % de faillites. Refaire une simulation avant de changer leurs chiffres.
   - L'objectif de vie (`goals.json`) ne change aucun calcul : il donne un cap, mesuré avec les mêmes `PlayerMetrics` que les niveaux.

## 5. Conventions de code et flux de travail pour Claude
- **Data-Driven :** Ne jamais coder en dur un événement de vie ou un actif financier dans un fichier `.ts` ou `.tsx`. Toujours les ajouter dans `src/data/*.json`.
- **Fonctions pures :** Toute fonction dans `src/core/` doit être déterministe (ou accepter un générateur/seed contrôlé) et testable unitairement.
- **Avant d'ajouter une nouvelle mécanique financière :** écrire d'abord ou en même temps le test unitaire dans `tests/` vérifiant les cas limites (solde à 0, plafond dépassé, découvert, krach).
- **Sauvegardes :** quand `GameState` change de forme, augmenter `SAVE_VERSION` et ajouter une étape à `UPGRADES` dans `gameStore.ts`, avec un test sur une ancienne sauvegarde figée. Une ancienne partie se reprend toujours là où elle en était ; `player` vaut `null` si elle date d'avant la création de personnage.
- **Journal de vie :** le moteur ajoute des entrées typées à `GameState.journal` (jamais de texte d'interface). Pour qu'un événement de vie y laisse une trace, donner un champ `memory` à l'un de ses effets dans `events.json`. N'y mettre que des moments marquants.
- **Simplicité d'abord :** Ne pas ajouter de librairies externes lourdes sans justification. Privilégier des interfaces claires et réactives (mobile-first).
- **Langue :** Le code (noms de variables, fonctions, types) est en **anglais**. L'interface visible par le joueur, les textes de `data/*.json` et les commentaires métier complexes sont en **français**.

## 6. Direction artistique
Référence : Trade Republic. Minimaliste, chic, épuré. En cas de doute, enlever plutôt qu'ajouter.

- **Couleurs :** définies une seule fois dans `src/index.css` (`@theme`). Ne jamais écrire un code couleur dans un composant.
  - Fond `canvas` #0B0B0C, cartes `card` #141416, surfaces posées sur une carte `raised` #1E1E21, bordures fines `line` #262629.
  - Texte `ink` #F5F5F7, texte secondaire `ink-soft` #9B9BA3.
  - `gain` émeraude #14B88A et `loss` corail #FF5A4F sont les **deux seules couleurs** : elles signalent un gain, une perte ou un danger, jamais une décoration. Le signe + ou − (ou un texte) accompagne toujours la couleur.
  - Le bouton principal est blanc sur noir. Un seul par vue.
- **Typographie :** Geist, embarquée dans le jeu. Graisses 400, 500 et 600 seulement. Le patrimoine net est le plus grand élément de l'écran. Tous les montants utilisent `tabular-nums` et les fonctions de `src/ui/format.ts`.
- **Mise en page :** mobile d'abord (375 px), beaucoup d'espace, cartes `rounded-3xl`, boutons en pilule de 44 px de haut minimum. Les actifs forment une liste de lignes qui s'ouvrent d'un appui.
- **Courbes :** SVG maison, sans librairie. Ligne de 2 px, dégradé léger dessous, ni grille ni axe des montants. La couleur suit la variation sur la durée affichée. Toute courbe se lit au doigt, à la souris et au clavier.
- **Mouvement :** court (0,2 à 0,9 s) et amorti (`ease-soft`). Les montants défilent avec `AnimatedNumber`. Toujours respecter `prefers-reduced-motion`.
- **Sons :** synthétisés dans `src/ui/sound.ts`, sans fichier audio, brefs et discrets. Un son ne porte jamais seul une information : l'écran la montre aussi. Le bouton muet les coupe tous.
- **Historique :** le moteur enregistre chaque mois terminé dans `GameState.history` ; l'interface lit `getHistory()`, qui y ajoute la situation actuelle.

## 7. Commandes utiles
- `npm run dev` : Lancer le serveur de développement.
- `npm run test` : Lancer les tests unitaires du moteur financier.
- `npm run build` : Compiler le projet pour vérifier qu'il n'y a aucune erreur TypeScript.