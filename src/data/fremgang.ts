import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useOppgaver } from '@/data/familie';
import { useSparemal } from '@/data/sparemal';
import { useUkesummer, useUtforelser } from '@/data/utforelser';
import { merkeNokkel, merker, ukestatistikk, ukestreak, type Merke } from '@/lib/merker';
import { ukeStart } from '@/lib/uke';

/** Ukestreak, denne ukas statistikk, merker og sparemål for ett barn. */
export function useFremgang(barnId: string) {
  const summer = useUkesummer();
  const utforelser = useUtforelser();
  const oppgaver = useOppgaver();
  const sparemal = useSparemal();
  const mal = sparemal.data?.find((s) => s.id === barnId) ?? null;

  return useMemo(() => {
    const uker = ukestatistikk(summer.data ?? [], utforelser.data, barnId);
    const denne = uker.find((u) => u.ukeStart === ukeStart());
    return {
      klar: !summer.isPending && !oppgaver.isPending,
      streak: ukestreak(uker),
      stjernerDenneUka: denne?.stjerner ?? 0,
      dagerDenneUka: denne?.dager ?? new Set<number>(),
      merker: merker(uker, oppgaver.data ?? [], mal),
      sparemal: mal,
    };
  }, [summer.data, summer.isPending, utforelser.data, oppgaver.data, oppgaver.isPending, barnId, mal]);
}

/**
 * Nye merker som ikke er feiret på denne enheten ennå. Første gang lagres alt som allerede er
 * låst opp uten feiring, så barna ikke får en lang rekke feiringer etter oppdateringen.
 */
export function useNyeMerker(barnId: string, alle: Merke[], klar: boolean) {
  const nokkel = `merker.sett.${barnId}`;
  const [sett, setSett] = useState<Set<string> | null>(null);
  const opplast = useMemo(() => alle.filter((m) => m.nivaa != null), [alle]);

  useEffect(() => {
    if (!klar || sett) return;
    AsyncStorage.getItem(nokkel)
      .then((v) => {
        if (v) return setSett(new Set(JSON.parse(v) as string[]));
        const forste = new Set(opplast.map(merkeNokkel));
        setSett(forste);
        return AsyncStorage.setItem(nokkel, JSON.stringify([...forste]));
      })
      .catch(() => setSett(new Set(opplast.map(merkeNokkel))));
  }, [klar, sett, nokkel, opplast]);

  const nye = sett ? opplast.filter((m) => !sett.has(merkeNokkel(m))) : [];

  const markerSett = useCallback(
    (m: Merke) => {
      setSett((s) => {
        const ny = new Set(s ?? []);
        ny.add(merkeNokkel(m));
        AsyncStorage.setItem(nokkel, JSON.stringify([...ny])).catch(() => {});
        return ny;
      });
    },
    [nokkel],
  );

  return { nytt: nye[0] ?? null, markerSett };
}

/** Om sparemålet er nådd og ikke feiret på denne enheten ennå. */
export function useMalFeiring(barnId: string, mal: { navn: string; malOre: number; spartOre: number; antallNaadd: number } | null) {
  const nokkel = `sparemal.feiret.${barnId}`;
  const signatur = mal ? `${mal.navn}|${mal.malOre}|${mal.antallNaadd}` : null;
  const [feiret, setFeiret] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(nokkel)
      .then((v) => setFeiret(v))
      .catch(() => setFeiret(null));
  }, [nokkel]);

  const vis = !!mal && mal.spartOre >= mal.malOre && feiret !== undefined && feiret !== signatur;
  const ferdig = useCallback(() => {
    setFeiret(signatur);
    if (signatur) AsyncStorage.setItem(nokkel, signatur).catch(() => {});
  }, [nokkel, signatur]);

  return { vis, ferdig };
}
