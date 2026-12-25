import css from './style.css?inline';
import type { Level } from '../api';
import { CardExtra, Overlay, onFinish } from './reef';
import { neighborhood } from './town';

const level: Level = {
  number: 2,
  name: 'Coral reef',
  news: 'Your town dives under the sea, and every finished task hatches a creature for your new reef book.',
  css,
  neighborhood,
  Overlay,
  CardExtra,
  onFinish,
};
export default level;
