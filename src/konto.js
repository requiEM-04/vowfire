// Konto: Anmeldung mit Name und Passwort (dieselben Konten wie Quizbude und Ashveil) und die Werte je Konto.
// Einziges Modul, das mit Supabase spricht. Geschrieben wird nur über die Datenbank-Funktionen aus
// werkzeug/migrationen/001_vowfire_konto.sql (Row Level Security; der Browser kennt nur den öffentlichen Schlüssel).
// Als Gast bleibt nichts gespeichert. Runden, die nicht ankommen, warten im Browser und gehen beim nächsten Mal raus.
import { textPruefen } from './filter.js?v=0.10.0';

// Öffentliche Werte (gehören in den Browser, das ist so gedacht)
const URL_SB = 'https://jgvjjjiwfjxynbzjaxsg.supabase.co';
const SCHLUESSEL = 'sb_publishable_4aARmNWYUZMedwynENMXiA_l8WJQ-WC';
const P = new URLSearchParams(location.search);
const SP = { auth: 'vowfire.auth', schlange: 'vowfire.warteschlange' };
const lies = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const schreib = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ohne Speicher */ } };
const ohneServer = () => P.get('konto') === 'aus';

// supabase.js einmal laden: als Datei neben index.html oder (Einzeldatei) aus dem eingebetteten Text
let ladeV = null;
function bibliothek() {
  if (window.supabase) return Promise.resolve(window.supabase);
  ladeV ||= new Promise((ok, fehl) => {
    const s = document.createElement('script'), eingebettet = document.getElementById('vw-supabase');
    s.src = eingebettet ? URL.createObjectURL(new Blob([eingebettet.textContent], { type: 'text/javascript' })) : 'vendor/supabase.js';
    s.onload = () => (window.supabase ? ok(window.supabase) : fehl(new Error('supabase.js leer')));
    s.onerror = () => { ladeV = null; fehl(new Error('supabase.js fehlt')); };
    document.head.appendChild(s);
  });
  return ladeV;
}

let sbV = null;
function client() {
  sbV ||= (async () => {
    if (ohneServer()) return null;
    await bibliothek();
    return window.supabase.createClient(URL_SB, SCHLUESSEL, { auth: { storageKey: SP.auth, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  })().catch((e) => { console.warn('Konto: Server nicht verfügbar', e); sbV = null; return null; });
  return sbV;
}

// ---------- Namen wie in Quizbude/Ashveil, damit dieselben Konten gelten ----------
const pw = (p) => p + '#qb26';
function mailVon(name) {
  const lokal = name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\./g, '-').replace(/[^a-z0-9_-]/g, '');
  return `${lokal}@quizbude.app`;
}
export function nameFehler(name, neu = false) {
  if (name.length < 3) return 'Der Name braucht mindestens 3 Zeichen.';
  if (name.length > 16) return 'Der Name darf höchstens 16 Zeichen haben.';
  if (!/^[A-Za-zÄÖÜäöüß0-9_.-]+$/.test(name)) return 'Im Namen gehen nur Buchstaben, Ziffern, Punkt, Strich und Unterstrich.';
  if (neu && /admin/i.test(name)) return 'Dieser Name ist reserviert. Such dir einen anderen aus.';
  if (neu && textPruefen(name) !== 'ok') return 'Den Namen nehmen wir lieber nicht. Such dir einen anderen aus.';
  return '';
}
export const passwortFehler = (p) => (p.length < 4 ? 'Das Passwort braucht mindestens 4 Zeichen.' : '');
function uebersetzen(err) {
  const m = (err?.message || String(err)).toLowerCase();
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('duplicate')) return 'Den Namen gibt es schon. Melde dich damit an oder nimm einen anderen.';
  if (m.includes('invalid login')) return 'Name oder Passwort stimmt nicht.';
  if (m.includes('database error saving new user')) return 'Das Konto ließ sich nicht anlegen. Vielleicht sind neue Konten gerade geschlossen.';
  if (m.includes('rate limit')) return 'Zu viele Versuche. Warte kurz und versuch es dann noch einmal.';
  if (m.includes('could not find the function') || m.includes('does not exist')) return 'Der Server kennt Vowfire noch nicht (Datenbank wird gerade eingerichtet).';
  if (m.includes('fetch') || m.includes('network') || m.includes('load failed') || m.includes('nicht verfügbar')) return 'Der Server ist gerade nicht erreichbar. Versuch es gleich noch einmal.';
  return 'Das hat nicht geklappt: ' + (err?.message || err);
}
const spielerVon = (u) => (u ? { id: u.id, name: u.user_metadata?.name || (u.email || '').split('@')[0] || 'Unbekannt' } : null);

// ---------- Wer spielt ----------
let ich = null;
export const angemeldet = () => ich;
export const gemerkt = () => !ohneServer() && !!lies(SP.auth)?.access_token;

export async function sitzung() {
  const sb = await client(); if (!sb) return (ich = null);
  try { const { data } = await sb.auth.getSession(); ich = spielerVon(data.session?.user); } catch (e) { ich = null; }
  if (ich) schlangeSenden();
  return ich;
}

export async function anmelden(name, passwort, neu = false) {
  name = name.trim();
  const f = nameFehler(name, neu) || passwortFehler(passwort); if (f) throw new Error(f);
  const sb = await client(); if (!sb) throw new Error('Der Server ist gerade nicht erreichbar. Versuch es gleich noch einmal.');
  const { data, error } = neu
    ? await sb.auth.signUp({ email: mailVon(name), password: pw(passwort), options: { data: { name } } })
    : await sb.auth.signInWithPassword({ email: mailVon(name), password: pw(passwort) });
  if (error) throw new Error(uebersetzen(error));
  const u = data.session?.user || data.user;
  if (!data.session) throw new Error('Konto angelegt, aber die Anmeldung fehlt noch. Melde dich einmal mit Name und Passwort an.');
  ich = spielerVon(u); schlangeSenden();
  return ich;
}

export async function abmelden() {
  const sb = await client(); ich = null; schreib(SP.schlange, null);
  try { await sb?.auth.signOut({ scope: 'local' }); } catch (e) { /* egal */ }
}

// ---------- Werte ----------
export async function werteLaden() {
  const sb = await client(); if (!sb || !ich) return null;
  const { data, error } = await sb.rpc('vowfire_laden');
  if (error) throw new Error(uebersetzen(error));
  return data;
}

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

// Runde merken und senden (nur angemeldet). Antwort: { sieg, bestzeit } oder null (wartet noch)
export async function rundeMelden(werte) {
  if (!ich) return null;
  const s = lies(SP.schlange) || [];
  s.push({ id: uuid(), von: ich.id, werte }); schreib(SP.schlange, s.slice(-20));
  return schlangeSenden();
}

let sendet = null;
function schlangeSenden() {
  sendet ||= (async () => {
    let letzte = null;
    try {
      const sb = await client(); if (!sb || !ich) return null;
      for (let versuch = 0; versuch < 6; versuch++) {
        const s = (lies(SP.schlange) || []).filter((r) => r.von === ich.id);
        if (!s.length) break;
        const { data, error } = await sb.rpc('vowfire_runde_melden', { p_id: s[0].id, p_werte: s[0].werte });
        if (error) {
          if (/zu schnell/i.test(error.message)) { await new Promise((r) => setTimeout(r, 2200)); continue; }
          console.warn('Konto: Runde nicht gespeichert', error.message); break;
        }
        letzte = data;
        schreib(SP.schlange, (lies(SP.schlange) || []).filter((r) => r.id !== s[0].id));
      }
    } finally { sendet = null; }
    return letzte;
  })();
  return sendet;
}
