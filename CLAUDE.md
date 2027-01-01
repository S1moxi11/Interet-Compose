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
- **Dessins :** SVG écrit en React pour le personnage et les scènes ; Blender, en ligne de commande, pour quinze images fixes (section 6).

## 3. Architecture des dossiers (Séparation stricte)
Ne jamais mélanger les calculs financiers et les composants d'interface (UI).

src/
├── core/                  # Moteur de simulation pur (zéro dépendance UI/React)
│   ├── engine.ts          # Boucle de jeu (passer au mois suivant, appliquer les effets)
│   ├── events.ts          # Événements : tirage, suites différées, effets des choix
│   ├── career.ts          # Marché de l'emploi, démarches professionnelles du joueur
│   ├── work.ts            # Salaire du mois, règles de chaque métier, moral habituel
│   ├── privateLife.ts     # Couple, enfants, logement, voiture : dépenses, moral, cartes possibles
│   ├── lifeActions.ts     # Décisions du joueur : logement, voiture, projets, garde-robe
│   ├── lifeEffects.ts     # Seul fichier qui change la vie privée, après un choix ou une carte
│   ├── mortgage.ts        # Crédits immobiliers, pour habiter comme pour louer
│   ├── character.ts       # Traits, vêtements et allure du personnage
│   ├── mood.ts            # Humeur lue sur son visage
│   ├── finance.ts         # Formules mathématiques (intérêts, inflation, crédits, impôts)
│   ├── savings.ts         # Versements et retraits du livret
│   ├── securities.ts      # Titres : compte-titres, PEA, moins-values
│   ├── autoInvest.ts      # Placement automatique de l'argent en trop, chaque mois
│   ├── business.ts        # Vie d'une entreprise (lancement, bénéfices, valeur, échec)
│   ├── market.ts          # Simulation des cours (volatilité, cycles économiques, krachs)
│   ├── wealth.ts          # Valeur des actifs, patrimoine net, indicateurs du joueur
│   ├── milestones.ts      # Caps de patrimoine, et mois où les gains dépassent l'épargne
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
│   ├── privateLife.json   # Logements, voitures, trains de vie, couple, enfants, projets
│   ├── character.json     # Traits du personnage
│   ├── wardrobe.json      # Vêtements et accessoires
│   ├── scenes.json        # Visuels des événements : catégories, et visages des rôles
│   ├── retirement.json    # Âge du bilan, règle des 4 %, portefeuille témoin
│   ├── wealth.json        # Réserves du placement automatique, caps de patrimoine
│   ├── glossary.json      # Explications des bulles « Comprendre »
│   └── hotels.json        # Villes, catégories, équipements, personnel, siège, vendeurs, concurrents
├── store/                 # État global du jeu et sauvegarde (LocalStorage / Fichier)
│   ├── gameStore.ts       # Partie en cours et actions du joueur
│   ├── saves.ts           # Version des sauvegardes, conversions, export et import
│   ├── privateLifeUpgrade.ts # Vie privée déduite du passé d'une ancienne partie
│   └── settingsStore.ts   # Réglages du joueur (son), gardés d'une partie à l'autre
├── dev/                   # demo.ts : partie d'essai ; Gallery.tsx : planche de tous les dessins
├── types/                 # Interfaces TypeScript partagées
│   └── index.ts
└── ui/                    # Composants visuels uniquement (affichent l'état, envoient des actions)
    ├── App.tsx            # Choisit entre la création du personnage et la partie en cours
    ├── Onboarding.tsx     # Création du personnage (nouvelle partie seulement)
    ├── Game.tsx           # Partie en cours : en-tête, onglets, fenêtres
    ├── Dashboard.tsx
    ├── EventModal.tsx
    ├── LifeLog.tsx        # Tiroir « Journal de vie »
    ├── AutoInvest.tsx     # Tiroir « Placement automatique »
    ├── Settings.tsx       # Tiroir « Réglages » : export, import, nouvelle partie
    ├── RetirementReport.tsx
    ├── Portfolio.tsx
    ├── *Text.ts           # Phrases écrites selon la partie : journal, carrière, placement (testées)
    ├── saveFile.ts        # Nom, téléchargement et lecture du fichier d'export
    ├── eventPreview.ts    # Ce qu'un choix va changer, en quelques mots
    ├── renders.ts         # Image 3D qui correspond à un logement, une voiture, un hôtel
    ├── chart.ts           # Géométrie des courbes (fonctions pures, testées)
    ├── sound.ts           # Choix et synthèse des sons (Web Audio API)
    ├── character/         # Personnage dessiné : visage, cheveux, tenues, proches, éditeur
    ├── profile/           # Tiroir du personnage : vie privée et garde-robe
    ├── scenes/            # Scènes animées : décors, objets (props/), invités, portrait de vie
    ├── hotels/            # Écrans du groupe hôtelier (annonces, fiche d'hôtel, siège, construction)
    └── components/        # Briques réutilisables (Button, Chart, Dialog, Explain, EventBadges...)

public/                    # Icône du jeu, manifeste d'installation, aperçu d'un lien partagé
public/assets/             # Images 3D (WebP, 60 ko au plus chacune)
tools/blender/             # Scripts qui les fabriquent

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

   - Chaque profil a aussi son logement, sa voiture et sa tenue : chambre étudiante, studio, ou trois-pièces et citadine. Ses dépenses comprennent déjà leur coût.
   - La régularité des revenus et la part comptée par la banque dépendent de `workStatus` (`WORK_RULES` dans `work.ts`). Le tirage des revenus variables garde la moyenne annoncée.
   - Les profils doivent rester équilibrés : à jeu prudent égal, des patrimoines médians proches à 20 ans et moins de 2 % de faillites. Refaire une simulation avant de changer leurs chiffres. Mesure sur 400 parties par profil, en euros du départ :

   | Patrimoine médian à 20 ans | Études | Premier CDI | Freelance |
   |---|---|---|---|
   | Joueur qui ne demande jamais rien | 217 000 € | 162 000 € | 209 000 € |
   | Joueur qui soigne sa carrière | 336 000 € | 257 000 € | 324 000 € |

   - L'objectif de vie (`goals.json`) ne change aucun calcul : il donne un cap, mesuré avec les mêmes `PlayerMetrics` que les niveaux. Une fois atteint, le joueur peut en viser un autre.

8. **Groupe hôtelier (niveaux 5 à 7) :** la fin de partie, sur le très long terme. Ses chiffres sont dans `hotels.json`.
   - **Comptes séparés :** le groupe a sa trésorerie, ses crédits et son impôt sur les sociétés, réglé en décembre. Le joueur reprend ses apports sans impôt ; le reste sort en dividendes imposés.
   - **Demande :** elle dépend de la ville, de la saison, du prix, de la note, du style, des équipements, de la notoriété du groupe et du cycle économique, le même que celui des marchés.
   - **Note et usure :** la note se rapproche chaque mois de ce que méritent les réglages. Un hôtel s'use et doit être rénové. En décembre, le guide donne 0 à 3 lauriers aux hôtels ouverts depuis au moins un an.
   - **Valeur :** un multiple du bénéfice normal, moins une part des travaux à prévoir. Un acheteur ou une banque juge l'hôtel seul, avec une gestion standard. Les prix exagèrent le cycle : une récession retire 36 % de la valeur, et chaque point de taux en plus 5 %.
   - **Crédits à taux variable :** taux du marché (3 % en temps normal, avec des vagues de plusieurs années) plus une marge de 1 %, qui monte jusqu'à 4 % quand la banque finance plus de 45 % de l'hôtel. Taux annuel / 12, comme tous les crédits. Elle prête au plus 70 % de la valeur, et seulement si le bénéfice couvre 1,4 fois la mensualité.
   - **Limites de la banque :** un découvert d'un demi-mois de recettes, et une dette nette (trésorerie déduite) de 75 % de la valeur des hôtels. Au-delà, elle prévient, patiente 3 mois, puis vend un hôtel par mois, 20 % sous son prix, jusqu'à être rassurée. Quand plus aucun ne vaut son crédit, elle liquide le groupe : le joueur garde ses biens personnels, perd 20 de moral et peut recommencer.
   - **Un risque visible avant de signer :** chaque choix de crédit montre ce que deviendrait la dette en récession, et la mensualité avec deux points de taux en plus. Le choix « Prudent » doit survivre à une récession dans toutes les villes de départ (testé). Sans réaction du joueur, une récession coule souvent un groupe endetté à 55 %, et toujours à 70 %.
   - **Équilibrage :** mesuré sur des parties de 50 ans, chez un joueur qui soigne aussi sa carrière : 66 parties pour la dette de 45 % et l'endettement avec réaction, 22 pour les autres styles. Refaire une simulation avant de changer les chiffres. La gestion soignée atteint les niveaux 5, 6 et 7 après 11, 18 et 31 ans de jeu, et l'objectif « Empire hôtelier » après 45 ans, neuf fois sur dix.
   - **S'endetter au maximum ne doit jamais battre une gestion soignée.** Comparer les deux sur les mêmes parties, car leurs médianes à 50 ans varient beaucoup d'une mesure à l'autre : l'endettement maximal y finit devant moins de quatre fois sur dix. Une partie sur dix y finit sous 0,4 M€, contre 13 M€ pour la gestion soignée.

   | Style de jeu | Faillites du groupe | Rendement annuel des apports, hors faillites | Patrimoine réel médian à 30, 40 et 50 ans |
   |---|---|---|---|
   | ETF, sans hôtel | | | 0,7 M€, 1,3 M€, 3,0 M€ |
   | Hôtels négligés | 23 % | 2 % | 0,4 M€, 0,7 M€, 1,0 M€ |
   | Réglages de base | 0 % | 10 % | 1,2 M€, 2,6 M€, 4,1 M€ |
   | Gestion soignée, sans crédit | 0 % | 10 % | 1,0 M€, 2,2 M€, 4,6 M€ |
   | Gestion soignée, dette de 45 % au plus | 0 % | 18 % | 1,8 M€, 6,0 M€, 41 M€ |
   | Endettement maximal, en répondant aux alertes | 27 % | 19 % | 1,7 M€, 2,8 M€, 5,6 M€ |
   | Endettement maximal, sans réagir | 77 % | 24 % | 0,5 M€, 0,5 M€, 1,4 M€ |

9. **Travail (`careers.json`) :** un salaire ne suit jamais les prix tout seul. C'est au joueur de le demander, dès le début de la partie.
   - **Prix du marché :** `marketSalary`, en euros du premier mois, est ce que le joueur gagnerait ailleurs. L'expérience l'augmente de 0,5 % par an jusqu'à 52 ans, et une formation de 4 %.
   - **Démarches :** augmentation une fois par an, changement d'entreprise tous les trois ans, tarifs ou plus gros clients pour un freelance, formation, petits boulots pendant les études. Plus le salaire est en retard sur le marché, plus les chances et la hausse sont grandes ; le moral et la conjoncture comptent aussi. L'écran montre les chances, le gain et le coût avant d'essayer.
   - **Effets :** `salaryRate` change le salaire, `skillRate` le prix du marché. Un diplôme change les deux.

10. **Ton entreprise (niveau 4) :** un vrai dilemme, décrit par `commitments` dans `assets.json`. La plupart y perdent un peu, quelques-uns y gagnent beaucoup, et le plein temps va plus haut comme plus bas. Mesure sur 1 600 vies, par rapport à la même vie sans entreprise :

   | | À côté de son travail | À plein temps |
   |---|---|---|
   | Salaire | 80 % pendant 18 mois, puis entier | Aucun, et la banque ne prête plus |
   | Moral habituel (60 sans entreprise) | 46 au lancement, puis 56 | 50 au lancement, puis 66 |
   | Bénéfice mensuel visé | 1 000 € | 3 900 € |
   | Fermetures avant 5 ans | 42 % | 32 % |
   | Patrimoine à 5 ans | ×0,88 en médiane, ×1,07 en moyenne | ×1,00 en médiane, ×1,37 en moyenne |
   | Patrimoine à 20 ans | ×0,98 en médiane, ×1,09 en moyenne | ×0,93 en médiane, ×1,47 en moyenne |

   - À plein temps, `workStatus` vaut `founder`. La fin de l'entreprise ramène à l'ancien métier : quatre mois à 40 % des revenus, puis 95 % du prix du marché.

11. **Événements (`events.json`, `hotelEvents.json`) :** 192 pour la vie, 51 pour les hôtels. En 50 ans, un joueur en vit environ 130, dont 75 différents.
   - **Rythme :** un tirage tous les cinq mois en moyenne (`MONTHLY_EVENT_PROBABILITY`), plus les suites. Dès qu'un hôtel est ouvert, six tirages sur dix lui reviennent (`HOTEL_EVENT_SHARE`) : les cartes de vie, bien plus nombreuses, chasseraient les siennes.
   - **Fraîcheur :** jamais deux fois de suite la même carte, tant qu'une autre est possible. Une carte vue attend `cooldownMonths` (`null` : une seule fois par partie), puis retrouve ses chances peu à peu, la moitié au bout de 60 mois.
   - **Suites :** l'issue d'un choix peut programmer un autre événement avec `followUps`, le plus souvent un à cinq ans plus tard. Une carte sans `weight` n'arrive que comme suite. Une seule suite par mois ; une suite devenue impossible est oubliée.
   - **Conditions :** métier, niveau, âge, moral, entreprise et toute la vie privée (règle 13). Chaque façon de vivre garde assez de cartes à elle : un test les compte. `minMarketGap` réserve les cartes de rattrapage de salaire à ceux qui gagnent bien moins que le marché.
   - **Honnêteté :** chaque choix doit pouvoir se défendre. Un piège se devine avant de répondre, et le texte de son issue donne la leçon.

12. **Bilan de retraite (`retirement.json`) :** le mois des 65 ans, une photo de toute la partie, sans l'arrêter.
   - **Comptes (`ledger`) :** l'argent versé et reçu par actif, les impôts, les frais et les intérêts, en euros du premier mois. Un gain s'entend donc après inflation.
   - **Portefeuille témoin :** il vit la même vie que le joueur (revenus, dépenses, événements), avec trois mois de dépenses sur le livret et tout le reste en ETF. Il garde son emploi si le joueur le quitte.
   - **Anciennes parties :** leurs comptes partent de leur conversion, et le bilan attend cinq ans de recul (`minMonths`).
   - Il n'y a pas de pension : après 65 ans, le salaire continue.

13. **Vie privée (`privateLife.json`) :** amour, enfants, logement, voiture, train de vie et chien. Le joueur la fait évoluer dans son profil ou par les cartes, et deux parties ne se ressemblent pas.
   - **Un budget calculé :** `getExpenseBreakdown` additionne le quotidien, le logement, la voiture, les enfants et le chien. Une carte ne touche jamais à ces montants : elle change la vie, et le budget suit.
   - **À deux :** la moitié du logement, 94 % du quotidien, et le revenu de l'autre compte pour un crédit. Un parent seul paie ses enfants moitié plus cher.
   - **Moral :** la vie privée ajoute ou retire 15 points au plus au moral habituel (`getPrivateMorale`).
   - **Honnêteté :** une décision qui engage chaque mois montre d'abord ce qu'il restera sur le compte (`nextBalance`, et `leadsTo` pour une naissance à venir).
   - **Un vrai choix, sans bonne réponse :** deux enfants divisent le patrimoine par deux et portent le moral vers 86. Mesure à 20 ans, sur 200 parties par profil, chez un joueur qui soigne sa carrière :

   | Façon de vivre | Études | Premier CDI | Freelance | Faillites |
   |---|---|---|---|---|
   | Célibataire économe | 374 000 € | 321 000 € | 361 000 € | 0 % |
   | Sans rien décider | 336 000 € | 257 000 € | 324 000 € | 0 % |
   | Entreprise à côté | 321 000 € | 258 000 € | 354 000 € | 0 à 1 % |
   | Vie de couple, parfois un enfant | 300 000 € | 226 000 € | 332 000 € | 0 % |
   | Deux enfants, propriétaire | 147 000 € | 112 000 € | 195 000 € | 0 % |
   | Grand train de vie | 119 000 € | 152 000 € | 129 000 € | 1 à 12 % |

14. **Personnage et garde-robe (`character.json`, `wardrobe.json`) :**
   - **Traits figés :** silhouette, peau, coiffure, couleur, yeux, barbe et lunettes se choisissent une fois (`chooseAppearance`). Ensuite, seul l'âge change le visage : des cheveux gris de 42 à 72 ans, et quelques rides.
   - **Garde-robe :** 26 pièces, de 15 € à 18 000 €, payées avec l'argent du jeu. Un achat ne se revend pas : il donne un peu de moral, puis de l'allure.
   - **Allure (`getStyleTier`, de 1 à 4) :** celle de la tenue, un cran de plus avec deux pièces plus chics qu'elle. Elle ajoute 0, 1, 3 ou 4 points aux chances, au travail comme en amour, et quelques cartes en dépendent (`minStyle`, `maxStyle`). Jamais davantage : un costume ne remplace pas une épargne.
   - **Humeur (`mood.ts`) :** serein, joyeux, pensif, stressé ou choqué. Elle se lit dans l'état de la partie et ne change aucun calcul.

15. **Placement automatique et caps (`wealth.json`) :** l'intérêt composé récompense celui qui place tôt et souvent. Le jeu rend ce geste facile, puis en montre l'effet.
   - **Placement automatique (`autoInvest.ts`) :** quand le mois passe, l'argent au-delà d'une réserve de ½ à 3 mois de dépenses part sur un seul placement, le livret ou un titre, dans le PEA s'il est ouvert. Mêmes prix, mêmes frais et mêmes plafonds qu'un achat à la main. Il ne vend rien et ne crée jamais de découvert.
   - **Jamais à la place du joueur :** un plafond atteint ou un PEA fermé le met en pause. L'avance rapide s'arrête, et un avis propose de choisir la suite. Quand un niveau ouvre la bourse, l'annonce rappelle aussi qu'il peut viser plus loin.
   - **Ni bonus, ni piège :** il épargne des gestes, pas des décisions. Mesure sur 240 vies menées jusqu'à 65 ans :

   | Façon de placer | Mois passés d'un appui | Placements à la main | Patrimoine réel médian |
   |---|---|---|---|
   | Jamais | 129 | 0 | 261 000 € |
   | À la main, à chaque arrêt de l'avance rapide | 137 | 130 | 971 000 € |
   | Automatique, en avance rapide | 137 | 2 | 962 000 € |
   | À la main, mois par mois | 504 | 473 | 1 055 000 € |
   | Automatique, mois par mois | 504 | 2 | 1 064 000 € |

   - **Épargne et gains :** `getSavedMoney` donne ce que le joueur a mis de côté, capital de départ compris : son compte courant, plus `ledger.invested`. Tout le reste du patrimoine, ses placements l'ont gagné. Ces sommes sont en euros de chaque époque, avant inflation, au contraire du bilan de retraite.
   - **Caps (`milestones.ts`) :** la première fois qu'une somme ronde est franchie, le journal dit en combien de temps, et ce que les placements y ont apporté. Une seule fois par partie, il salue aussi le mois où les gains dépassent l'épargne. Le capital de départ ne compte pas comme un exploit.

## 5. Conventions de code et flux de travail pour Claude
- **Data-Driven :** Ne jamais coder en dur un événement de vie ou un actif financier dans un fichier `.ts` ou `.tsx`. Toujours les ajouter dans `src/data/*.json`, et les lire par `GAME_DATA`.
- **Fonctions pures :** Toute fonction dans `src/core/` doit être déterministe (ou accepter un générateur/seed contrôlé) et testable unitairement.
- **Avant d'ajouter une nouvelle mécanique financière :** écrire d'abord ou en même temps le test unitaire dans `tests/` vérifiant les cas limites (solde à 0, plafond dépassé, découvert, krach).
- **Comptes du bilan :** l'argent qu'un actif reçoit ou rend passe par `recordFlow`, une dépense de vie par `recordLifeCash`. Une action qui les oublie fausse le bilan de retraite et la courbe du patrimoine, sans aucune erreur visible.
- **Zéro contradiction :** une carte ne tombe jamais sur une vie qui la dément. Tout ce que son texte suppose (un couple, un enfant, une voiture, un jardin) devient une condition. `tests/storyJudge.ts` relit chaque texte sans croire les conditions, dans des milliers de situations (`coherence.test.ts`) et tout au long de vies entières (`lives.test.ts`). Une carte qui parle d'une chose nouvelle y ajoute ses mots.
- **Vie privée :** `lifeEffects.ts` est le seul fichier qui la change. Dans les textes, `{partner}` et `{child}` deviennent des prénoms. Ne jamais supposer le genre du joueur, de son partenaire ou de ses enfants.
- **Montants dans les textes :** l'argent d'une carte suit les prix. Écrire « une belle somme » plutôt qu'un chiffre, qui serait faux vingt ans plus tard.
- **Ajouter une carte :** lui donner une `category`, dont elle prend le visuel, et si possible une `scene` à elle. Un test refuse une carte sans visuel, et un dessin qui ne sert à aucune carte.
- **Sauvegardes :** quand `GameState` change de forme, augmenter `SAVE_VERSION` et ajouter une étape à `UPGRADES` dans `saves.ts`, avec un test sur une ancienne sauvegarde figée (`tests/saves/version-8.json` est une vraie partie). Une ancienne partie se reprend toujours là où elle en était ; `player` vaut `null` si elle date d'avant la création de personnage, `character.appearance` tant que le joueur ne s'est pas dessiné, `hotelGroup` tant qu'il n'a pas fondé de groupe, et `saved` manque aux mois d'avant la version 9. La vie privée d'une partie d'avant la version 8 se déduit de son passé (`privateLifeUpgrade.ts`), sans changer son solde ni ses dépenses. Avant toute conversion, `gameStore.ts` copie l'original tel quel dans le navigateur, sous `<clé>-v<ancienne version>` : même impossible à reprendre, il n'est pas perdu.
- **Export et import :** le fichier contient la même chose que le navigateur. `parseSave` le convertit, le contrôle et lui fait passer un mois à blanc avant de proposer le remplacement. `sessionNumber` change quand une autre partie s'ouvre : l'écran repart alors de zéro, sans aucun son.
- **Événements d'hôtel :** `scope: "hotel"` vise un hôtel ouvert tiré au sort, `scope: "group"` les vise tous. Leurs effets passent par `hotel` (jamais par `cash`), et `nights` compte en nuits : le prix d'une nuit dans toutes les chambres concernées. `{hotel}` est remplacé par le nom de l'hôtel, contractions comprises (« au Quai Rambert »).
- **Avance rapide :** `advanceToNextNews` enchaîne les mois, un an au plus, et s'arrête à la première nouvelle. Tout nouvel événement marquant doit l'arrêter : une entrée du journal datée du mois suffit (`hasFreshMemory`).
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
- **Courbe du patrimoine :** la ligne grise est ce que le joueur a mis de côté. La surface qui la sépare du patrimoine est ce que ses placements ont gagné (émeraude) ou perdu (corail), et la légende donne les deux montants. Pas de pourcentage : un patrimoine grossit aussi de ce qu'on y ajoute.
- **Scènes :** chaque carte a la sienne, un décor, un objet et parfois une personne face au joueur, dans un cadre de 360 sur 156. Un objet tient dans un carré de 100, posé à 96, éclairé par la gauche. Il est gris (`kit.tsx`) ; seul ce qui compte prend `ACCENT` : émeraude pour une occasion, corail pour un coup dur, blanc le reste du temps. Une scène qui échoue disparaît sans bloquer la partie.
- **Personnage :** SVG dessiné couche par couche, le même partout. Ses couleurs naturelles (peau, cheveux, tissus) viennent des données, et sont la seule exception aux deux couleurs. Son humeur se lit dans l'en-tête et sur les cartes.
- **Schémas :** `BalanceBar` montre sous chaque choix ce qu'il laisse sur le compte ; `Projection`, ce que deviendrait une somme de chaque mois si elle était placée : dix ans pour une dépense, trente pour le placement automatique. Elle tient compte du plafond, et sa ligne est corail quand le placement perd de l'argent en général.
- **Images 3D :** quinze rendus Blender, pour les logements, les voitures, les hôtels et les lauriers. Même studio, mêmes gris mats, une seule touche émeraude, fond transparent, 60 ko au plus. Tout le reste est en SVG.
- **Icône :** une courbe blanche qui s'envole et son point émeraude (`public/icon.svg`). `icon.png`, pleine et sans coins, sert aux téléphones, qui la découpent ; `preview.png` illustre un lien partagé. Redessiner l'une demande de refaire les trois.
- **Événements :** leur `tone` se voit au premier regard. `routine` n'a ni couleur ni étiquette, `opportunity` a un filet et une étiquette émeraude, `crisis` un filet et une étiquette corail. La suite d'un ancien choix porte une étiquette grise. Ne donner `crisis` qu'à un vrai coup dur.
- **Bulles « Comprendre » :** un petit `?` gris, à côté des seules notions qui en ont besoin, jamais deux fois la même dans une carte. La bulle s'ouvre au-dessus de lui, sans cacher la valeur expliquée.
- **Mouvement :** court (0,2 à 0,9 s) et amorti (`ease-soft`). Les montants défilent avec `AnimatedNumber`. Toujours respecter `prefers-reduced-motion` : une boucle porte le préfixe `motion-safe:`.
- **Sons :** synthétisés dans `src/ui/sound.ts`, sans fichier audio, brefs et discrets. Le mois qui passe n'est qu'un choc feutré, dont la hauteur varie. Les sons marqués, un seul par mois au plus, sont réservés aux moments rares : gain ou perte d'au moins 10 % du patrimoine, niveau, objectif, cap de patrimoine, retraite, laurier (`desk`, la sonnette de réception, réservée aux hôtels), alerte de la banque, krach. Un son ne porte jamais seul une information : l'écran la montre aussi. Le bouton muet les coupe tous.
- **Historique :** le moteur enregistre chaque mois terminé dans `GameState.history` ; l'interface lit `getHistory()`, qui y ajoute la situation actuelle.

## 7. Commandes utiles
- `npm run dev` : Lancer le serveur de développement. Ajouter `?demo` à l'adresse ouvre une partie d'essai au niveau des hôtels, avec de quoi acheter une première auberge, enregistrée à part ; `?demo=new` la recommence.
- `?gallery` à la fin de l'adresse : la planche de tous les dessins (scènes, objets, décors, visages, tenues). Elle ne fait pas partie du jeu publié.
- `blender --background --factory-startup --python tools/blender/render.py -- car-city` : refaire une image 3D, ou toutes si aucun nom n'est donné. `GAME_DRAFTS=dossier` les envoie ailleurs pour comparer.
- `npm run test` : Lancer les tests unitaires du moteur financier.
- `npm run build` : Compiler le projet pour vérifier qu'il n'y a aucune erreur TypeScript.
- **Mise en ligne :** chaque push sur `main` lance les tests, puis publie le jeu sur https://s1moxi11.github.io/Interet-Compose/ (`.github/workflows/deploy.yml`). Le jeu y vit dans un sous-dossier : ne jamais écrire de chemin absolu (`/image.png`), sauf dans `index.html`, où Vite les rend relatifs.
