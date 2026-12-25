import type { Drawing, Neighborhood } from '../api';

const INK = '#0c2b45', FOAM = '#fff7e6', GLASS = '#fff2a8', SAND = '#f2d492', PEARL = '#ffffff';

const Backdrop = () => (
  <svg viewBox="0 0 1200 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <rect width="1200" height="150" fill="#bdeef2" />
    <path d="M0 70Q150 52 300 70T600 70T900 70T1200 70V150H0Z" fill="#98dfe8" />
    <path d="M120 0 60 110H150L180 0ZM520 0 480 110H590L585 0ZM930 0 900 110H1000L990 0Z" fill="#fff" opacity=".28" />
    <path d="M0 108Q110 84 240 106T520 102T800 108T1020 96T1200 106V150H0Z" fill={SAND} />
    <path d="M70 118q-14-20 0-38t0-36M92 118q12-16 0-32M700 118q-14-20 0-38t0-30M1130 116q14-22 0-40t0-34" fill="none" stroke="#3aa877" strokeWidth="7" strokeLinecap="round" opacity=".55" />
    <g fill="#4fa8c4" opacity=".6">
      <path d="M300 34q14-12 30 0q-16 12-30 0l-12 9v-18Z" /><path d="M352 52q10-9 22 0q-12 9-22 0l-9 7v-14Z" /><path d="M880 30q14-12 30 0q-16 12-30 0l-12 9v-18Z" />
    </g>
    <g fill="#fff" opacity=".8"><circle cx="210" cy="60" r="5" /><circle cx="222" cy="40" r="3" /><circle cx="640" cy="30" r="4" /><circle cx="1060" cy="56" r="6" /></g>
  </svg>
);

const round = (x: number, y: number, r = 7) => <><circle cx={x} cy={y} r={r + 2} fill={INK} /><circle cx={x} cy={y} r={r} fill={GLASS} /></>;
const door = (x: number, w = 16, h = 24) => <path d={`M${x} 120v${-h + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}Z`} fill={INK} />;

function Building({ kind, color, dark, seed }: Drawing) {
  switch (kind) {
    case 'flower': // sea anemone
      return <>
        <path d="M19 106C6 100 4 84 8 78M19 104C14 94 14 78 17 70M19 104c6-10 6-24 2-32M19 106c12-6 16-20 12-28" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />
        <circle cx="8" cy="77" r="3.5" fill={dark} /><circle cx="17" cy="69" r="3.5" fill={dark} /><circle cx="21" cy="71" r="3.5" fill={dark} /><circle cx="31" cy="77" r="3.5" fill={dark} />
        <path d="M7 120q0-20 12-20t12 20Z" fill={color} />
      </>;
    case 'tree': // branching coral or kelp
      return seed % 2 ? <>
        <path d="M26 120V60M26 96 11 80V62M26 84 42 70V48M11 74 4 66M42 60l7-7M26 72 18 58V46" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="26" cy="58" r="5" fill={dark} /><circle cx="11" cy="60" r="5" fill={dark} /><circle cx="42" cy="47" r="5" fill={dark} /><circle cx="18" cy="45" r="5" fill={dark} />
      </> : <>
        <path d="M18 120c-12-22 12-34 0-56s6-28 2-36M36 120c12-20-10-32 0-52" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" />
        <path d="M27 120c-6-14 6-22 0-36" fill="none" stroke={dark} strokeWidth="6" strokeLinecap="round" />
      </>;
    case 'bench': // an open clam with a pearl to sit beside
      return <>
        <path d="M5 102Q2 70 29 70T53 102Z" fill={color} />
        <path d="M29 102V72M29 102 14 78M29 102 44 78" stroke={dark} strokeWidth="3" />
        <path d="M3 104H55Q50 120 29 120T3 104Z" fill={dark} />
        <circle cx="29" cy="100" r="9" fill={PEARL} stroke={INK} strokeWidth="1.5" />
      </>;
    case 'house': { // a dome house under a shell roof
      const top = 66 + (seed % 3) * 6;
      return <>
        <rect x="11" y={top} width="50" height={120 - top} rx="6" fill={color} />
        <path d={`M3 ${top + 4}Q6 ${top - 34} 36 ${top - 34}T69 ${top + 4}q-8 7-16 0q-9 7-17 0q-8 7-17 0q-8 7-16 0Z`} fill={dark} />
        <path d={`M36 ${top - 32}V${top}M36 ${top - 32}Q22 ${top - 20} 20 ${top}M36 ${top - 32}Q50 ${top - 20} 52 ${top}`} fill="none" stroke={FOAM} strokeWidth="2" />
        <circle cx="36" cy={top - 36} r="4" fill={PEARL} />
        {round(22, top + 18)}{seed % 2 ? round(52, top + 18) : null}
        {door(seed % 2 ? 29 : 38)}
      </>;
    }
    case 'shop': // a little submarine that sells snacks
      return <>
        <path d="M52 52V38h12" fill="none" stroke={INK} strokeWidth="4" />
        <rect x="30" y="48" width="30" height="20" rx="8" fill={dark} />
        <rect x="4" y="62" width="72" height="46" rx="23" fill={color} />
        {round(22, 84)}{round(44, 84)}{round(65, 84, 5)}
        <path d="M14 108v12M66 108v12" stroke={INK} strokeWidth="5" />
        <rect x="8" y="112" width="64" height="8" rx="2" fill={dark} />
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M${14 + i * 13} 65h13v5a6.5 6 0 0 1-13 0Z`} fill={i % 2 ? color : FOAM} />)}
      </>;
    case 'clock': // lighthouse with a clock
      return <>
        <path d="M31 2 48 22H14Z" fill={dark} /><rect x="19" y="22" width="24" height="16" fill={GLASS} stroke={INK} strokeWidth="2" />
        <path d="M14 38H48L54 120H8Z" fill={color} />
        <path d="M12 68H50L51 78H11ZM10 94H52L53 102H9Z" fill={FOAM} />
        <rect x="11" y="36" width="40" height="6" rx="2" fill={dark} />
        <circle cx="31" cy="55" r="11" fill={PEARL} stroke={dark} strokeWidth="3" /><path d="M31 48v7l6 3" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        {door(24, 14, 17)}
      </>;
    case 'bridge': // a coral arch
      return <>
        <path d="M0 108H132V120H0Z" fill="#3fb8d6" /><path d="M20 114h14M58 116h16M96 113h14" stroke={FOAM} strokeWidth="2" strokeLinecap="round" />
        <path d="M2 120Q4 56 66 56T130 120H106Q102 82 66 82T26 120Z" fill={color} />
        <path d="M6 100Q16 58 66 58T126 100" fill="none" stroke={dark} strokeWidth="6" />
        <path d="M30 66V46M30 56l-9-8M66 58V34M66 46l10-9M66 50l-9-8M102 66V46M102 56l9-8" fill="none" stroke={dark} strokeWidth="5" strokeLinecap="round" />
        <circle cx="30" cy="44" r="4" fill={color} /><circle cx="66" cy="32" r="4" fill={color} /><circle cx="102" cy="44" r="4" fill={color} />
      </>;
    case 'windmill': // a tide mill with starfish sails
      return <>
        <path d="M27 50H57L66 120H18Z" fill={color} /><path d="M24 54Q42 22 60 54Z" fill={dark} />
        {round(42, 80, 6)}{door(34)}
        <path d="M42 4 49 34 80 36 55 52 65 82 42 62 19 82 29 52 4 36 35 34Z" fill={FOAM} stroke={dark} strokeWidth="4" strokeLinejoin="round" />
        <circle cx="42" cy="48" r="7" fill={color} stroke={INK} strokeWidth="2" />
      </>;
    case 'castle': // a coral palace with pearl domes
      return <>
        <path d="M37 120V46h30v74Z" fill={dark} />
        <path d="M34 48Q34 24 52 14Q70 24 70 48Z" fill={color} /><circle cx="52" cy="10" r="5" fill={PEARL} stroke={INK} strokeWidth="1.5" />
        <path d="M8 120V68h24v52ZM72 120V68h24v52Z" fill={dark} />
        <path d="M5 70Q5 50 20 42Q35 50 35 70ZM69 70Q69 50 84 42Q99 50 99 70Z" fill={color} />
        <circle cx="20" cy="38" r="4" fill={PEARL} /><circle cx="84" cy="38" r="4" fill={PEARL} />
        <path d="M14 120V90h6v6h8v-6h8v6h12v-6h8v6h12v-6h8v6h8v-6h6v30Z" fill={color} />
        {door(42, 20, 22)}{round(52, 66)}{round(20, 82, 4)}{round(84, 82, 4)}
      </>;
  }
}

export const neighborhood: Neighborhood = { name: 'Coral Cove', Backdrop, Building };
