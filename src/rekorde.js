// Bestleistungen auf diesem Gerät (localStorage "vowfire.rekorde"). Unabhängig vom Konto
const SCHLUESSEL = 'vowfire.rekorde';
let R = null;
function lesen() { if (R) return R; try { R = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null'); } catch (_) { /* egal */ } return (R = R && typeof R === 'object' ? R : {}); }
function sichern() { try { localStorage.setItem(SCHLUESSEL, JSON.stringify(R)); } catch (_) { /* egal */ } }

export const MEDAILLEN = [[15, 'Gold', '#ffc93a'], [10, 'Silber', '#d5dbe0'], [5, 'Bronze', '#d08a52']];
export const medaille = (welle) => MEDAILLEN.find(([w]) => welle >= w) || null;
export const punkteText = (n) => Math.round(n).toLocaleString('de-DE');
export const zeitText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const wo = (E) => `${E.karte}|${E.held}|${E.schwierigkeit}`;
export function holen(art, E) { return (lesen()[art] || {})[wo(E)] || null; }
// besser(neu, alt) entscheidet, ob der neue Wert zählt. Rückgabe: true bei Rekord
export function melden(art, E, wert, besser) {
  const A = (lesen()[art] ||= {}), k = wo(E), alt = A[k]; if (alt && !besser(wert, alt)) return false; A[k] = wert; sichern(); return true;
}
// Eine Zeile fürs Hauptmenü, passend zur Auswahl
export function zeile(E) {
  if (E.modus === 'ansturm') { const r = holen('ansturm', E); if (!r) return 'Noch kein Rekord · Bronze ab Welle 5'; const m = medaille(r.welle), n = [...MEDAILLEN].reverse().find(([w]) => r.welle < w); return `Rekord: Welle ${r.welle} · ${punkteText(r.punkte)} Punkte${m ? ' · ' + m[1] : ''}${n ? ` · ${n[1]} ab Welle ${n[0]}` : ''}`; }
  if (E.modus === 'raeumen') { const r = holen('raeumen', E); return r ? `Bestzeit: ${zeitText(r.zeit)}` : 'Noch keine Bestzeit'; }
  const r = holen('kern', E); return r ? `Siege in Folge: höchstens ${r.serie}` : 'Noch kein Sieg';
}
export function kernErgebnis(E, sieg) { const L = lesen(), k = wo(E), S = (L.kernLauf ||= {}); S[k] = sieg ? (S[k] || 0) + 1 : 0; sichern(); if (sieg) melden('kern', E, { serie: S[k] }, (a, b) => a.serie > b.serie); }
