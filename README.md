# Intérêt Composé

Un jeu de gestion de patrimoine et de choix de vie, au tour par tour. Tu pars d'un capital modeste, et chaque tour dure un mois. À toi de décider quoi faire de ton travail, de tes dépenses et de l'argent qui reste.

## [▶ Jouer dans le navigateur](https://s1moxi11.github.io/Interet-Compose/)

Gratuit, sans compte ni installation, sur ordinateur comme sur téléphone. Ta partie est enregistrée dans ton navigateur, et nulle part ailleurs : effacer les données du site l'efface aussi.

## Comment jouer

1. **Crée ton personnage.** Études avec bourse, premier CDI ou reconversion en freelance : chaque départ a ses forces et ses pièges.
2. **Choisis un objectif.** Sécurité, indépendance financière, empire immobilier ou empire hôtelier.
3. **Avance mois par mois.** Les prix augmentent, les marchés montent ou s'effondrent, et la vie s'en mêle : une panne de voiture, un licenciement, un petit héritage.
4. **Débloque de nouveaux placements** à mesure que ton patrimoine grandit.

| Niveau | Ce qui se débloque |
| :---: | --- |
| 1 | Compte courant et livret réglementé |
| 2 | ETF Monde et action d'une entreprise |
| 3 | Studio à louer, acheté à crédit |
| 4 | Cryptomonnaie et création d'entreprise |
| 5 | Groupe hôtelier, à commencer par une petite auberge |
| 6 | Hôtels 5 étoiles, construction et équipe de direction |
| 7 | Palaces et hôtels à l'étranger |

## Ce que tu y apprends

Les vrais mécanismes de l'argent, en les vivant : intérêts composés, inflation, diversification, effet de levier, impôts, et le lien entre risque et rendement. Les règles s'inspirent de la réalité française, en plus simple. C'est un jeu, pas un conseil en investissement.

## Lancer le jeu sur ton ordinateur

Il te faut [Node.js](https://nodejs.org/) 24 ou plus récent.

```bash
git clone https://github.com/S1moxi11/Interet-Compose.git
cd Interet-Compose
npm install
npm run dev
```

Ouvre ensuite <http://localhost:5173>. Pour essayer les hôtels sans attendre, ouvre plutôt <http://localhost:5173/?demo> : c'est une partie d'essai, enregistrée à part.

`npm run test` lance les tests, et `npm run build` compile le jeu.

## Technique

React, TypeScript, Vite, Tailwind CSS et Zustand. Le moteur de simulation (`src/core/`) est séparé de l'interface et vérifié par plus de 600 tests. Chaque changement poussé sur `main` est testé, puis mis en ligne automatiquement.

L'architecture et toutes les règles du jeu sont dans [`CLAUDE.md`](CLAUDE.md).
