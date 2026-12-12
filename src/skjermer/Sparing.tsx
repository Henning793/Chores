import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBarn, useVoksne } from '@/data/familie';
import { nySaldo, useSpareEndringer, useSparemal, useSparing } from '@/data/sparemal';
import type { Barn, SpareEndringType, Sparemal } from '@/data/typer';
import { feiltekst } from '@/lib/firebase';
import { kr, tilOre } from '@/lib/penger';
import { naarTekst } from '@/lib/uke';
import { Avatar, Bryter, Chip, Chips, Feilmelding, Felt, Knapp, Kort, Laster, Skjerm, T, Tom } from '@/ui/komponenter';
import { Krukke } from '@/ui/krukke';
import { avstand, radius, useFarger } from '@/ui/tema';

/** Emoji å velge mellom for sparemål. */
const MAL_IKONER = ['🧱', '🚲', '🎮', '🧸', '⚽', '🛴', '🎧', '📱', '🎨', '📚', '🎁', '🐶', '🦄', '🚀', '🎢', '🍦'];

type Ark = { type: 'juster'; barn: Barn; mal: Sparemal } | { type: 'mal'; barn: Barn; mal: Sparemal | null } | null;

/** Sparemål og sparekrukke per barn. Vises under Barna → Sparing. */
export function Sparing() {
  const f = useFarger();
  const barn = useBarn();
  const sparemal = useSparemal();
  const sparing = useSparing();
  const [ark, setArk] = useState<Ark>(null);

  if (barn.isPending || sparemal.isPending) return <Laster />;
  if (barn.data.length === 0) {
    return (
      <Skjerm>
        <Tom ikon="🐷" tittel="Ingen barn ennå" tekst="Legg til barn under Mer, så kan de få et sparemål." />
      </Skjerm>
    );
  }

  return (
    <>
      <Skjerm>
        <Feilmelding tekst={sparing.error ? feiltekst(sparing.error) : null} />
        {barn.data.map((b) => {
          const mal = sparemal.data?.find((s) => s.id === b.id) ?? null;
          const naadd = !!mal && mal.spartOre >= mal.malOre;
          return (
            <Kort key={b.id} stil={{ gap: avstand.m }}>
              <View style={styles.topp}>
                <Avatar navn={b.navn} farge={b.farge} bilde={b.bilde} />
                <T fet stil={{ flex: 1 }}>
                  {b.navn}
                </T>
                {mal ? <Knapp tittel="Endre mål" variant="myk" liten onPress={() => setArk({ type: 'mal', barn: b, mal })} /> : null}
              </View>
              {mal ? (
                <>
                  <View style={styles.mal}>
                    <Krukke andel={mal.spartOre / mal.malOre} storrelse={64} glass={f.merkeMyk} kant={f.linje} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T fet>
                        {mal.ikon} {mal.navn}
                      </T>
                      <T v="tittel">{kr(mal.spartOre)}</T>
                      <T dempet v="liten">
                        {naadd ? 'Målet er nådd!' : `av ${kr(mal.malOre)} · mangler ${kr(mal.malOre - mal.spartOre)}`}
                      </T>
                    </View>
                  </View>
                  {naadd ? (
                    <View style={[styles.naadd, { backgroundColor: f.okMyk }]}>
                      <T fet>🎉 {b.navn} har spart nok!</T>
                      <T v="liten">Kjøpt? Da trekkes målet fra krukka, og {b.navn} kan få et nytt mål.</T>
                      <Knapp
                        tittel="Kjøpt, start nytt mål"
                        liten
                        onPress={() => {
                          sparing.mutate({ type: 'kjopt', barnId: b.id, belopOre: mal.malOre, gammelt: mal });
                          setArk({ type: 'mal', barn: b, mal: { ...mal, spartOre: nySaldo(mal.spartOre, 'kjopt', 0, mal.malOre), antallNaadd: mal.antallNaadd + 1, navn: '', malOre: 0 } });
                        }}
                      />
                    </View>
                  ) : null}
                  <Knapp tittel="Juster sparing" onPress={() => setArk({ type: 'juster', barn: b, mal })} />
                </>
              ) : (
                <Knapp tittel="+ Lag sparemål" variant="myk" onPress={() => setArk({ type: 'mal', barn: b, mal: null })} />
              )}
            </Kort>
          );
        })}
      </Skjerm>
      {ark?.type === 'juster' ? <JusterArk barn={ark.barn} mal={ark.mal} onLukk={() => setArk(null)} /> : null}
      {ark?.type === 'mal' ? <MalArk barn={ark.barn} mal={ark.mal} onLukk={() => setArk(null)} /> : null}
    </>
  );
}

function ArkRamme({ tittel, onLukk, children }: { tittel: string; onLukk: () => void; children: React.ReactNode }) {
  const f = useFarger();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onLukk}>
      <Pressable style={styles.dimme} onPress={onLukk} accessibilityLabel="Lukk" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={[styles.ark, { backgroundColor: f.flate }]} contentContainerStyle={{ gap: avstand.m, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={styles.topp}>
            <T v="tittel" stil={{ flex: 1 }}>
              {tittel}
            </T>
            <Knapp tittel="Lukk" variant="myk" liten onPress={onLukk} />
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const SNARVEIER: Record<SpareEndringType, number[]> = { pluss: [10, 20, 50, 100], minus: [10, 20, 50, 100], sett: [0, 50, 100, 200], kjopt: [] };

/** Legg til, ta ut eller sett beløpet i krukka, med historikk. */
function JusterArk({ barn, mal, onLukk }: { barn: Barn; mal: Sparemal; onLukk: () => void }) {
  const f = useFarger();
  const sparing = useSparing();
  const endringer = useSpareEndringer(barn.id);
  const voksne = useVoksne();
  const [type, setType] = useState<'pluss' | 'minus' | 'sett'>('pluss');
  const [belop, setBelop] = useState('');
  const [notat, setNotat] = useState('');
  const ore = tilOre(belop);
  const etter = ore == null ? null : nySaldo(mal.spartOre, type, ore, mal.malOre);
  const navnPa = (uid: string) => voksne.data?.find((v) => v.id === uid)?.visningsnavn ?? 'En voksen';
  const tegn = { pluss: '+', minus: '−', sett: '=', kjopt: '✓' } as const;
  const knappTekst = ore == null ? 'Skriv et beløp' : type === 'pluss' ? `Legg ${kr(ore)} i krukka` : type === 'minus' ? `Ta ut ${kr(ore)}` : `Sett beløpet til ${kr(ore)}`;

  return (
    <ArkRamme tittel={`Sparing for ${barn.navn}`} onLukk={onLukk}>
      <T dempet>
        {mal.ikon} {mal.navn} · {kr(mal.spartOre)} av {kr(mal.malOre)}
      </T>
      <Bryter
        verdi={type}
        onEndre={(v) => {
          setType(v);
          setBelop(v === 'sett' ? String(mal.spartOre / 100).replace('.', ',') : '');
        }}
        valg={[
          { verdi: 'pluss', tekst: '＋ Legg til' },
          { verdi: 'minus', tekst: '− Ta ut' },
          { verdi: 'sett', tekst: 'Sett beløp' },
        ]}
      />
      <Felt etikett="Beløp i kroner" value={belop} onChangeText={setBelop} keyboardType="decimal-pad" placeholder="0" style={{ fontSize: 24, fontWeight: '700' }} />
      <Chips>
        {SNARVEIER[type].map((v) => (
          <Chip key={v} tekst={`${v} kr`} valgt={ore === v * 100} onPress={() => setBelop(String(v))} />
        ))}
      </Chips>
      <Felt etikett="Notat (valgfritt)" value={notat} onChangeText={setNotat} placeholder="F.eks. bursdagspenger fra bestemor" maxLength={200} />
      {etter != null ? (
        <T dempet v="liten">
          Krukka får da {kr(etter)}.
        </T>
      ) : null}
      <Knapp
        tittel={knappTekst}
        deaktivert={ore == null || (type !== 'sett' && ore === 0)}
        onPress={() => {
          if (ore == null) return;
          sparing.mutate({ type, barnId: barn.id, belopOre: ore, notat, gammelt: mal });
          onLukk();
        }}
      />
      {endringer.data?.length ? (
        <View style={{ gap: avstand.s, marginTop: avstand.s }}>
          <T fet v="liten" dempet>
            Siste endringer
          </T>
          {endringer.data.map((e) => (
            <View key={e.id} style={styles.hist}>
              <View style={{ flex: 1 }}>
                <T v="liten">
                  {e.type === 'kjopt' ? 'Kjøpt sparemål' : e.notat || { pluss: 'Lagt til', minus: 'Tatt ut', sett: 'Beløp satt' }[e.type]}
                </T>
                <T v="liten" dempet>
                  {naarTekst(e.tid)} · {navnPa(e.av)}
                </T>
              </View>
              <Text style={{ fontWeight: '800', color: e.type === 'pluss' ? f.ok : e.type === 'sett' ? f.merke : f.nei, fontVariant: ['tabular-nums'] }}>
                {tegn[e.type]} {kr(e.belopOre)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </ArkRamme>
  );
}

/** Nytt eller endret sparemål. */
function MalArk({ barn, mal, onLukk }: { barn: Barn; mal: Sparemal | null; onLukk: () => void }) {
  const sparing = useSparing();
  const [navn, setNavn] = useState(mal?.navn ?? '');
  const [ikon, setIkon] = useState(mal?.ikon || MAL_IKONER[0]);
  const [belop, setBelop] = useState(mal?.malOre ? String(mal.malOre / 100).replace('.', ',') : '');
  const ore = tilOre(belop);
  const ok = navn.trim().length > 0 && ore != null && ore > 0;

  return (
    <ArkRamme tittel={mal?.navn ? `Sparemål for ${barn.navn}` : `Nytt sparemål for ${barn.navn}`} onLukk={onLukk}>
      <Felt etikett="Hva sparer hen til?" value={navn} onChangeText={setNavn} placeholder="F.eks. Lego-brannbil" maxLength={60} />
      <Felt etikett="Hvor mye koster det? (kr)" value={belop} onChangeText={setBelop} keyboardType="decimal-pad" placeholder="400" />
      <T fet v="liten" dempet>
        Bilde barnet ser
      </T>
      <View style={styles.ikoner}>
        {MAL_IKONER.map((i) => (
          <Chip key={i} tekst={i} valgt={ikon === i} onPress={() => setIkon(i)} />
        ))}
      </View>
      {mal && mal.spartOre > 0 ? (
        <T dempet v="liten">
          {kr(mal.spartOre)} ligger allerede i krukka og blir med til det nye målet.
        </T>
      ) : null}
      <Knapp
        tittel="Lagre sparemål"
        deaktivert={!ok}
        onPress={() => {
          if (!ok || ore == null) return;
          sparing.mutate({ type: 'mal', barnId: barn.id, navn, ikon, malOre: ore, gammelt: mal });
          onLukk();
        }}
      />
    </ArkRamme>
  );
}

const styles = StyleSheet.create({
  topp: { flexDirection: 'row', alignItems: 'center', gap: avstand.m },
  mal: { flexDirection: 'row', alignItems: 'center', gap: avstand.m },
  naadd: { borderRadius: radius.m, padding: avstand.m, gap: avstand.s },
  dimme: { flex: 1, backgroundColor: 'rgba(10,16,30,0.45)' },
  ark: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: avstand.xl, maxHeight: 640 },
  hist: { flexDirection: 'row', alignItems: 'center', gap: avstand.s },
  ikoner: { flexDirection: 'row', flexWrap: 'wrap', gap: avstand.s },
});
