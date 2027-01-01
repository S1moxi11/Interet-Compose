<div align="center">

# 💶 Intérêt Composé

**Pars d’un petit capital, fais tes choix de vie, et découvre ce que le temps fait à ton argent.**

<img alt="React 19" src="https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react&logoColor=61dafb">
<img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178c6?style=for-the-badge&logo=typescript&logoColor=white">
<img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white">
<img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-0ea5e9?style=for-the-badge&logo=tailwindcss&logoColor=white">
<img alt="Vitest 1235 tests" src="https://img.shields.io/badge/Vitest-1235_tests-6e9f18?style=for-the-badge&logo=vitest&logoColor=white">

<a href="https://s1moxi11.github.io/Interet-Compose/"><img alt="▶ Jouer en ligne" src="https://img.shields.io/badge/▶_Jouer_en_ligne-0f766e?style=for-the-badge&logo=githubpages&logoColor=white" height="44"></a>

[s1moxi11.github.io/Interet-Compose/](https://s1moxi11.github.io/Interet-Compose/)

<a href="https://s1moxi11.github.io/Interet-Compose/"><img src="assets/hero.webp" alt="Tableau de bord du jeu : patrimoine net, courbe et placements" width="100%"></a>

[Présentation](#présentation) · [Fonctionnalités](#fonctionnalités-principales) · [Stack](#stack-technique) · [Installation](#installation--lancement)

</div>

## Présentation

Intérêt Composé est un jeu de gestion de patrimoine au tour par tour, où chaque tour dure un mois. Salaire, logement, couple, crédit, placements : tu décides, le marché et la vie répondent. À 65 ans, le jeu fait le bilan et le compare à la stratégie la plus simple.

Il est gratuit, sans compte ni installation, sur ordinateur comme sur téléphone. La partie est enregistrée dans ton navigateur et s’exporte dans un fichier.

<table>
<tr>
<td width="33%" align="center"><img src="assets/personnage.webp" alt="Crée ton personnage"><br><sub>Crée ton personnage</sub></td>
<td width="33%" align="center"><img src="assets/evenement.webp" alt="Réagis aux événements"><br><sub>Réagis aux événements</sub></td>
<td width="33%" align="center"><img src="assets/garde-robe.webp" alt="Habille-le, à tes frais"><br><sub>Habille-le, à tes frais</sub></td>
</tr>
</table>

## Fonctionnalités principales

- 🧑 **Un personnage à toi** : visage, prénom et départ au choix (études avec bourse, premier CDI, reconversion en freelance). Il vieillit avec toi.
- 🎲 **243 événements illustrés** : panne, licenciement, héritage, arnaque… Certains choix reviennent des années plus tard.
- 📈 **Un vrai marché** : inflation, cycles, krachs, impôts et crédits inspirés des règles françaises, en plus simple.
- 🌱 **L’intérêt composé sous tes yeux** : la courbe sépare ce que tu as mis de côté de ce que tes placements ont gagné, et l’argent en trop peut se placer tout seul chaque mois.
- 💼 **Une carrière** : augmentation, changement d’entreprise, formation.
- 🎯 **Quatre objectifs** : sécurité, indépendance financière, empire immobilier ou empire hôtelier.
- 💡 **Des explications courtes** : un « ? » éclaire chaque notion clé.

### Ce qui se débloque

| Niveau | Ce qui se débloque |
| :---: | --- |
| 1 | Compte courant et livret réglementé |
| 2 | ETF Monde et action d'une entreprise |
| 3 | Studio à louer, acheté à crédit |
| 4 | PEA, cryptomonnaie et création d'entreprise |
| 5 | Groupe hôtelier, à commencer par une petite auberge |
| 6 | Hôtels 5 étoiles, construction et équipe de direction |
| 7 | Palaces et hôtels à l'étranger |

> C’est un jeu, pas un conseil en investissement.

## Stack technique

| Domaine | Outils |
| --- | --- |
| Interface | React 19, TypeScript, Tailwind CSS 4 |
| État et sauvegarde | Zustand, `localStorage` |
| Moteur | TypeScript pur dans `src/core/`, séparé de l’interface |
| Données | JSON dans `src/data/` |
| Visuels | Personnages et scènes en SVG, 15 images rendues avec Blender |
| Qualité et mise en ligne | Vitest, GitHub Actions, GitHub Pages |

L’architecture et toutes les règles du jeu sont décrites dans [`CLAUDE.md`](CLAUDE.md).

## Installation & Lancement

Il faut [Node.js](https://nodejs.org/) 24 ou plus récent.

```bash
git clone https://github.com/S1moxi11/Interet-Compose.git
cd Interet-Compose
npm install
npm run dev
```

Le jeu s’ouvre sur <http://localhost:5173>.

| Commande ou adresse | Effet |
| --- | --- |
| `npm run test` | Lance les tests |
| `npm run build` | Vérifie les types et compile le jeu |
| <http://localhost:5173/?demo> | Partie d’essai déjà avancée, enregistrée à part |
| <http://localhost:5173/?gallery> | Tous les dessins du jeu sur une page |
