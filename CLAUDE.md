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
│   ├── events.ts          # Événements : tirage, suites différées, effets des choix
│   ├── career.ts          # Revenus du travail, marché de l'emploi, démarches du joueur
│   ├── finance.ts         # Formules mathématiques (intérêts, inflation, crédits, impôts)
│   ├── securities.ts      # Titres : compte-titres, PEA, moins-values
│   ├── business.ts        # Vie d'une entreprise (lancement, bénéfices, valeur, échec)
│   ├── market.ts          # Simulation des cours (volatilité, cycles économiques, krachs)
│   ├── wealth.ts          # Valeur des actifs, patrimoine net, indicateurs du joueur
│   ├── ledger.ts          # Comptes de toute la partie, et portefeuille témoin
│   ├── retirement.ts      # Bilan de retraite
│   ├── unlocks.ts         # Vérification des conditions de déblocage des actifs
│   ├── gameData.ts        # Rassemble les JSON : seul point d'entrée des données du jeu
│   ├── hotel.ts           # Un hôtel : demande, prix, note, usure, travaux, valeur
│   ├── hotelMarket.ts     # Hôtels à vendre : annonces, audit, négociation
│   ├── hotelGroup.ts      # Le groupe : mois d'exploitation, crédits, impôt, lauriers, classement
│   ├── hotelActions.ts    # Décisions du joueur pour ses hôtels
│   └── common.ts          # Petites fonctions partagées par le moteur
├── data/                  # Données du jeu séparées du code (JSON)
│   ├── assets.json        # Définition des investissements (Livret, ETF, Immo, Crypto...)
│   ├── events.json        # Événements de vie et choix aléatoires ou scénarisés
│   ├── hotelEvents.json   # Événements des hôtels
│   ├── profiles.json      # Situations de départ du personnage
│   ├── goals.json         # Objectifs de vie et leurs conditions
│   ├── careers.json       # Expérience, chances et démarches professionnelles
│   ├── retirement.json    # Âge du bilan, règle des 4 %, portefeuille témoin
│   ├── glossary.json      # Explications des bulles « Comprendre »
│   └── hotels.json        # Villes, catégories, équipements, personnel, siège, vendeurs, concurrents
├── store/                 # État global du jeu et sauvegarde (LocalStorage / Fichier)
│   ├── gameStore.ts       # Partie en cours et actions du joueur
│   ├── saves.ts           # Version des sauvegardes, conversions, export et import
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
    ├── Settings.tsx       # Tiroir « Réglages » : export, import, nouvelle partie
    ├── RetirementReport.tsx
    ├── Portfolio.tsx
    ├── *Text.ts           # Phrases écrites selon la partie : journal, carrière, bilan (testées)
    ├── saveFile.ts        # Nom, téléchargement et lecture du fichier d'export
    ├── chart.ts           # Géométrie des courbes (fonctions pures, testées)
    ├── sound.ts           # Choix et synthèse des sons (Web Audio API)
    ├── hotels/            # Écrans du groupe hôtelier (annonces, fiche d'hôtel, siège, construction)
    └── components/        # Briques réutilisables (Button, Chart, Dialog, Explain, EventBadges...)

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
   - **Flat tax :** 31,4 % du gain, frais déduits, pour les titres, la crypto et l'entreprise.
   - **Moins-values :** une perte sur un titre coté se déduit des gains en bourse des 120 mois suivants, la plus ancienne d'abord (`offsetCapitalGain`). Une perte en crypto ne se déduit de rien.
   - **PEA (niveau 4) :** titres cotés seulement (`isListed`), et 150 000 € de versements en tout, même après un retrait. On y vend sans impôt. 60 mois après l'ouverture, un retrait n'est imposé qu'à 18,6 %, sur sa part de gain. Avant, sortir de l'argent ferme le plan, imposé à 31,4 %. Fermé à perte, il donne une moins-value.
   - Le patrimoine net compte les placements avant impôt : l'avantage du PEA ne se voit qu'à la vente. Il ajoute environ 2 % au patrimoine en 20 ans et 4 % en 50 ans.
6. **Progression par paliers (Déblocages) :**
   - **Niveau 1 (Départ) :** Compte courant, Livret épargne sécurisé, budget/dépenses de vie, Formation / Évolution de carrière.
   - **Niveau 2 :** ETF généraliste, Actions individuelles.
   - **Niveau 3 :** Immobilier locatif (avec effet de levier / crédit bancaire), SCPI.
   - **Niveau 4 :** PEA (optimisation fiscale), Création d'entreprise, Actifs alternatifs / Crypto.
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
   - Les profils doivent rester équilibrés : à jeu prudent égal, des patrimoines médians proches à 20 ans et moins de 2 % de faillites. Refaire une simulation avant de changer leurs chiffres. Mesure sur 400 parties par profil, en euros du départ :

   | Patrimoine médian à 20 ans | Études | Premier CDI | Freelance |
   |---|---|---|---|
   | Joueur qui ne demande jamais rien | 213 000 € | 152 000 € | 186 000 € |
   | Joueur qui soigne sa carrière | 332 000 € | 261 000 € | 301 000 € |

   - L'objectif de vie (`goals.json`) ne change aucun calcul : il donne un cap, mesuré avec les mêmes `PlayerMetrics` que les niveaux. Une fois atteint, le joueur peut en viser un autre.

8. **Groupe hôtelier (niveaux 5 à 7) :** la fin de partie, sur le très long terme. Ses chiffres sont dans `hotels.json`.
   - **Comptes séparés :** le groupe a sa trésorerie, ses crédits et son impôt sur les sociétés, réglé en décembre. Le joueur reprend ses apports sans impôt ; le reste sort en dividendes imposés.
   - **Demande :** elle dépend de la ville, de la saison, du prix, de la note, du style, des équipements, de la notoriété du groupe et du cycle économique, le même que celui des marchés.
   - **Note et usure :** la note se rapproche chaque mois de ce que méritent les réglages. Un hôtel s'use et doit être rénové. En décembre, le guide donne 0 à 3 lauriers aux hôtels ouverts depuis au moins un an.
   - **Valeur :** un multiple du bénéfice normal, moins une part des travaux à prévoir. Un acheteur ou une banque juge l'hôtel seul, avec une gestion standard. Les prix exagèrent le cycle : une récession retire 36 % de la valeur, et chaque point de taux en plus 5 %.
   - **Crédits à taux variable :** taux du marché (3 % en temps normal, avec des vagues de plusieurs années) plus une marge de 1 %, qui monte jusqu'à 4 % quand la banque finance plus de 45 % de l'hôtel. Taux annuel / 12, comme tous les crédits. Elle prête au plus 70 % de la valeur, et seulement si le bénéfice couvre 1,4 fois la mensualité.
   - **Limites de la banque :** un découvert d'un demi-mois de recettes, et une dette nette (trésorerie déduite) de 75 % de la valeur des hôtels. Au-delà, elle prévient, patiente 3 mois, puis vend un hôtel par mois, 20 % sous son prix, jusqu'à être rassurée. Quand plus aucun ne vaut son crédit, elle liquide le groupe : le joueur garde ses biens personnels, perd 20 de moral et peut recommencer.
   - **Un risque visible avant de signer :** chaque choix de crédit montre ce que deviendrait la dette en récession, et la mensualité avec deux points de taux en plus. Le choix « Prudent » doit survivre à une récession dans toutes les villes de départ (testé). Sans réaction du joueur, une récession coule souvent un groupe endetté à 55 %, et toujours à 70 %.
   - **Équilibrage :** mesuré sur des parties de 50 ans, chez un joueur qui soigne aussi sa carrière : 66 parties pour la dette de 45 % et l'endettement avec réaction, 22 pour les autres styles. Refaire une simulation avant de changer les chiffres. La gestion soignée atteint les niveaux 5, 6 et 7 vers 12, 18 et 31 ans, et l'objectif « Empire hôtelier » vers 46 ans, trois fois sur quatre.
   - **S'endetter au maximum ne doit jamais battre une gestion soignée.** Comparer les deux sur les mêmes parties, car leurs médianes sont trop proches : à 50 ans, l'endettement maximal finit devant moins d'une fois sur deux. Une partie sur dix y finit sous 0,4 M€, contre 7 M€ pour la gestion soignée.

   | Style de jeu | Faillites du groupe | Rendement annuel des apports, hors faillites | Patrimoine réel médian à 30, 40 et 50 ans |
   |---|---|---|---|
   | ETF, sans hôtel | | | 0,8 M€, 1,7 M€, 2,9 M€ |
   | Hôtels négligés | 18 % | 2 % | 0,4 M€, 0,7 M€, 0,9 M€ |
   | Réglages de base | 0 % | 9 % | 1,1 M€, 2,4 M€, 4,1 M€ |
   | Gestion soignée, sans crédit | 0 % | 9 % | 0,9 M€, 2,2 M€, 3,7 M€ |
   | Gestion soignée, dette de 45 % au plus | 2 % | 17 % | 1,7 M€, 5,0 M€, 26 M€ |
   | Endettement maximal, en répondant aux alertes | 29 % | 19 % | 1,5 M€, 3,8 M€, 29 M€ |
   | Endettement maximal, sans réagir | 73 % | 22 % | 0,4 M€, 0,8 M€, 1,7 M€ |

9. **Travail (`careers.json`) :** un salaire ne suit jamais les prix tout seul. C'est au joueur de le demander, dès le début de la partie.
   - **Prix du marché :** `marketSalary`, en euros du premier mois, est ce que le joueur gagnerait ailleurs. L'expérience l'augmente de 0,5 % par an jusqu'à 52 ans, et une formation de 4 %.
   - **Démarches :** augmentation une fois par an, changement d'entreprise tous les trois ans, tarifs ou plus gros clients pour un freelance, formation, petits boulots pendant les études. Plus le salaire est en retard sur le marché, plus les chances et la hausse sont grandes ; le moral et la conjoncture comptent aussi. L'écran montre les chances, le gain et le coût avant d'essayer.
   - **Effets :** `salaryRate` change le salaire, `skillRate` le prix du marché. Un diplôme change les deux.

10. **Ton entreprise (niveau 4) :** un vrai dilemme, décrit par `commitments` dans `assets.json`. La plupart y perdent un peu, quelques-uns y gagnent beaucoup, et le plein temps va plus haut comme plus bas. Mesure sur 400 vies, par rapport à la même vie sans entreprise :

   | | À côté de son travail | À plein temps |
   |---|---|---|
   | Salaire | 80 % pendant 18 mois, puis entier | Aucun, et la banque ne prête plus |
   | Moral habituel (60 sans entreprise) | 46 au lancement, puis 56 | 50 au lancement, puis 66 |
   | Bénéfice mensuel visé | 1 000 € | 3 900 € |
   | Fermetures avant 5 ans | 38 % | 28 % |
   | Patrimoine à 5 ans | ×0,90 en médiane, ×1,18 en moyenne | ×0,93 en médiane, ×1,32 en moyenne |
   | Patrimoine à 20 ans | ×1,01 en médiane, ×1,16 en moyenne | ×0,87 en médiane, ×1,40 en moyenne |

   - À plein temps, `workStatus` vaut `founder`. La fin de l'entreprise ramène à l'ancien métier : quatre mois à 40 % des revenus, puis 95 % du prix du marché.

11. **Événements (`events.json`, `hotelEvents.json`) :** 96 pour la vie, 51 pour les hôtels. En 50 ans, un joueur en vit environ 130, dont 65 différents.
   - **Rythme :** un tirage tous les cinq mois en moyenne (`MONTHLY_EVENT_PROBABILITY`), plus les suites.
   - **Fraîcheur :** jamais deux fois de suite la même carte, tant qu'une autre est possible. Une carte vue attend `cooldownMonths` (`null` : une seule fois par partie), puis retrouve ses chances peu à peu, la moitié au bout de 60 mois.
   - **Suites :** l'issue d'un choix peut programmer un autre événement avec `followUps`, le plus souvent un à cinq ans plus tard. Une carte sans `weight` n'arrive que comme suite. Une seule suite par mois ; une suite devenue impossible est oubliée.
   - **Conditions :** métier, niveau, âge, moral, entreprise. `minMarketGap` réserve les cartes de rattrapage de salaire à ceux qui gagnent bien moins que le marché.
   - **Honnêteté :** chaque choix doit pouvoir se défendre. Un piège se devine avant de répondre, et le texte de son issue donne la leçon.

12. **Bilan de retraite (`retirement.json`) :** le mois des 65 ans, une photo de toute la partie, sans l'arrêter.
   - **Comptes (`ledger`) :** l'argent versé et reçu par actif, les impôts, les frais et les intérêts, en euros du premier mois. Un gain s'entend donc après inflation.
   - **Portefeuille témoin :** il vit la même vie que le joueur (revenus, dépenses, événements), avec trois mois de dépenses sur le livret et tout le reste en ETF. Il garde son emploi si le joueur le quitte.
   - **Anciennes parties :** leurs comptes partent de leur conversion, et le bilan attend cinq ans de recul (`minMonths`).
   - Il n'y a pas de pension : après 65 ans, le salaire continue.

## 5. Conventions de code et flux de travail pour Claude
- **Data-Driven :** Ne jamais coder en dur un événement de vie ou un actif financier dans un fichier `.ts` ou `.tsx`. Toujours les ajouter dans `src/data/*.json`, et les lire par `GAME_DATA`.
- **Fonctions pures :** Toute fonction dans `src/core/` doit être déterministe (ou accepter un générateur/seed contrôlé) et testable unitairement.
- **Avant d'ajouter une nouvelle mécanique financière :** écrire d'abord ou en même temps le test unitaire dans `tests/` vérifiant les cas limites (solde à 0, plafond dépassé, découvert, krach).
- **Comptes du bilan :** l'argent qu'un actif reçoit ou rend passe par `recordFlow`, une dépense de vie par `recordLifeCash`. Une action qui les oublie fausse le bilan de retraite sans aucune erreur visible.
- **Sauvegardes :** quand `GameState` change de forme, augmenter `SAVE_VERSION` et ajouter une étape à `UPGRADES` dans `saves.ts`, avec un test sur une ancienne sauvegarde figée. Une ancienne partie se reprend toujours là où elle en était ; `player` vaut `null` si elle date d'avant la création de personnage, `hotelGroup` tant que le joueur n'a pas fondé de groupe.
- **Export et import :** le fichier contient la même chose que le navigateur. `parseSave` le convertit, le contrôle et lui fait passer un mois à blanc avant de proposer le remplacement. `sessionNumber` change quand une autre partie s'ouvre : l'écran repart alors de zéro, sans aucun son.
- **Événements d'hôtel :** `scope: "hotel"` vise un hôtel ouvert tiré au sort, `scope: "group"` les vise tous. Leurs effets passent par `hotel` (jamais par `cash`), et `nights` compte en nuits : le prix d'une nuit dans toutes les chambres concernées. `{hotel}` est remplacé par le nom de l'hôtel, contractions comprises (« au Quai Rambert »).
- **Avance rapide :** `advanceToNextNews` enchaîne les mois, un an au plus, et s'arrête à la première nouvelle. Tout nouvel événement marquant doit l'arrêter.
- **Nouvelles du mois :** `MonthNews` et `BankNotice` s'affichent sur le tableau de bord et dans l'onglet « Hôtels ». Une mauvaise nouvelle ne doit jamais dépendre de l'onglet ouvert.
- **Typographie des textes :** dans `data/*.json`, espace insécable avant `: ; ? ! % » €` et après `«`.
- **Journal de vie :** le moteur ajoute des entrées typées à `GameState.journal` (jamais de texte d'interface). Pour qu'un événement de vie y laisse une trace, donner un champ `memory` à l'un de ses effets. N'y mettre que des moments marquants.
- **Notions expliquées :** `<Label term="…">` ajoute le `?` d'une notion de `glossary.json` à côté d'un libellé. Deux phrases au plus, et un test vérifie que leurs chiffres suivent les règles du jeu.
- **Simplicité d'abord :** Ne pas ajouter de librairies externes lourdes sans justification. Privilégier des interfaces claires et réactives (mobile-first).
- **Langue :** Le code (noms de variables, fonctions, types) est en **anglais**. L'interface visible par le joueur, les textes de `data/*.json` et les commentaires métier complexes sont en **français**.

## 6. Direction artistique
Référence : Trade Republic. Minimaliste, chic, épuré. En cas de doute, enlever plutôt qu'ajouter.

- **Couleurs :** définies une seule fois dans `src/index.css` (`@theme`). Ne jamais écrire un code couleur dans un composant.
  - Fond `canvas` #0B0B0C, cartes `card` #141416, surfaces posées sur une carte `raised` #1E1E21, bordures fines `line` #262629.
  - Texte `ink` #F5F5F7, texte secondaire `ink-soft` #9B9BA3.
  - `gain` émeraude #14B88A et `loss` corail #FF5A4F sont les **deux seules couleurs** : elles signalent un gain, une occasion, une perte ou un danger, jamais une décoration. Le signe + ou − (ou un texte) accompagne toujours la couleur.
  - Le bouton principal est blanc sur noir. Un seul par vue.
- **Typographie :** Geist, embarquée dans le jeu. Graisses 400, 500 et 600 seulement. Le patrimoine net est le plus grand élément de l'écran. Tous les montants utilisent `tabular-nums` et les fonctions de `src/ui/format.ts`.
- **Mise en page :** mobile d'abord (375 px), beaucoup d'espace, cartes `rounded-3xl`, boutons en pilule de 44 px de haut minimum. Les actifs forment une liste de lignes qui s'ouvrent d'un appui.
- **Courbes :** SVG maison, sans librairie. Ligne de 2 px, dégradé léger dessous, ni grille ni axe des montants. La couleur suit la variation sur la durée affichée. Toute courbe se lit au doigt, à la souris et au clavier.
- **Événements :** leur `tone` se voit au premier regard. `routine` n'a ni couleur ni étiquette, `opportunity` a un filet et une étiquette émeraude, `crisis` un filet et une étiquette corail. La suite d'un ancien choix porte une étiquette grise. Ne donner `crisis` qu'à un vrai coup dur.
- **Bulles « Comprendre » :** un petit `?` gris, à côté des seules notions qui en ont besoin, jamais deux fois la même dans une carte. La bulle s'ouvre au-dessus de lui, sans cacher la valeur expliquée.
- **Mouvement :** court (0,2 à 0,9 s) et amorti (`ease-soft`). Les montants défilent avec `AnimatedNumber`. Toujours respecter `prefers-reduced-motion`.
- **Sons :** synthétisés dans `src/ui/sound.ts`, sans fichier audio, brefs et discrets. Le mois qui passe n'est qu'un choc feutré, dont la hauteur varie. Les sons marqués, un seul par mois au plus, sont réservés aux moments rares : gain ou perte d'au moins 10 % du patrimoine, niveau, objectif, retraite, laurier (`desk`, la sonnette de réception, réservée aux hôtels), alerte de la banque, krach. Un son ne porte jamais seul une information : l'écran la montre aussi. Le bouton muet les coupe tous.
- **Historique :** le moteur enregistre chaque mois terminé dans `GameState.history` ; l'interface lit `getHistory()`, qui y ajoute la situation actuelle.

## 7. Commandes utiles
- `npm run dev` : Lancer le serveur de développement. Ajouter `?demo` à l'adresse ouvre une partie d'essai au niveau des hôtels, avec de quoi acheter une première auberge, enregistrée à part ; `?demo=new` la recommence.
- `npm run test` : Lancer les tests unitaires du moteur financier.
- `npm run build` : Compiler le projet pour vérifier qu'il n'y a aucune erreur TypeScript.
- **Mise en ligne :** chaque push sur `main` lance les tests, puis publie le jeu sur https://s1moxi11.github.io/Interet-Compose/ (`.github/workflows/deploy.yml`). Le jeu y vit dans un sous-dossier : ne jamais écrire de chemin absolu (`/image.png`).
