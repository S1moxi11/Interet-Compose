import type { Drawing } from '../kit';
import { DEVICES } from './devices';
import { HOME } from './home';
import { HOTEL } from './hotel';
import { LIFE } from './life';
import { MONEY } from './money';
import { PAPERS } from './papers';
import { RENDERS } from './renders';
import { WORK } from './work';

/** Tous les objets, par nom : `scenes.json` et les événements s'y réfèrent. */
export const PROPS: Record<string, Drawing> = {
  ...PAPERS,
  ...MONEY,
  ...DEVICES,
  ...HOME,
  ...LIFE,
  ...WORK,
  ...HOTEL,
  ...RENDERS,
};
