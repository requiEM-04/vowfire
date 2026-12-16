-- Vowfire: Werte je Konto. Gleiches Supabase-Projekt und dieselben Konten wie Quizbude/Ashveil (Name + Passwort).
-- Alles trägt das Kürzel vowfire_, fremde Objekte (Quizbude, wisp_, ashveil_) bleiben unberührt.
-- Wiederholbar: kann gefahrlos mehrmals eingespielt werden (Supabase: SQL Editor → einfügen → Run).
--
-- Sicherheit: Row Level Security auf allen Tabellen. Lesen nur die eigenen Zeilen, direktes Schreiben gar nicht.
-- Geschrieben wird nur über vowfire_runde_melden (security definer), die jeden Wert prüft und kappt.
-- Der Browser kennt nur den öffentlichen Schlüssel (src/konto.js), nie den service_role-Schlüssel.

-- ---------- Summen und Bestzeiten je Konto ----------
create table if not exists public.vowfire_werte (
  von uuid primary key references auth.users on delete cascade,
  runden int not null default 0 check (runden >= 0),
  siege int not null default 0 check (siege >= 0),
  tode int not null default 0 check (tode >= 0),
  kills int not null default 0 check (kills >= 0),
  kopf int not null default 0 check (kopf >= 0),
  schuesse int not null default 0 check (schuesse >= 0),
  treffer int not null default 0 check (treffer >= 0),
  erlitten numeric not null default 0 check (erlitten >= 0),
  spielzeit numeric not null default 0 check (spielzeit >= 0),
  bestzeit jsonb not null default '{}'::jsonb check (octet_length(bestzeit::text) <= 200),
  erstellt timestamptz not null default now(),
  aktualisiert timestamptz not null default now()
);

-- ---------- Letzte Runden (je Konto die neuesten 20) ----------
create table if not exists public.vowfire_runden (
  von uuid not null references auth.users on delete cascade,
  id uuid not null,
  zeit timestamptz not null default now(),
  werte jsonb not null default '{}'::jsonb check (octet_length(werte::text) <= 600),
  primary key (von, id)
);
create index if not exists vowfire_runden_neu on public.vowfire_runden (von, zeit desc);

-- ---------- Rechte: lesen nur die eigenen Zeilen, schreiben nur über die Funktion ----------
alter table public.vowfire_werte enable row level security;
alter table public.vowfire_runden enable row level security;
revoke all on public.vowfire_werte, public.vowfire_runden from anon, authenticated;
grant select on public.vowfire_werte, public.vowfire_runden to authenticated;
drop policy if exists vowfire_werte_lesen on public.vowfire_werte;
create policy vowfire_werte_lesen on public.vowfire_werte for select to authenticated using (von = (select auth.uid()));
drop policy if exists vowfire_runden_lesen on public.vowfire_runden;
create policy vowfire_runden_lesen on public.vowfire_runden for select to authenticated using (von = (select auth.uid()));

-- Hilfe: ganze Zahl aus jsonb, auf 0 … obergrenze gekappt (alles andere zählt 0)
create or replace function public.vowfire_zahl(p jsonb, p_max numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'number' then least(greatest((p #>> '{}')::numeric, 0), p_max) else 0 end
$$;
revoke all on function public.vowfire_zahl(jsonb, numeric) from public, anon, authenticated;

-- ---------- Alles des eigenen Kontos laden ----------
create or replace function public.vowfire_laden() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare ich uuid := auth.uid();
begin
  if ich is null then raise exception 'Nicht angemeldet'; end if;
  return jsonb_build_object(
    'werte', (select jsonb_build_object('runden', w.runden, 'siege', w.siege, 'tode', w.tode, 'kills', w.kills, 'kopf', w.kopf,
               'schuesse', w.schuesse, 'treffer', w.treffer, 'erlitten', w.erlitten, 'spielzeit', w.spielzeit, 'bestzeit', w.bestzeit, 'seit', w.erstellt)
              from public.vowfire_werte w where w.von = ich),
    'runden', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'zeit', r.zeit, 'werte', r.werte) order by r.zeit desc)
               from (select * from public.vowfire_runden where von = ich order by zeit desc limit 10) r), '[]'::jsonb)
  );
end $$;

-- ---------- Eine Runde melden ----------
-- p_id: Nummer der Runde (kommt sie doppelt an, zählt sie nur einmal).
-- p_werte: { sieg, schwierigkeit, dauer, kills, kopf, schuesse, treffer, erlitten } – alles wird geprüft und gekappt.
create or replace function public.vowfire_runde_melden(p_id uuid, p_werte jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid(); w public.vowfire_werte;
  v_sieg boolean; v_stufe text; v_dauer numeric; v_kills int; v_kopf int; v_schuesse int; v_treffer int; v_erlitten numeric; v_alt numeric;
begin
  if ich is null then raise exception 'Nicht angemeldet'; end if;
  if p_id is null or jsonb_typeof(p_werte) <> 'object' then raise exception 'Ungültige Runde'; end if;
  insert into public.vowfire_werte (von) values (ich) on conflict (von) do nothing;
  select * into w from public.vowfire_werte where von = ich for update;
  if exists (select 1 from public.vowfire_runden where von = ich and id = p_id) then return jsonb_build_object('doppelt', true); end if;
  if w.aktualisiert > now() - interval '2 seconds' and w.runden > 0 then raise exception 'Zu schnell gemeldet'; end if;

  v_sieg := coalesce(p_werte -> 'sieg' = 'true'::jsonb, false);
  v_stufe := case when p_werte ->> 'schwierigkeit' in ('leicht', 'mittel', 'schwer') then p_werte ->> 'schwierigkeit' else 'mittel' end;
  v_dauer := round(public.vowfire_zahl(p_werte -> 'dauer', 3600), 2);
  v_kills := public.vowfire_zahl(p_werte -> 'kills', 5)::int;
  v_schuesse := public.vowfire_zahl(p_werte -> 'schuesse', 5000)::int;
  v_treffer := least(public.vowfire_zahl(p_werte -> 'treffer', 5000)::int, v_schuesse);
  v_kopf := least(public.vowfire_zahl(p_werte -> 'kopf', 5000)::int, v_treffer);
  v_erlitten := round(public.vowfire_zahl(p_werte -> 'erlitten', 100000));
  -- Ein Sieg braucht alle 5 Gegner und mindestens 10 Sekunden
  if v_sieg and (v_kills < 5 or v_dauer < 10) then v_sieg := false; end if;

  v_alt := (w.bestzeit ->> v_stufe)::numeric;
  update public.vowfire_werte set
    runden = runden + 1, siege = siege + v_sieg::int, tode = tode + (not v_sieg)::int,
    kills = kills + v_kills, kopf = kopf + v_kopf,
    schuesse = schuesse + v_schuesse, treffer = treffer + v_treffer,
    erlitten = erlitten + v_erlitten, spielzeit = spielzeit + v_dauer,
    bestzeit = case when v_sieg and (v_alt is null or v_dauer < v_alt) then jsonb_set(bestzeit, array[v_stufe], to_jsonb(v_dauer)) else bestzeit end,
    aktualisiert = now()
  where von = ich;

  insert into public.vowfire_runden (von, id, werte) values (ich, p_id, jsonb_build_object(
    'sieg', v_sieg, 'schwierigkeit', v_stufe, 'dauer', v_dauer, 'kills', v_kills, 'kopf', v_kopf, 'schuesse', v_schuesse, 'treffer', v_treffer, 'erlitten', v_erlitten));
  delete from public.vowfire_runden where von = ich and id in (select id from public.vowfire_runden where von = ich order by zeit desc offset 20);

  return jsonb_build_object('sieg', v_sieg, 'bestzeit', v_sieg and (v_alt is null or v_dauer < v_alt));
end $$;

revoke all on function public.vowfire_laden() from public, anon;
revoke all on function public.vowfire_runde_melden(uuid, jsonb) from public, anon;
grant execute on function public.vowfire_laden() to authenticated;
grant execute on function public.vowfire_runde_melden(uuid, jsonb) to authenticated;
