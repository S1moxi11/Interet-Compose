# Intérêt Composé

Un jeu de gestion de patrimoine et de choix de vie, au tour par tour. Tu pars d'un capital modeste, et chaque tour dure un mois. À toi de décider quoi faire de ton travail, de tes dépenses et de l'argent qui reste.

## [▶ Jouer dans le navigateur](https://s1moxi11.github.io/Interet-Compose/)

Gratuit, sans compte ni installation, sur ordinateur comme sur téléphone. Ta partie est enregistrée dans ton navigateur, et nulle part ailleurs : effacer les données du site l'efface aussi. Dans les réglages, tu peux l'exporter dans un fichier, pour la mettre à l'abri ou la continuer sur un autre appareil.

## Comment jouer

1. **Crée ton personnage.** Donne-lui un prénom et un visage, puis un départ : études avec bourse, premier CDI ou reconversion en freelance. Chacun a ses forces et ses pièges. Ses traits ne changeront plus ; il vieillira avec toi.
2. **Choisis un objectif.** Sécurité, indépendance financière, empire immobilier ou empire hôtelier.
3. **Avance mois par mois.** Les prix augmentent, les marchés montent ou s'effondrent, et la vie s'en mêle : une panne de voiture, un licenciement, un petit héritage. Certains choix se rappellent à toi des années plus tard.
4. **Choisis ta vie.** Vivre à deux ou en solo, fonder une famille, louer ou acheter, prendre une voiture ou s'en passer, t'habiller en jean ou sur mesure : tout a un prix, et les événements suivent la vie que tu mènes.
5. **Fais avancer ta carrière.** Ton salaire ne suit pas les prix tout seul : demande une augmentation, change d'entreprise ou forme-toi.
6. **Débloque de nouveaux placements** à mesure que ton patrimoine grandit.
7. **Fais le bilan à 65 ans.** Ce qui a rapporté, ce que tu as payé, et ce qu'aurait donné la stratégie la plus simple. Puis continue aussi longtemps que tu veux.

| Niveau | Ce qui se débloque |
| :---: | --- |
| 1 | Compte courant et livret réglementé |
| 2 | ETF Monde et action d'une entreprise |
| 3 | Studio à louer, acheté à crédit |
| 4 | PEA, cryptomonnaie et création d'entreprise |
| 5 | Groupe hôtelier, à commencer par une petite auberge |
| 6 | Hôtels 5 étoiles, construction et équipe de direction |
| 7 | Palaces et hôtels à l'étranger |

## Ce que tu y apprends

Les vrais mécanismes de l'argent, en les vivant : intérêts composés, inflation, diversification, effet de levier, impôts, et le lien entre risque et rendement. Un petit « ? » explique les notions clés en deux phrases. Les règles s'inspirent de la réalité française, en plus simple. C'est un jeu, pas un conseil en investissement.

## Lancer le jeu sur ton ordinateur

Il te faut [Node.js](https://nodejs.org/) 24 ou plus récent.

```bash
git clone https://github.com/S1moxi11/Interet-Compose.git
cd Interet-Compose
npm install
npm run dev
```

Ouvre ensuite <http://localhost:5173>. Pour essayer les hôtels sans attendre, ouvre plutôt <http://localhost:5173/?demo> : c'est une partie d'essai, enregistrée à part. Et <http://localhost:5173/?gallery> montre tous les dessins du jeu sur une seule page.

`npm run test` lance les tests, et `npm run build` compile le jeu.

## Technique

React, TypeScript, Vite, Tailwind CSS et Zustand. Les personnages et les scènes des 243 événements sont dessinés en SVG ; quinze images de logements, de voitures, d'hôtels et de lauriers viennent de Blender (`tools/blender/`). Le moteur de simulation (`src/core/`) est séparé de l'interface et vérifié par plus de 1 100 tests. Chaque changement poussé sur `main` est testé, puis mis en ligne automatiquement.

L'architecture et toutes les règles du jeu sont dans [`CLAUDE.md`](CLAUDE.md).
