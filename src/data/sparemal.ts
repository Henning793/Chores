import { useMutation } from '@tanstack/react-query';
import { collection, doc, limit, orderBy, query, writeBatch } from 'firebase/firestore';
import { useMemo } from 'react';

import { useAuth } from '@/data/auth';
import { useFamilieId } from '@/data/familie';
import { useLive } from '@/data/live';
import type { SpareEndring, SpareEndringType, Sparemal } from '@/data/typer';
import { db } from '@/lib/firebase';

/** Sparemålene til alle barna (ett per barn, dokument-ID = barnId). */
export function useSparemal() {
  const familieId = useFamilieId();
  const q = useMemo(() => query(collection(db, 'familier', familieId, 'sparemal')), [familieId]);
  return useLive<Sparemal>(['sparemal', familieId], q);
}

/** De siste endringene på ett barns sparing. */
export function useSpareEndringer(barnId: string | null) {
  const familieId = useFamilieId();
  const q = useMemo(
    () =>
      barnId
        ? query(collection(db, 'familier', familieId, 'sparemal', barnId, 'endringer'), orderBy('tid', 'desc'), limit(10))
        : null,
    [familieId, barnId],
  );
  return useLive<SpareEndring>(['sparemal', familieId, 'endringer', barnId], q);
}

/** Ny saldo etter en endring. Kan aldri bli negativ. */
export function nySaldo(saldo: number, type: SpareEndringType, belopOre: number, malOre: number): number {
  switch (type) {
    case 'pluss':
      return saldo + belopOre;
    case 'minus':
      return Math.max(0, saldo - belopOre);
    case 'sett':
      return belopOre;
    case 'kjopt':
      // Målet er kjøpt: det som er spart utover målet blir liggende.
      return Math.max(0, saldo - malOre);
  }
}

const loggFeil = (e: unknown) => console.warn('Lagring feilet', e);

/**
 * Endringer på sparingen. Mål og saldo skrives sammen med en historikkrad i samme batch.
 * Virker uten nett: Firestore viser endringen med en gang og sender den senere.
 */
export function useSparing() {
  const familieId = useFamilieId();
  const { bruker } = useAuth();
  const meg = bruker?.uid ?? '';
  const malRef = (barnId: string) => doc(db, 'familier', familieId, 'sparemal', barnId);

  return useMutation({
    networkMode: 'always',
    mutationFn: async (
      v:
        | { type: 'mal'; barnId: string; navn: string; ikon: string; malOre: number; gammelt: Sparemal | null }
        | { type: SpareEndringType; barnId: string; belopOre: number; notat?: string | null; gammelt: Sparemal },
    ) => {
      const tid = new Date().toISOString();
      const b = writeBatch(db);
      if (v.type === 'mal') {
        b.set(malRef(v.barnId), {
          navn: v.navn.trim(),
          ikon: v.ikon,
          malOre: v.malOre,
          spartOre: v.gammelt?.spartOre ?? 0,
          antallNaadd: v.gammelt?.antallNaadd ?? 0,
          oppdatert: tid,
          oppdatertAv: meg,
        });
      } else {
        const g = v.gammelt;
        const etter = nySaldo(g.spartOre, v.type, v.belopOre, g.malOre);
        b.update(malRef(v.barnId), {
          spartOre: etter,
          antallNaadd: v.type === 'kjopt' ? g.antallNaadd + 1 : g.antallNaadd,
          oppdatert: tid,
          oppdatertAv: meg,
        });
        b.set(doc(collection(malRef(v.barnId), 'endringer')), {
          type: v.type,
          belopOre: v.type === 'kjopt' ? g.malOre : v.belopOre,
          etterOre: etter,
          notat: v.notat?.trim() || null,
          av: meg,
          tid,
        });
      }
      b.commit().catch(loggFeil);
    },
  });
}
