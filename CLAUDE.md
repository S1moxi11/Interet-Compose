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
│   ├── unlocks.ts         # Vérification des conditions de déblocage des actifs
│   ├── hotel.ts           # Un hôtel : demande, prix, note, usure, travaux, valeur
│   ├── hotelMarket.ts     # Hôtels à vendre : annonces, audit, négociation
│   ├── hotelGroup.ts      # Le groupe : mois d'exploitation, crédits, impôt, lauriers, classement
│   ├── hotelActions.ts    # Décisions du joueur pour ses hôtels
│   └── common.ts          # Petites fonctions partagées par le moteur
├── data/                  # Données du jeu séparées du code (JSON)
│   ├── assets.json        # Définition des investissements (Livret, ETF, Immo, Crypto...)
│   ├── events.json        # Événements de vie et choix aléatoires ou scénarisés
│   ├── profiles.json      # Situations de départ du personnage
│   ├── goals.json         # Objectifs de vie et leurs conditions
│   ├── hotels.json        # Villes, catégories, équipements, personnel, siège, vendeurs, concurrents
│   └── careers.json       # Métiers, salaires, évolutions
├── store/                 # État global du jeu et sauvegarde (LocalStorage / Fichier)
│   ├── gameStore.ts       # Partie en cours, sauvegarde versionnée et migrations
│   └── settingsStore.ts   # Réglages du joueur (son), gardés d'une partie à l'autre
├── dev/demo.ts            # Partie d'essai au niveau des hôtels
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
    ├── hotels/            # Écrans du groupe hôtelier (annonces, fiche d'hôtel, siège, construction)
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
   - **Niveau 5 (84 mois et 160 000 € de patrimoine) :** Groupe hôtelier, de 2 à 4 étoiles, dans cinq villes.
   - **Niveau 6 (3 hôtels, note moyenne de 8) :** 5 étoiles, construction, équipe de direction, trois villes de plus.
   - **Niveau 7 (80 chambres, note moyenne de 8,4) :** Palaces et quatre villes à l'étranger.

7. **Situation de départ :** le profil choisi (`profiles.json`) fixe le capital, les revenus, les dépenses, le moral et l'âge. Ses bonus et malus sont des effets, comme ceux des événements (immédiats, différés ou temporaires).

   | Profil | Capital | Revenus / mois | Dépenses / mois | Bonus | Malus |
   |---|---|---|---|---|---|
   | Études avec bourse (20 ans) | 900 € | 1 050 € | 850 € | Diplôme au mois 24 : revenus × 2,05 | Ensuite +520 € de dépenses par mois ; aucun crédit avant le diplôme |
   | Premier CDI (23 ans) | 1 500 € | 1 800 € | 1 220 € | Revenus fixes, comptés à 100 % par la banque | Prêt étudiant de 80 € par mois pendant 36 mois |
   | Reconversion en freelance (34 ans) | 12 000 € | 2 300 € en moyenne | 1 550 € | Capital de départ | Revenus tirés au sort chaque mois, comptés à 70 % par la banque |

   - La régularité des revenus et la part comptée par la banque dépendent de `workStatus` (`WORK_RULES` dans `engine.ts`). Le tirage des revenus variables garde la moyenne annoncée.
   - Les profils doivent rester équilibrés : à jeu prudent égal, des patrimoines médians proches à 20 ans et moins de 2 % de faillites. Refaire une simulation avant de changer leurs chiffres.
   - L'objectif de vie (`goals.json`) ne change aucun calcul : il donne un cap, mesuré avec les mêmes `PlayerMetrics` que les niveaux. Une fois atteint, le joueur peut en viser un autre.

8. **Groupe hôtelier (niveaux 5 à 7) :** la fin de partie, sur le très long terme. Ses chiffres sont dans `hotels.json`.
   - **Comptes séparés :** le groupe a sa trésorerie, ses crédits et son impôt sur les sociétés, réglé en décembre. Le joueur reprend ses apports sans impôt ; le reste sort en dividendes imposés.
   - **Demande :** elle dépend de la ville, de la saison, du prix, de la note, du style, des équipements, de la notoriété du groupe et du cycle économique, le même que celui des marchés.
   - **Note et usure :** la note se rapproche chaque mois de ce que méritent les réglages. Un hôtel s'use et doit être rénové. En décembre, le guide donne 0 à 3 lauriers aux hôtels ouverts depuis au moins un an.
   - **Valeur :** un multiple du bénéfice normal, moins une part des travaux à prévoir. Un acheteur ou une banque juge l'hôtel seul, avec une gestion standard. Les prix exagèrent le cycle : une récession retire 36 % de la valeur, et chaque point de taux en plus 5 %.
   - **Crédits à taux variable :** taux du marché (3 % en temps normal, avec des vagues de plusieurs années) plus une marge de 1 %, qui monte jusqu'à 4 % quand la banque finance plus de 45 % de l'hôtel. Taux annuel / 12, comme tous les crédits. Elle prête au plus 70 % de la valeur, et seulement si le bénéfice couvre 1,4 fois la mensualité.
   - **Limites de la banque :** un découvert d'un demi-mois de recettes, et une dette nette (trésorerie déduite) de 75 % de la valeur des hôtels. Au-delà, elle prévient, patiente 3 mois, puis vend un hôtel par mois, 20 % sous son prix, jusqu'à être rassurée. Quand plus aucun ne vaut son crédit, elle liquide le groupe : le joueur garde ses biens personnels, perd 20 de moral et peut recommencer.
   - **Un risque visible avant de signer :** chaque choix de crédit montre ce que deviendrait la dette en récession, et la mensualité avec deux points de taux en plus. Le choix « Prudent » doit survivre à une récession dans toutes les villes de départ (testé). Sans réaction du joueur, une récession coule souvent un groupe endetté à 55 %, et toujours à 70 %.
   - **Équilibrage :** mesuré sur 22 parties de 50 ans par style de jeu. Refaire une simulation avant de changer les chiffres. S'endetter au maximum ne doit jamais battre une gestion soignée. Celle-ci atteint les niveaux 5, 6 et 7 vers 13, 20 et 33 ans, et l'objectif « Empire hôtelier » vers 49 ans, une fois sur deux.

   | Style de jeu | Faillites du groupe | Rendement annuel des apports, hors faillites | Patrimoine réel médian à 30, 40 et 50 ans |
   |---|---|---|---|
   | ETF, sans hôtel | | | 0,5 M€, 0,9 M€, 2,2 M€ |
   | Hôtels négligés | 23 % | 3 % | 0,3 M€, 0,5 M€, 0,6 M€ |
   | Réglages de base | 0 % | 10 % | 0,9 M€, 1,8 M€, 3,0 M€ |
   | Gestion soignée, sans crédit | 0 % | 9 % | 0,6 M€, 1,3 M€, 2,4 M€ |
   | Gestion soignée, dette de 45 % au plus | 0 % | 16 % | 1,1 M€, 3,3 M€, 14,7 M€ |
   | Endettement maximal, en répondant aux alertes | 9 % | 13 % | 0,7 M€, 1,9 M€, 3,7 M€ |
   | Endettement maximal, sans réagir | 82 % | 23 % | 0,2 M€, 0,3 M€, 0,8 M€ |

## 5. Conventions de code et flux de travail pour Claude
- **Data-Driven :** Ne jamais coder en dur un événement de vie ou un actif financier dans un fichier `.ts` ou `.tsx`. Toujours les ajouter dans `src/data/*.json`.
- **Fonctions pures :** Toute fonction dans `src/core/` doit être déterministe (ou accepter un générateur/seed contrôlé) et testable unitairement.
- **Avant d'ajouter une nouvelle mécanique financière :** écrire d'abord ou en même temps le test unitaire dans `tests/` vérifiant les cas limites (solde à 0, plafond dépassé, découvert, krach).
- **Sauvegardes :** quand `GameState` change de forme, augmenter `SAVE_VERSION` et ajouter une étape à `UPGRADES` dans `gameStore.ts`, avec un test sur une ancienne sauvegarde figée. Une ancienne partie se reprend toujours là où elle en était ; `player` vaut `null` si elle date d'avant la création de personnage, `hotelGroup` tant que le joueur n'a pas fondé de groupe.
- **Événements d'hôtel :** `scope: "hotel"` vise un hôtel ouvert tiré au sort, `scope: "group"` les vise tous. Leurs effets passent par `hotel` (jamais par `cash`), et `nights` compte en nuits : le prix d'une nuit dans toutes les chambres concernées. `{hotel}` est remplacé par le nom de l'hôtel, contractions comprises (« au Quai Rambert »).
- **Avance rapide :** `advanceToNextNews` enchaîne les mois, un an au plus, et s'arrête à la première nouvelle. Tout nouvel événement marquant doit l'arrêter.
- **Nouvelles du mois :** `MonthNews` et `BankNotice` s'affichent sur le tableau de bord et dans l'onglet « Hôtels ». Une mauvaise nouvelle ne doit jamais dépendre de l'onglet ouvert.
- **Typographie des textes :** dans `data/*.json`, espace insécable avant `: ; ? ! % » €` et après `«`.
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
- **Sons :** synthétisés dans `src/ui/sound.ts`, sans fichier audio, brefs et discrets. La sonnette de réception (`desk`) est réservée aux hôtels. Un son ne porte jamais seul une information : l'écran la montre aussi. Le bouton muet les coupe tous.
- **Historique :** le moteur enregistre chaque mois terminé dans `GameState.history` ; l'interface lit `getHistory()`, qui y ajoute la situation actuelle.

## 7. Commandes utiles
- `npm run dev` : Lancer le serveur de développement. Ajouter `?demo` à l'adresse ouvre une partie d'essai au niveau des hôtels, avec de quoi acheter une première auberge, enregistrée à part ; `?demo=new` la recommence.
- `npm run test` : Lancer les tests unitaires du moteur financier.
- `npm run build` : Compiler le projet pour vérifier qu'il n'y a aucune erreur TypeScript.
- **Mise en ligne :** chaque push sur `main` lance les tests, puis publie le jeu sur https://s1moxi11.github.io/Interet-Compose/ (`.github/workflows/deploy.yml`). Le jeu y vit dans un sous-dossier : ne jamais écrire de chemin absolu (`/image.png`).
