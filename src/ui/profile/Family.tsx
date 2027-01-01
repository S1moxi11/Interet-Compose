import type { ReactNode } from 'react';
import { getAge } from '../../core/common';
import { getChildAge, getChildrenAtHome } from '../../core/privateLife';
import type { GameState } from '../../types';
import { Dog } from '../character/Dog';
import { BACKDROP, PlayerPortrait, Portrait } from '../character/Portrait';
import { getChildLook, getPartnerLook } from '../character/relatives';
import { describeChildAge, describeHousehold } from './profileText';

const FACE = 'size-16 rounded-full';

/** Tous ceux qui partagent la vie du joueur, chacun avec son visage. */
export function Family({ game }: { game: GameState }) {
  const { privateLife, character, player, month, startAge } = game;
  const age = getAge(month, startAge);
  const atHome = getChildrenAtHome(game);
  return (
    <section aria-label="Ton foyer">
      <ul className="flex flex-wrap gap-x-4 gap-y-5">
        <Member name={player?.firstName ?? 'Toi'} caption={`${age} ans`}>
          <PlayerPortrait game={game} framing="face" isAnimated className={FACE} />
        </Member>
        {privateLife.partner && (
          <Member name={privateLife.partner} caption={PARTNER_CAPTIONS[privateLife.love]}>
            <Portrait
              look={getPartnerLook(privateLife.partner, age)}
              framing="face"
              className={FACE}
            />
          </Member>
        )}
        {privateLife.children.map((child) => (
          <Member
            key={`${child.firstName}-${child.birthMonth}`}
            name={child.firstName}
            caption={
              atHome.includes(child)
                ? describeChildAge(child, month)
                : `${getChildAge(child, month)} ans, chez soi`
            }
          >
            <Portrait
              look={getChildLook(child.firstName, getChildAge(child, month), character.appearance)}
              framing="face"
              className={FACE}
            />
          </Member>
        ))}
        {privateLife.dogSince !== null && (
          <Member name="Ton chien" caption="fidèle">
            <span className={`block ${BACKDROP} ${FACE}`}>
              <Dog className="size-full" />
            </span>
          </Member>
        )}
      </ul>
      <p className="mt-5 text-sm text-pretty text-ink-soft">{describeHousehold(game)}</p>
    </section>
  );
}

const PARTNER_CAPTIONS = {
  single: '',
  dating: 'chacun chez soi',
  cohabiting: 'à deux',
  married: 'pour la vie',
};

function Member({ name, caption, children }: { name: string; caption: string; children: ReactNode }) {
  return (
    <li className="w-20 text-center">
      <span className="flex justify-center">{children}</span>
      <span className="mt-2 block text-sm font-medium wrap-anywhere">{name}</span>
      <span className="block text-xs text-ink-soft">{caption}</span>
    </li>
  );
}
