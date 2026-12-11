import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { dunk, pling } from '@/lib/lyd';
import type { Merke } from '@/lib/merker';
import { T } from '@/ui/komponenter';
import { avstand, useFarger } from '@/ui/tema';

/** Et rundt merke. Låste merker er grå, så barna ser hva de kan jakte på. */
export function MerkeMerke({ merke: m, storrelse = 58, utenNavn }: { merke: Merke; storrelse?: number; utenNavn?: boolean }) {
  const f = useFarger();
  const last = m.nivaa == null;
  const farge = last ? f.linje : m.farge;
  return (
    <View
      style={[styles.merke, { width: storrelse + 24 }]}
      accessible
      accessibilityLabel={`${m.navn}${last ? ', ikke låst opp ennå' : m.visTall ? `, nivå ${m.nivaa}` : ''}. ${m.krav}`}>
      <View
        style={{
          width: storrelse,
          height: storrelse,
          borderRadius: storrelse / 2,
          backgroundColor: farge,
          borderWidth: 3,
          borderColor: f.flate,
          outlineColor: farge,
          outlineWidth: 2,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: last ? 0.55 : 1,
        }}>
        <Text style={{ fontSize: storrelse * 0.45, opacity: last ? 0.4 : 1 }}>{m.ikon}</Text>
        {!last && m.visTall ? (
          <View style={[styles.tall, { backgroundColor: f.tekst }]}>
            <Text style={{ color: f.bg, fontSize: 10, fontWeight: '800' }}>{m.nivaa}</Text>
          </View>
        ) : null}
      </View>
      {utenNavn ? null : (
        <Text style={[styles.navn, { color: f.tekst }]} numberOfLines={2}>
          {m.navn}
        </Text>
      )}
    </View>
  );
}

/**
 * Stor feiring midt på skjermen for et nytt merke eller et nådd sparemål.
 * Lukkes ved trykk eller av seg selv etter 3 sekunder.
 */
export function Utmerkelse({
  synlig,
  innhold,
  tittel,
  tekst,
  onLukk,
}: {
  synlig: boolean;
  innhold: React.ReactNode;
  tittel: string;
  tekst: string;
  onLukk: () => void;
}) {
  const f = useFarger();
  const rolig = useReducedMotion();
  const skala = useSharedValue(0.6);
  const vri = useSharedValue(0);

  useEffect(() => {
    if (!synlig) return;
    pling();
    dunk('landet');
    skala.value = 0.6;
    skala.value = withSpring(1, { damping: 9 });
    vri.value = 0;
    if (!rolig) vri.value = withRepeat(withTiming(360, { duration: 8000, easing: Easing.linear }), -1);
    const t = setTimeout(onLukk, 3000);
    return () => clearTimeout(t);
    // onLukk endres ved hver visning; vi vil bare starte når feiringen vises.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synlig]);

  const kortStil = useAnimatedStyle(() => ({ transform: [{ scale: skala.value }] }));
  const straaleStil = useAnimatedStyle(() => ({ transform: [{ rotate: `${vri.value}deg` }] }));

  return (
    <Modal visible={synlig} transparent animationType="fade" onRequestClose={onLukk}>
      <Pressable style={styles.dimme} onPress={onLukk} accessibilityRole="button" accessibilityLabel={`${tittel}. ${tekst}. Trykk for å lukke.`}>
        <Animated.View style={[styles.kort, { backgroundColor: f.flate }, kortStil]}>
          <Animated.View style={[styles.straaler, straaleStil]} pointerEvents="none">
            <Straaler />
          </Animated.View>
          {innhold}
          <T v="tittel" sentrert>
            {tittel}
          </T>
          <T dempet fet sentrert>
            {tekst}
          </T>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function Straaler() {
  const d = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const b = ((i * 30 + 10) * Math.PI) / 180;
    return `M100 100L${100 + 100 * Math.cos(a)} ${100 + 100 * Math.sin(a)}L${100 + 100 * Math.cos(b)} ${100 + 100 * Math.sin(b)}Z`;
  }).join('');
  return (
    <Svg width={220} height={220} viewBox="0 0 200 200">
      <Path d={d} fill="#FFC43D" fillOpacity={0.25} />
    </Svg>
  );
}

/** Flammen med antall uker på rad. */
export function Flamme({ uker, farge }: { uker: number; farge: string }) {
  return (
    <View style={styles.flamme} accessible accessibilityLabel={`${uker} ${uker === 1 ? 'uke' : 'uker'} på rad`}>
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3-1-3 0-6 1-9.5z" fill="#FF7A1A" />
        <Path d="M12 12c.6 1.6 2 2.4 2 4a2 2 0 0 1-4 0c0-1 .6-1.6 1-2 .2.6.6 1 1 1-.3-1 0-2 0-3z" fill="#FFD54A" />
      </Svg>
      <Text style={{ color: farge, fontWeight: '800', fontSize: 14 }}>
        {uker} {uker === 1 ? 'uke' : 'uker'}
      </Text>
    </View>
  );
}

const DAGER = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];

/** Sju prikker for ukedagene. Fylt = noe gjort den dagen. Dagen i dag har ring. */
export function Dagsprikker({ dager, idag }: { dager: Set<number>; idag: number }) {
  const f = useFarger();
  return (
    <View style={styles.prikker} accessible accessibilityLabel={`Gjort noe ${dager.size} av 7 dager denne uka`}>
      {DAGER.map((d, i) => {
        const pa = dager.has(i);
        return (
          <View
            key={i}
            style={[
              styles.prikk,
              { backgroundColor: pa ? f.mynt : 'rgba(255,255,255,0.22)' },
              i === idag && { borderWidth: 2, borderColor: '#FFFFFF' },
            ]}>
            <Text style={{ fontSize: 9, fontWeight: '800', color: pa ? f.myntTekst : 'rgba(255,255,255,0.85)' }}>{d}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  merke: { alignItems: 'center', gap: 6 },
  tall: { position: 'absolute', bottom: -6, right: -6, borderRadius: 99, paddingHorizontal: 5, paddingVertical: 1 },
  navn: { fontSize: 11, fontWeight: '800', textAlign: 'center' },
  dimme: { flex: 1, backgroundColor: 'rgba(15,23,41,0.55)', alignItems: 'center', justifyContent: 'center', padding: avstand.xl },
  kort: { borderRadius: 24, paddingVertical: 28, paddingHorizontal: avstand.xl, alignItems: 'center', gap: avstand.s, minWidth: 240, maxWidth: 340, overflow: 'hidden' },
  straaler: { position: 'absolute', top: -34, alignSelf: 'center' },
  flamme: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.18)', paddingVertical: 2, paddingLeft: 5, paddingRight: 9, borderRadius: 999 },
  prikker: { flexDirection: 'row', gap: 4 },
  prikk: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
