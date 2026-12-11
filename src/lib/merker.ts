// Ukestreak og merker. Alt regnes ut på enheten fra ukesummene (historikk) og avkrysningene
// (denne og forrige uke, inkludert det som ikke er sendt ennå). Ingenting nytt lagres.

import type { Oppgave, Sparemal, Ukesum, Utforelse } from '@/data/typer';
import { erMorgen, leggTilDager, ukeStart, ukedag } from '@/lib/uke';

/** Stjerner en uke må ha for at flammen skal holde. */
export const STJERNER_PER_UKE = 5;

export type UkeStat = {
  ukeStart: string;
  stjerner: number;
  perOppgave: Record<string, number>;
  morgen: number;
  dager: Set<number>;
};

/** Statistikk per uke for ett barn, nyeste først. */
export function ukestatistikk(summer: Ukesum[], utforelser: Utforelse[], barnId: string, na: Date = new Date()): UkeStat[] {
  const denne = ukeStart(na);
  const forrige = leggTilDager(denne, -7);
  const kart = new Map<string, UkeStat>();
  const hent = (uke: string) => {
    let s = kart.get(uke);
    if (!s) {
      s = { ukeStart: uke, stjerner: 0, perOppgave: {}, morgen: 0, dager: new Set() };
      kart.set(uke, s);
    }
    return s;
  };

  for (const u of summer) {
    if (u.barnId !== barnId || u.ukeStart === denne || u.ukeStart === forrige) continue;
    const s = hent(u.ukeStart);
    // Uker fra før tellerne fantes har bare godkjente oppgaver.
    s.stjerner = Math.max(u.antallKryss ?? 0, u.antallGodkjent ?? 0);
    for (const [id, n] of Object.entries(u.perOppgave ?? {})) if (n > 0) s.perOppgave[id] = n;
    s.morgen = Math.max(0, u.morgen ?? 0);
    for (const d of u.dager ?? []) s.dager.add(d);
  }

  for (const u of utforelser) {
    if (u.barnId !== barnId || (u.ukeStart !== denne && u.ukeStart !== forrige)) continue;
    const s = hent(u.ukeStart);
    const t = new Date(u.utfort);
    s.stjerner += 1;
    s.perOppgave[u.oppgaveId] = (s.perOppgave[u.oppgaveId] ?? 0) + 1;
    if (erMorgen(t)) s.morgen += 1;
    s.dager.add(ukedag(t));
  }

  return [...kart.values()].sort((a, b) => b.ukeStart.localeCompare(a.ukeStart));
}

const holder = (s: UkeStat | undefined) => (s?.stjerner ?? 0) >= STJERNER_PER_UKE;

/**
 * Uker på rad med minst STJERNER_PER_UKE stjerner. Uka som pågår teller når den har nok,
 * ellers er flammen fortsatt i live fra forrige uke.
 */
export function ukestreak(uker: UkeStat[], na: Date = new Date()): number {
  const kart = new Map(uker.map((u) => [u.ukeStart, u]));
  let uke = ukeStart(na);
  if (!holder(kart.get(uke))) uke = leggTilDager(uke, -7);
  let antall = 0;
  while (holder(kart.get(uke))) {
    antall += 1;
    uke = leggTilDager(uke, -7);
  }
  return antall;
}

/** Lengste streak noensinne. */
export function besteStreak(uker: UkeStat[]): number {
  const holdt = new Set(uker.filter(holder).map((u) => u.ukeStart));
  let beste = 0;
  for (const uke of holdt) {
    if (holdt.has(leggTilDager(uke, -7))) continue; // ikke starten på en rekke
    let n = 0;
    let u = uke;
    while (holdt.has(u)) {
      n += 1;
      u = leggTilDager(u, 7);
    }
    beste = Math.max(beste, n);
  }
  return beste;
}

export type Merke = {
  /** Stabil nøkkel, f.eks. «stjerner» eller «oppgave:abc». */
  id: string;
  ikon: string;
  navn: string;
  farge: string;
  /** Hva som må til, kort. */
  krav: string;
  /** Nådd nivå (f.eks. 25), 1 for merker uten nivåer, eller null hvis ikke låst opp. */
  nivaa: number | null;
  /** Neste nivå å jakte på, eller null. */
  neste: number | null;
  /** Vis nivået som tall på merket. */
  visTall: boolean;
};

function trinn(verdi: number, nivaaer: number[]): { nivaa: number | null; neste: number | null } {
  const naadd = nivaaer.filter((n) => verdi >= n);
  return { nivaa: naadd.length ? naadd[naadd.length - 1] : null, neste: nivaaer.find((n) => verdi < n) ?? null };
}

const OPPGAVE_NIVAAER = [10, 25, 50];
const MESTER_KRAV = 10;

/** Alle merker for ett barn, i fast rekkefølge. */
export function merker(uker: UkeStat[], oppgaver: Oppgave[], sparemal: Sparemal | null): Merke[] {
  const totalt = uker.reduce((s, u) => s + u.stjerner, 0);
  const perOppgave: Record<string, number> = {};
  for (const u of uker) for (const [id, n] of Object.entries(u.perOppgave)) perOppgave[id] = (perOppgave[id] ?? 0) + n;
  const mal = sparemal ? sparemal.antallNaadd + (sparemal.spartOre >= sparemal.malOre ? 1 : 0) : 0;
  const ett = (ok: boolean) => ({ nivaa: ok ? 1 : null, neste: ok ? null : 1 });

  const liste: Merke[] = [
    { id: 'flamme', ikon: '🔥', navn: 'Flamme', farge: '#FF8A3D', krav: `Uker på rad med ${STJERNER_PER_UKE} stjerner`, visTall: true, ...trinn(besteStreak(uker), [2, 4, 8, 12]) },
    { id: 'stjerner', ikon: '⭐', navn: 'Stjernesamler', farge: '#FFC43D', krav: 'Stjerner til sammen', visTall: true, ...trinn(totalt, [10, 50, 100, 250]) },
    { id: 'morgen', ikon: '🌅', navn: 'Morgenfugl', farge: '#F7A6C4', krav: 'En oppgave før klokka 8', visTall: false, ...ett(uker.some((u) => u.morgen > 0)) },
    { id: 'sparing', ikon: '🎯', navn: 'Spareklar', farge: '#7ED6A8', krav: 'Nådd et sparemål', visTall: true, ...trinn(mal, [1, 3, 5]) },
    { id: 'allsidig', ikon: '🌈', navn: 'Allsidig', farge: '#B99CFF', krav: '5 ulike oppgaver i én uke', visTall: false, ...ett(uker.some((u) => Object.keys(u.perOppgave).length >= 5)) },
    { id: 'fulluke', ikon: '💯', navn: 'Full uke', farge: '#FFC43D', krav: 'Noe gjort alle 7 dagene i en uke', visTall: false, ...ett(uker.some((u) => u.dager.size >= 7)) },
    ...oppgaver.map((o) => ({
      id: `oppgave:${o.id}`,
      ikon: o.ikon || '⭐',
      navn: o.tittel,
      farge: '#4FB3FF',
      krav: `${o.tittel} 10, 25 og 50 ganger`,
      visTall: true,
      ...trinn(perOppgave[o.id] ?? 0, OPPGAVE_NIVAAER),
    })),
  ];
  const opplast = liste.filter((m) => m.nivaa != null).length;
  liste.push({ id: 'mester', ikon: '🏆', navn: 'Mester', farge: '#FFD54A', krav: `${MESTER_KRAV} andre merker`, visTall: false, ...ett(opplast >= MESTER_KRAV) });
  return liste;
}

/** Nøkkel som endres når et merke låses opp eller går opp et nivå. */
export const merkeNokkel = (m: Merke) => `${m.id}:${m.nivaa}`;
