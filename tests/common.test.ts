import { describe, expect, it } from 'vitest';
import { clamp, nameHotel, normalizeName, pickWeighted, requireById } from '../src/core/common';
import { createRandom } from '../src/core/market';

describe('outils communs', () => {
  it('borne une valeur des deux côtés', () => {
    expect([clamp(-1, 0, 10), clamp(4, 0, 10), clamp(12, 0, 10)]).toEqual([0, 4, 10]);
  });

  it('signale une donnée absente au lieu de continuer sans elle', () => {
    expect(requireById([{ id: 'a' }], 'a')).toEqual({ id: 'a' });
    expect(() => requireById([{ id: 'a' }], 'b')).toThrow('b');
  });

  it('tire les éléments selon leur poids, jamais ceux de poids nul', () => {
    const random = createRandom(5);
    const items = [
      { id: 'never', weight: 0 },
      { id: 'rare', weight: 1 },
      { id: 'common', weight: 3 },
    ];
    const drawn = Array.from({ length: 4_000 }, () => pickWeighted(items, (i) => i.weight, random));
    const share = (id: string) => drawn.filter((item) => item.id === id).length / drawn.length;
    expect(share('never')).toBe(0);
    expect(share('rare')).toBeGreaterThan(0.22);
    expect(share('rare')).toBeLessThan(0.28);
  });

  it('nettoie un nom saisi : espaces superflus et excès de longueur', () => {
    expect(normalizeName('  Le   Grand \n Large ', 32)).toBe('Le Grand Large');
    expect(normalizeName('   ', 32)).toBe('');
    // La coupe ne laisse pas d'espace à la fin.
    expect(normalizeName('Maison Camille', 7)).toBe('Maison');
  });
});

describe('nameHotel : le nom d’un hôtel dans une phrase', () => {
  const at = (name: string) => nameHotel('Une nuit à {hotel}.', [{ name }]);
  const of = (name: string) => nameHotel('L’équipe de {hotel}.', [{ name }]);

  it('contracte les articles', () => {
    expect(at('Le Quai Rambert')).toBe('Une nuit au Quai Rambert.');
    expect(of('Le Quai Rambert')).toBe('L’équipe du Quai Rambert.');
    expect(at('Les Trois Cigognes')).toBe('Une nuit aux Trois Cigognes.');
    expect(of('Les Trois Cigognes')).toBe('L’équipe des Trois Cigognes.');
    expect(at('Au Bord de l’Ill')).toBe('Une nuit au Bord de l’Ill.');
  });

  it('garde « La », ajoute l’article d’« Hôtel » et élide devant une voyelle', () => {
    expect(at('La Marégraphe')).toBe('Une nuit à La Marégraphe.');
    expect(of('La Marégraphe')).toBe('L’équipe de La Marégraphe.');
    expect(at('Hôtel Canut')).toBe('Une nuit à l’Hôtel Canut.');
    expect(of('Hôtel Canut')).toBe('L’équipe de l’Hôtel Canut.');
    expect(of('Anemos')).toBe('L’équipe d’Anemos.');
    expect(of('Villa Riviera')).toBe('L’équipe de Villa Riviera.');
  });

  it('suit la place du nom dans la phrase', () => {
    const quai = [{ name: 'Le Quai Rambert' }];
    expect(nameHotel('{hotel} ouvre.', quai)).toBe('Le Quai Rambert ouvre.');
    expect(nameHotel('{hotel} ouvre.', [{ name: 'Hôtel Canut' }])).toBe('Hôtel Canut ouvre.');
    expect(nameHotel('À {hotel}, tout va bien.', quai)).toBe('Au Quai Rambert, tout va bien.');
    expect(nameHotel('Tu vends {hotel}', [{ name: 'Hôtel Canut' }])).toBe(
      'Tu vends l’Hôtel Canut',
    );
    // « monde » se termine par « de », mais n'est pas une préposition.
    expect(nameHotel('Le monde {hotel}', [{ name: 'Anemos' }])).toBe('Le monde Anemos');
  });

  it('remplace le nom partout et ne touche pas un texte sans hôtel', () => {
    expect(nameHotel('À {hotel}. L’avis de {hotel}.', [{ name: 'Le Port' }])).toBe(
      'Au Port. L’avis du Port.',
    );
    expect(nameHotel('Rien à signaler.', [{ name: 'Le Port' }])).toBe('Rien à signaler.');
    expect(nameHotel('À {hotel}.', [])).toBe('À {hotel}.');
  });

  it('accepte n’importe quel nom choisi par le joueur', () => {
    // Un « $& » serait remplacé par un texte naïf ; un nom d'un seul mot n'a rien à contracter.
    expect(at('Le $& Palace')).toBe('Une nuit au $& Palace.');
    expect(at('Le')).toBe('Une nuit à Le.');
    expect(of('42')).toBe('L’équipe de 42.');
  });
});
