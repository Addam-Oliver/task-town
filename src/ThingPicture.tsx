import type { ReactNode } from 'react';

const INK = '#4b3767', WOOD = '#9a6a43', BARK = '#7c5235', GOLD = '#ffc93c', RED = '#ff7a59', PINK = '#ff8fb3', BLUE = '#4f9be0', GREEN = '#35b36b', LEAF = '#2f8f55', STONE = '#b9b4cc', DEEP = '#938caf';

const flower = (x: number, y: number, h: number, color: string) => (
  <g key={x}>
    <path d={`M${x} ${y}v${-h}`} stroke={LEAF} strokeWidth="3" />
    {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={x} cy={y - h - 5} r="4.8" fill={color} transform={`rotate(${a} ${x} ${y - h})`} />)}
    <circle cx={x} cy={y - h} r="3.6" fill="#fff3b8" />
  </g>
);
const trunk = (x: number, top: number, bottom: number, w: number) => <path d={`M${x - w / 2} ${bottom}q${w * 0.3} ${-(bottom - top) / 2} 0 ${-(bottom - top)}h${w}q${-w * 0.3} ${(bottom - top) / 2} ${w * 0.25} ${bottom - top}Z`} fill={BARK} />;
const horse = (x: number, y: number, color: string) => (
  <g key={x}>
    <path d={`M${x} 52v112`} stroke={GOLD} strokeWidth="4" />
    <path d={`M${x - 20} ${y + 24}v-14q0-10 10-10h12l8-14q8 0 8 8l-5 12v18h-6v-10h-14v10Z`} fill={color} /><path d={`M${x + 8} ${y - 12}q-9 4-9 14`} stroke={INK} strokeWidth="3.4" fill="none" />
    <path d={`M${x - 7} ${y}h12v5h-12Z`} fill={RED} />
  </g>
);

type Drawing = [width: number, height: number, picture: ReactNode];
const THINGS: Record<string, Drawing> = {
  flowers: [96, 50, <>
    <ellipse cx="48" cy="44" rx="46" ry="6" fill={BARK} />
    {flower(12, 43, 18, PINK)}{flower(30, 44, 28, GOLD)}{flower(48, 45, 20, '#a48bf5')}{flower(66, 44, 29, RED)}{flower(84, 43, 17, BLUE)}
  </>],
  bush: [92, 62, <>
    <circle cx="24" cy="40" r="21" fill={LEAF} /><circle cx="68" cy="40" r="21" fill={LEAF} /><circle cx="46" cy="29" r="27" fill={GREEN} /><path d="M4 46h84v10q0 6-8 6H12q-8 0-8-6Z" fill={LEAF} />
    {[[20, 38], [36, 22], [54, 34], [64, 18], [74, 44], [42, 48]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4.2" fill="#e8415c" />)}
  </>],
  mushrooms: [78, 60, <>
    <path d="M24 60V36h16v24Z" fill="#fff3e0" /><path d="M4 40Q4 8 32 8t28 32Z" fill="#e8415c" /><circle cx="20" cy="26" r="4.6" fill="#fff" /><circle cx="36" cy="18" r="4" fill="#fff" /><circle cx="46" cy="32" r="4.6" fill="#fff" />
    <path d="M56 60V48h10v12Z" fill="#fff3e0" /><path d="M46 50q0-17 15-17t15 17Z" fill={RED} /><circle cx="57" cy="42" r="2.6" fill="#fff" /><circle cx="67" cy="44" r="2.4" fill="#fff" />
  </>],
  fence: [132, 54, <>
    <path d="M0 22h132v7H0ZM0 38h132v7H0Z" fill="#f1ecfa" />
    {[6, 32, 58, 84, 110].map((x) => <path key={x} d={`M${x} 54V14l8-10 8 10v40Z`} fill="#fff" stroke="#cfc4e6" strokeWidth="2" />)}
  </>],
  mailbox: [50, 86, <>
    <path d="M21 44h9v42h-9Z" fill={WOOD} /><path d="M4 48V26a16 16 0 0 1 16-16h14a12 12 0 0 1 12 12v26Z" fill={BLUE} /><path d="M4 48V26a13 13 0 0 1 26 0v22Z" fill="#2f73b5" />
    <path d="M11 29h12" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><path d="M40 24V6h8v7h-8" fill={RED} stroke={RED} strokeWidth="2" />
  </>],
  lantern: [46, 132, <>
    <circle cx="23" cy="28" r="23" fill="#ffe89a" opacity=".45" /><path d="M20 46h6v78h-6Z" fill={INK} /><path d="M10 132q0-9 13-9t13 9Z" fill={INK} />
    <path d="M10 14h26l-4 32H14Z" fill="#fff1a8" stroke={INK} strokeWidth="3" /><path d="M7 14 23 3l16 11Z" fill={INK} /><circle cx="23" cy="31" r="6" fill={GOLD} />
  </>],
  gnome: [54, 88, <>
    <path d="M27 0 44 40H10Z" fill="#e8415c" /><path d="M10 84V62q0-12 17-12t17 12v22Z" fill={BLUE} /><path d="M10 70h34v6H10Z" fill={INK} /><rect x="22" y="68" width="10" height="10" fill={GOLD} />
    <circle cx="27" cy="43" r="11" fill="#ffd3b0" /><path d="M13 44q14 9 28 0q0 26-14 28Q13 70 13 44Z" fill="#fff" /><circle cx="27" cy="46" r="4.4" fill="#ffb38f" /><circle cx="22" cy="39" r="1.8" fill={INK} /><circle cx="32" cy="39" r="1.8" fill={INK} />
    <path d="M8 88q0-8 9-8t9 8ZM28 88q0-8 9-8t9 8Z" fill={BARK} />
  </>],
  picnic: [150, 66, <>
    <path d="M38 26 22 66M112 26l16 40M54 26 70 66M96 26 80 66" stroke={BARK} strokeWidth="6" /><path d="M2 42h40v7H2ZM108 42h40v7h-40Z" fill={WOOD} />
    <path d="M18 16h114v10H18Z" fill={WOOD} /><path d="M42 16h66v18l-8-6-8 6-9-6-8 6-8-6-9 6-8-6-8 6Z" fill={RED} /><path d="M52 16h9v14l-5-3-4 3ZM72 16h9v14l-5-4-4 4ZM92 16h9v14l-5-3-4 3Z" fill="#fff" />
    <path d="M60 16q0-11 15-11t15 11Z" fill={GOLD} /><circle cx="46" cy="10" r="6" fill="#e8415c" />
  </>],
  campfire: [86, 66, <>
    <ellipse cx="43" cy="60" rx="42" ry="6" fill={DEEP} /><path d="M43 0q22 20 18 40-3 16-18 16T25 40Q24 26 34 18q0 8 5 9Q46 16 43 0Z" fill={RED} /><path d="M43 24q12 12 9 21-2 9-9 9t-9-9q-1-7 5-12 0 5 3 5 3-6 1-14Z" fill={GOLD} />
    <path d="m10 50 60 12M76 50 16 62" stroke={BARK} strokeWidth="9" strokeLinecap="round" /><path d="m10 50 6 1.200M76 50l-6 1.200" stroke="#d9a877" strokeWidth="9" strokeLinecap="round" />
  </>],
  appletree: [126, 152, <>
    {trunk(63, 86, 152, 18)}<circle cx="34" cy="72" r="31" fill={LEAF} /><circle cx="92" cy="72" r="31" fill={LEAF} /><circle cx="63" cy="42" r="40" fill={GREEN} /><circle cx="63" cy="80" r="28" fill={GREEN} />
    {[[36, 44], [62, 26], [86, 48], [28, 80], [58, 66], [100, 82], [76, 90]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="7" fill="#e8415c" /><path d={`M${x} ${y - 6}q1-5 5-6`} stroke={BARK} strokeWidth="2" fill="none" /></g>)}
  </>],
  balloons: [80, 144, <>
    <path d="M40 132 20 58M40 132V44M40 132l20-72" stroke={DEEP} strokeWidth="2" fill="none" /><ellipse cx="18" cy="38" rx="16" ry="20" fill={BLUE} /><ellipse cx="62" cy="40" rx="16" ry="20" fill={GOLD} /><ellipse cx="40" cy="24" rx="18" ry="22" fill="#ff6b9a" />
    <path d="M36 45h8l-4-6ZM14 58h8l-4-6ZM58 60h8l-4-6Z" fill={INK} /><ellipse cx="33" cy="16" rx="4" ry="6" fill="#fff" opacity=".6" /><path d="M28 132h24l-4 12H32Z" fill={INK} />
  </>],
  snowman: [92, 124, <>
    <circle cx="46" cy="94" r="30" fill="#fff" stroke="#d5e6f5" strokeWidth="2" /><circle cx="46" cy="50" r="21" fill="#fff" stroke="#d5e6f5" strokeWidth="2" /><path d="M18 82 2 66M74 82l16-16M8 72l-6 2M84 72l6 2" stroke={BARK} strokeWidth="4" strokeLinecap="round" />
    <path d="M26 34h40v5H26Z" fill={INK} /><path d="M32 8h28v27H32Z" fill={INK} /><path d="M32 26h28v6H32Z" fill={RED} /><circle cx="39" cy="47" r="2.8" fill={INK} /><circle cx="53" cy="47" r="2.8" fill={INK} /><path d="m46 51 18 4-18 4Z" fill={RED} />
    <path d="M28 66q18 10 36 0v8q-18 10-36 0Z" fill="#e8415c" /><path d="M54 70h10v20H54Z" fill="#e8415c" /><circle cx="46" cy="90" r="3" fill={INK} /><circle cx="46" cy="104" r="3" fill={INK} />
  </>],
  blossom: [140, 162, <>
    {trunk(70, 84, 162, 18)}<path d="M70 110 40 78M72 100l32-26" stroke={BARK} strokeWidth="8" strokeLinecap="round" />
    <circle cx="36" cy="66" r="32" fill="#ffb3cd" /><circle cx="104" cy="64" r="33" fill="#ffb3cd" /><circle cx="70" cy="40" r="40" fill="#ffc9dc" /><circle cx="70" cy="82" r="24" fill="#ffc9dc" />
    {[[30, 56], [50, 26], [74, 52], [96, 36], [112, 70], [44, 82], [84, 84]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="5" fill="#fff" /><circle cx={x} cy={y} r="2" fill="#ff6b9a" /></g>)}
    <path d="M22 156q5-4 9 0-5 4-9 0M106 158q5-4 9 0-5 4-9 0" fill="#ff8fb3" />
  </>],
  lights: [240, 122, <>
    <path d="M8 122V8h7v114ZM225 122V8h7v114Z" fill={WOOD} /><circle cx="11" cy="8" r="6" fill={GOLD} /><circle cx="229" cy="8" r="6" fill={GOLD} /><path d="M12 14q54 60 108 34t108-34" fill="none" stroke={INK} strokeWidth="2.6" />
    {[[36, 36, RED], [62, 49, GOLD], [90, 53, GREEN], [120, 48, BLUE], [148, 39, '#ff6b9a'], [176, 32, GOLD], [204, 24, GREEN]].map(([x, y, c]) => <g key={x}><circle cx={x} cy={Number(y) + 9} r="10" fill={String(c)} opacity=".25" /><path d={`M${Number(x) - 5} ${Number(y) + 2}h10q1 13-5 14t-5-14Z`} fill={String(c)} /></g>)}
  </>],
  pond: [210, 74, <>
    <ellipse cx="105" cy="48" rx="104" ry="26" fill="#8fd6a5" /><ellipse cx="105" cy="46" rx="92" ry="21" fill="#7cc8f0" /><path d="M40 42h24M130 56h28M150 38h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
    <path d="M72 44q-2-9 8-9h16q0-6-2-10-1-10 9-10 9 0 9 9 0 5-3 8 8 14-8 14H82q-9 0-10-2Z" fill={GOLD} /><path d="m111 22 11 3-10 4Z" fill={RED} /><circle cx="105" cy="21" r="2" fill={INK} /><path d="M80 38q8 6 16 0" stroke="#e0a100" strokeWidth="2.6" fill="none" />
    <path d="M176 40V8M186 44V16" stroke={LEAF} strokeWidth="3" /><path d="M173 6h6v14h-6ZM183 14h6v13h-6Z" fill={BARK} /><ellipse cx="46" cy="56" rx="11" ry="5" fill={GREEN} /><circle cx="48" cy="52" r="4" fill={PINK} />
  </>],
  swing: [150, 134, <>
    <path d="M10 134 30 6M50 134 30 6M100 134 120 6M140 134 120 6" stroke={BLUE} strokeWidth="7" strokeLinecap="round" /><path d="M24 8h102" stroke="#2f73b5" strokeWidth="9" strokeLinecap="round" />
    <path d="M52 12 46 98M74 12l-6 86M84 12v80M106 12v80" stroke={DEEP} strokeWidth="2.6" /><path d="M41 96h32v7H41ZM80 91h30v7H80Z" fill={RED} />
  </>],
  tent: [160, 112, <>
    <path d="M80 4 156 112H4Z" fill={RED} /><path d="M80 4 104 112H56Z" fill="#ffd7a8" /><path d="M80 24 96 112H64Z" fill={INK} /><path d="M80 24 64 112h9Z" fill="#fff3e0" /><path d="M80 4 40 112H22ZM80 4l40 108h18Z" fill="#ffc93c" /><path d="M80 14V0l14 5-14 5" fill={BLUE} stroke={INK} strokeWidth="2" />
  </>],
  slide: [180, 136, <>
    <path d="M22 136V26M50 136V26" stroke="#2f73b5" strokeWidth="6" /><path d="M22 52h28M22 74h28M22 96h28M22 118h28" stroke={BLUE} strokeWidth="5" /><path d="M46 38h20q18 0 32 26l18 34q10 20 30 20h30" fill="none" stroke="#e0a100" strokeWidth="19" strokeLinecap="round" /><path d="M46 36h20q18 0 32 26l18 34q10 20 30 20h30" fill="none" stroke={GOLD} strokeWidth="13" strokeLinecap="round" />
    <path d="M16 28 36 6l20 22Z" fill={RED} /><path d="M116 98v38M160 118v18" stroke="#2f73b5" strokeWidth="6" />
  </>],
  fountain: [170, 136, <>
    <path d="M85 40Q60 4 46 60M85 40q25-36 39 20M85 40Q72-6 85 6 98-6 85 40" fill="none" stroke="#8fd3f7" strokeWidth="6" strokeLinecap="round" /><path d="M78 40h14l5 72H73Z" fill={STONE} /><path d="M40 60h90q-4 20-45 20T40 60Z" fill={DEEP} /><ellipse cx="85" cy="60" rx="45" ry="8" fill="#7cc8f0" />
    <path d="M50 70q-16 10-18 34M120 70q16 10 18 34" fill="none" stroke="#8fd3f7" strokeWidth="5" strokeLinecap="round" /><path d="M4 100h162l-10 30q-2 6-10 6H24q-8 0-10-6Z" fill={STONE} /><ellipse cx="85" cy="101" rx="80" ry="11" fill={DEEP} /><ellipse cx="85" cy="101" rx="71" ry="7.500" fill="#7cc8f0" /><path d="M20 118h130" stroke={DEEP} strokeWidth="3" />
  </>],
  statue: [90, 156, <>
    <path d="m45 2 12 26 28 3-21 19 6 28-25-14-25 14 6-28L5 31l28-3Z" fill={GOLD} stroke="#e0a100" strokeWidth="4" strokeLinejoin="round" /><path d="m45 18 6 14 14 2" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".8" />
    <path d="M36 74h18l4 22H32Z" fill="#e0a100" /><path d="M20 96h50v44H20Z" fill={STONE} /><path d="M12 92h66v9H12ZM8 140h74v16H8Z" fill={DEEP} /><rect x="30" y="112" width="30" height="16" rx="3" fill={GOLD} />
  </>],
  treehouse: [180, 216, <>
    {trunk(90, 96, 216, 30)}<circle cx="42" cy="78" r="40" fill={LEAF} /><circle cx="138" cy="78" r="40" fill={LEAF} /><circle cx="90" cy="46" r="46" fill={GREEN} />
    <path d="M44 126h92v9H44Z" fill={BARK} /><path d="M56 76h68v50H56Z" fill="#d9a066" /><path d="M56 88h68M56 100h68M56 112h68" stroke={WOOD} strokeWidth="2" /><path d="M46 80 90 44l44 36Z" fill="#e8415c" /><circle cx="90" cy="66" r="6" fill="#fff3b8" /><path d="M64 126v-28h18v28Z" fill={INK} /><rect x="94" y="90" width="20" height="18" rx="2" fill="#fff3b8" stroke={INK} strokeWidth="2.6" />
    <path d="M118 134v82M136 134v82M118 150h18M118 168h18M118 186h18M118 204h18" stroke={WOOD} strokeWidth="4" />
  </>],
  carousel: [210, 196, <>
    <path d="M105 8V0l14 4-14 5" fill={BLUE} stroke={INK} strokeWidth="2" /><path d="M105 8 204 52H6Z" fill={RED} /><path d="M105 8 70 52H38ZM105 8l35 44h32Z" fill="#fff3e0" />
    <path d="M6 52h198v8q-8 10-16 0-8 10-17 0-8 10-16 0-8 10-17 0-8 10-16 0-9 10-17 0-8 10-17 0-8 10-16 0-9 10-17 0-8 10-16 0-9 10-17 0-7 10-16 0Z" fill={GOLD} /><path d="M92 60h26v112H92Z" fill="#ffd7e6" /><path d="M98 72h14v90H98Z" fill={PINK} />
    {horse(48, 112, '#fff')}{horse(162, 106, '#d9c7ff')}<path d="M10 172h190v10H10Z" fill={GOLD} /><path d="M2 182h206v14H2Z" fill={RED} />
  </>],
  wheel: [240, 256, <>
    <path d="M120 116 66 256M120 116l54 140" stroke={INK} strokeWidth="9" strokeLinecap="round" /><path d="M46 246h148v10H46Z" fill={DEEP} /><circle cx="120" cy="116" r="92" fill="none" stroke="#7a5cf0" strokeWidth="7" /><circle cx="120" cy="116" r="72" fill="none" stroke="#c3b5ea" strokeWidth="3" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => { const r = (a * Math.PI) / 180, x = Math.round(120 + 92 * Math.cos(r)), y = Math.round(116 + 92 * Math.sin(r)); return (
      <g key={a}><path d={`M120 116 ${x} ${y}`} stroke="#c3b5ea" strokeWidth="3" /><path d={`M${x - 14} ${y + 6}h28q0 20-14 20t-14-20Z`} fill={[RED, GOLD, GREEN, BLUE][i % 4]} /><path d={`M${x - 14} ${y + 6}Q${x} ${y - 14} ${x + 14} ${y + 6}`} fill="none" stroke={INK} strokeWidth="2.600" /></g>); })}
    <circle cx="120" cy="116" r="12" fill={GOLD} stroke={INK} strokeWidth="4" />
  </>],
  airballoon: [140, 200, <>
    <path d="M70 0q66 0 66 62 0 42-44 86H48Q4 104 4 62 4 0 70 0Z" fill={RED} /><path d="M70 0q30 10 30 62 0 44-18 86H58Q40 106 40 62 40 10 70 0Z" fill={GOLD} /><path d="M70 0q10 20 10 62 0 46-5 86H65q-5-40-5-86 0-42 10-62Z" fill={BLUE} />
    <path d="M50 148 54 174M90 148l-4 26" stroke={INK} strokeWidth="2.600" /><path d="M48 172h44l-5 28H53Z" fill={WOOD} /><path d="M46 170h48v7H46Z" fill={BARK} />
  </>],
  rainbow: [400, 200, <>
    {['#ff7a7a', '#ffb347', '#ffe066', '#7ad48f', '#6bb8f0', '#a48bf5'].map((c, i) => <path key={c} d={`M${30 + i * 13} 190a${170 - i * 13} ${170 - i * 13} 0 0 1 ${340 - i * 26} 0`} fill="none" stroke={c} strokeWidth="13.500" />)}
    <g fill="#fff"><circle cx="30" cy="180" r="19" /><circle cx="62" cy="172" r="25" /><circle cx="94" cy="182" r="18" /><circle cx="306" cy="182" r="18" /><circle cx="338" cy="172" r="25" /><circle cx="370" cy="180" r="19" /><path d="M24 180h76v19H24ZM300 180h76v19h-76Z" /></g>
  </>],
  rocket: [110, 216, <>
    <path d="M40 178q15 38 30 0Z" fill={GOLD} /><path d="M46 178q9 22 18 0Z" fill={RED} /><path d="M26 118 4 156v26l26-14ZM84 118l22 38v26l-26-14Z" fill={RED} /><path d="M55 0q34 44 34 104 0 40-11 66H32Q21 144 21 104 21 44 55 0Z" fill="#f3effb" /><path d="M55 0q18 23 26 52H29Q37 23 55 0Z" fill={RED} />
    <circle cx="55" cy="84" r="17" fill={INK} /><circle cx="55" cy="84" r="12" fill="#7cc8f0" /><path d="M47 80q4-6 9-6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M23 128h64M28 152h54" stroke="#cfc4e6" strokeWidth="4" /><path d="M50 124h10v46H50Z" fill={RED} /><path d="M30 168h50v10H30Z" fill={DEEP} />
  </>],
};

export const sizeOf = (kind: string) => ({ width: THINGS[kind]?.[0] ?? 60, height: THINGS[kind]?.[1] ?? 60 });

/** Something for the park, in its natural size or made to fit. */
export function ThingPicture({ kind, fit, flipped }: { kind: string; fit?: number; flipped?: boolean }) {
  const [w, h, picture] = THINGS[kind] ?? [60, 60, <circle cx="30" cy="34" r="24" fill={GOLD} />];
  const scale = fit ? Math.min(1, fit / Math.max(w, h)) : 1;
  return <svg width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={flipped ? { transform: 'scaleX(-1)' } : undefined}>{picture}</svg>;
}

export const Coin = ({ size = 18 }: { size?: number }) => (
  <svg className="coin" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e0a100" /><circle cx="12" cy="11.200" r="9.200" fill="#ffd34d" /><path d="m12 5.500 1.800 3.700 4 .5-2.900 2.800.7 4-3.600-1.900-3.600 1.900.7-4-2.900-2.800 4-.5Z" fill="#fff3b8" /></svg>
);
