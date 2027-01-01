import type { ReactNode } from 'react';
import { GAME_DATA } from '../../core/gameData';
import { mirror, type Palette } from './anatomy';

// Coiffures : une couche derrière la tête, une couche devant le front.

interface HairLayers {
  back?: ReactNode;
  front?: ReactNode;
}

const strand = (color: string) =>
  ({ fill: 'none', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' }) as const;

const LONG_BACK = mirror([0, 30], [
  [28, 30, 43, 48, 44, 82],
  [45, 118, 52, 146, 50, 186],
  [43, 196, 30, 198, 20, 192],
  [18, 170, 16, 150, 0, 146],
]);
const WAVY_BACK = mirror([0, 30], [
  [30, 30, 45, 48, 44, 74],
  [43, 88, 54, 98, 50, 112],
  [46, 126, 58, 136, 52, 156],
  [44, 168, 28, 168, 16, 160],
  [12, 150, 8, 146, 0, 146],
]);
const BOB_BACK = mirror([0, 31], [
  [27, 31, 43, 48, 44, 80],
  [45, 100, 47, 114, 43, 130],
  [34, 136, 22, 135, 14, 128],
  [10, 122, 6, 120, 0, 120],
]);
/** Cheveux séparés au milieu, qui encadrent le visage. */
const MIDDLE_PART =
  'M120 41C105 45 93 58 89 90C86.5 96 83 90 82.5 82C80 54 96 31 120 31C144 31 160 54 157.5 82C157 90 153.5 96 151 90C147 58 135 45 120 41Z';

const STYLES: Record<string, (colors: { hair: string; light: string }) => HairLayers> = {
  short: ({ hair, light }) => ({
    front: (
      <>
        <path d="M85.5 81C81 54 95 33 121 32.5C147 32 160 54 154.5 81C153 73 151 67 147 62.5C138 64.5 128 62.5 119 57C112 62.5 101 65.5 93 64.5C89 69 87 75 85.5 81Z" fill={hair} />
        <path d="M101 46q9-7 21-7M127 40q10 2 16 10" {...strand(light)} />
      </>
    ),
  }),
  'side-part': ({ hair, light }) => ({
    front: (
      <>
        <path d="M85.5 82C80 54 92 32 121 31C148 30.5 160 53 154.5 82C153 73 151 67 147.5 61.5C131 63 111 58 101 48.5C98 58 91.5 64 88.5 70C87 74 86 78 85.5 82Z" fill={hair} />
        <path d="M101 48.5q3-7 8-11M112 50q14 7 32 6M116 42q12 4 26 5" {...strand(light)} />
      </>
    ),
  }),
  swept: ({ hair, light }) => ({
    front: (
      <>
        <path d="M86 82C81 58 88 34 111 28.5C137 22.5 160 38 154.5 82C153 72 151 65 147 59C139 51 126 49.5 112 52C101 54 93 61 89 70C87.5 74 86.5 78 86 82Z" fill={hair} />
        <path d="M97 53q6-13 19-17M108 50q7-11 21-13M121 49q8-7 18-5" {...strand(light)} />
      </>
    ),
  }),
  curly: ({ hair, light }) => ({
    front: (
      <>
        <g fill={hair}>
          <path d="M86 82C82 54 97 36 120 36C143 36 158 54 154 82C151 70 146 62 134 60C124 58 112 58 104 60C94 62 89 71 86 82Z" />
          {[
            [88, 72, 8], [87, 59, 10], [95, 46, 12], [108, 36, 12.5], [123, 32.5, 12.5],
            [138, 38, 12.5], [149, 49, 11.5], [154, 63, 9.5], [152, 75, 7], [101, 57, 8.5], [115, 53, 9], [130, 54, 9], [142, 59, 7.5],
          ].map(([cx, cy, r]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </g>
        <path d="M97 43q5-5 10-1M117 35q6-5 12 0M137 41q6-2 9 4M109 53q5-4 10 0M128 53q5-3 9 1" {...strand(light)} />
      </>
    ),
  }),
  afro: ({ hair, light }) => ({
    back: <path d="M120 12C155 12 178 38 176 70C174 96 162 112 146 114H94C78 112 66 96 64 70C62 38 85 12 120 12Z" fill={hair} />,
    front: (
      <>
        <path d="M87.5 86C88 66 99 56.5 120 56.5C141 56.5 152 66 152.5 86C164 70 158 28 120 26C82 28 76 70 87.5 86Z" fill={hair} />
        <path d="M84 44q6-10 16-14M112 25q9-3 18 0M142 32q10 6 13 15" {...strand(light)} />
      </>
    ),
  }),
  buzz: ({ hair }) => ({
    front: (
      <path d="M87 78C85.5 53 99 40.5 120 40.5C141 40.5 154.5 53 153 78C151 67 146 59.5 135 58C125 56.8 115 56.8 105 58C94 59.5 89 67 87 78Z" fill={hair} opacity=".82" />
    ),
  }),
  bald: () => ({
    front: <path d="M103 52q7-5 15-5" className="stroke-ink" fill="none" strokeWidth="2.4" strokeLinecap="round" opacity=".28" />,
  }),
  bob: ({ hair, light }) => ({
    back: <path d={BOB_BACK} fill={hair} />,
    front: (
      <>
        <path d="M86.5 104C78 82 78 33 120 32C162 33 162 82 153.5 104C152 88 151 74 147.5 65.5C131 69.5 109 68.5 95 62.5C90 72 88 88 86.5 104Z" fill={hair} />
        <path d="M97 48q9-9 21-9M130 40q12 4 17 15M108 61q-3-9 3-15" {...strand(light)} />
      </>
    ),
  }),
  long: ({ hair, light }) => ({
    back: <path d={LONG_BACK} fill={hair} />,
    front: (
      <>
        <path d={MIDDLE_PART} fill={hair} />
        <path d="M112 38q-16 7-21 27M128 38q16 7 21 27" {...strand(light)} />
      </>
    ),
  }),
  wavy: ({ hair, light }) => ({
    back: <path d={WAVY_BACK} fill={hair} />,
    front: (
      <>
        <path d="M107 44C99 56 93 66 90 92C86 98 81 90 82 78C79 52 95 30 121 30C146 30 162 52 158 78C159 90 154 98 150 92C149 72 138 54 107 44Z" fill={hair} />
        <path d="M112 38q18 2 30 18M104 40q-13 9-16 25M147 62q5 8 3 15" {...strand(light)} />
      </>
    ),
  }),
  bun: ({ hair, light }) => ({
    back: <circle cx="120" cy="25" r="15.5" fill={hair} />,
    front: (
      <>
        <path d="M86.5 84C83 56 97 36.5 120 36.5C143 36.5 157 56 153.5 84C151 68 142 56.5 120 55.5C98 56.5 89 68 86.5 84Z" fill={hair} />
        <path d="M108 53q5-9 11-12M132 53q-5-9-11-12M111 20q9-6 18 1M109 28q10 5 21 0" {...strand(light)} />
      </>
    ),
  }),
  braids: ({ hair, light }) => ({
    back: <path d={BOB_BACK} fill={hair} />,
    front: (
      <>
        <path d={MIDDLE_PART} fill={hair} />
        <path d="M112 38q-15 8-20 25M128 38q15 8 20 25M118 34q-3 3-3 7M122 34q3 3 3 7" {...strand(light)} />
        {[80, 160].map((x) => (
          <g key={x} fill={hair}>
            {[96, 109, 122, 135, 148, 161, 174].map((y, index) => (
              <ellipse key={y} cx={x + (x < 120 ? 1 : -1) * Math.min(index, 3) * 0.8} cy={y} rx={8.4 - index * 0.5} ry="8" />
            ))}
            <path
              d={[102, 115, 128, 141, 154, 167].map((y) => `M${x - 5} ${y - 3}q5 5 10 0`).join('')}
              {...strand(light)}
              strokeWidth="1.6"
            />
          </g>
        ))}
      </>
    ),
  }),
  headscarf: ({ hair, light }) => ({
    back: <path d={mirror([0, 29], [[29, 29, 43, 48, 43, 82], [43, 108, 38, 126, 40, 146], [42, 158, 34, 168, 0, 170]])} fill={hair} />,
    front: (
      <>
        <path
          d={`${mirror([0, 29], [[29, 29, 42, 48, 42, 82], [42, 106, 34, 126, 24, 138], [16, 144, 8, 146, 0, 146]])}M120 54C104 54 91.5 66 91.5 88C91.5 108 104 126.5 120 126.5C136 126.5 148.5 108 148.5 88C148.5 66 136 54 120 54Z`}
          fillRule="evenodd"
          fill={hair}
        />
        <path d="M86 62q12-22 34-23M154 62q-4-9-10-14M92 122q14 18 30 19M146 124q-6 10-16 14" {...strand(light)} />
      </>
    ),
  }),
};

/** Couches d'une coiffure. Un foulard a sa propre couleur ; les cheveux, celle du personnage. */
export function getHairLayers(hairStyleId: string, { hair, hairLight }: Palette): HairLayers {
  const style = GAME_DATA.character.hairStyles.find(({ id }) => id === hairStyleId);
  const [base = hair, light = hairLight] = style?.colors ?? [];
  return STYLES[hairStyleId]?.({ hair: base, light }) ?? {};
}

/** Coiffures dessinées, pour vérifier que les données n'en proposent pas d'autre. */
export const DRAWN_HAIR_STYLES = Object.keys(STYLES);
