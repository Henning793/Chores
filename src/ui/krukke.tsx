import { useId } from 'react';
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

const GLASS = 'M14 26h58v62a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z';

/** Sparekrukka. `andel` (0–1) er hvor full den er; myntene stables opp etter hvert. */
export function Krukke({ andel, storrelse = 86, glass, kant }: { andel: number; storrelse?: number; glass: string; kant: string }) {
  const id = `krukke${useId().replace(/:/g, '')}`;
  const a = Math.max(0, Math.min(1, andel));
  const mynter = Math.round(a * 14);
  return (
    <Svg width={storrelse} height={(storrelse * 104) / 86} viewBox="0 0 86 104">
      <Defs>
        <ClipPath id={id}>
          <Path d={GLASS} />
        </ClipPath>
      </Defs>
      <Rect x={20} y={8} width={46} height={12} rx={4} fill="#C9A26B" />
      <Path d={GLASS} fill={glass} />
      <G clipPath={`url(#${id})`}>
        <Rect x={10} y={98 - 72 * a} width={70} height={80} fill="#FFC43D" />
        {Array.from({ length: mynter }, (_, i) => {
          const rad = Math.floor(i / 4);
          return <Ellipse key={i} cx={22 + (i % 4) * 14 + (rad % 2) * 6} cy={93 - rad * 14} rx={6} ry={3} fill="#E0A21F" />;
        })}
      </G>
      <Path d={GLASS} fill="none" stroke={kant} strokeWidth={3} />
      <Path d="M22 34v40" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={4} strokeLinecap="round" />
      <Rect x={16} y={19} width={54} height={8} rx={3} fill={kant} />
    </Svg>
  );
}
