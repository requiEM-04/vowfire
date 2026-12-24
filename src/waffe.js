// Waffe des Spielers: Schießen (Muster, Streuung), Nachladen, Ziehen, Waffe als eigene Bildebene
import * as THREE from 'three';
import { ein, tasteFrisch } from './eingabe.js?v=0.8.0';
import { HAUER } from './waffen_daten.js?v=0.8.0';
import { klonen, teil } from './modelle.js?v=0.8.0';
import { wackelFaktor, blitzFaktor } from './einstellungen.js?v=0.8.0';
import { Schwarm, BILD } from './schwarm.js?v=0.8.0';
import { neueProbe } from './material.js?v=0.8.0';

const DEG = Math.PI / 180;
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion();

class Feder {
  constructor(k = 160, d = 18) { this.x = 0; this.v = 0; this.k = k; this.d = d; }
  stoss(v) { this.v += v; }
  tick(dt) { const a = -this.k * this.x - this.d * this.v; this.v += a * dt; this.x += this.v * dt; }
}

export class Waffe {
  constructor(spiel) {
    this.spiel = spiel; this.w = HAUER;
    this.mag = this.w.magazin; this.reserve = this.w.reserve;
    this.zustand = 'ziehen'; this.zeit = 0; this.cooldown = 0;
    this.schussIndex = 0; this.seitSchuss = 9; this.salve = 0;
    this.zielen = 0;
    this.kick = { nick: 0, gier: 0 };
    this.nachladeDauer = 0; this.leerNachladen = false;

    // Bildebene
    this.szene = new THREE.Scene();
    this.kamera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    // Licht: dieselben Proben wie die Welt, ins Kamera-System gedreht; dazu die Sonne, wenn der Spieler in ihr steht
    this.probe = neueProbe(); this.sonne = new THREE.DirectionalLight(0xffffff, 0); this.szene.add(this.sonne, this.sonne.target); this.sonnig = 0;
    this.akzent = { value: new THREE.Vector4(0, 0, 0, 0) }; // färbt die orangen Teile in der Farbe des Helden
    this.halter = new THREE.Group(); this.szene.add(this.halter);
    this.modell = klonen('hauer', this.probe, this.akzent); this.modell.traverse((o) => { if (o.isMesh && o.material.map) o.material.color.setScalar(1.9); }); this.halter.add(this.modell);
    this.magazinTeil = teil(this.modell, 'magazin'); this.magStart = this.magazinTeil.position.clone();
    this.verschluss = teil(this.modell, 'verschluss'); this.verschlussStart = this.verschluss.position.clone();
    this.muendung = teil(this.modell, 'muendung'); this.auswurf = teil(this.modell, 'auswurf');
    // Mündungsfeuer und Rauchfaden in der Waffen-Ebene
    this.schwarm = new Schwarm(this.szene, spiel.fxTex.teilchen, 60, new THREE.Vector2(0.01, 0.1)); this.hitze = 0; this.rauchUhr = 0;
    this.vmLicht = new THREE.PointLight(0xffb060, 0, 1.6, 2); this.muendung.add(this.vmLicht);
    // Rotpunkt
    const pc = document.createElement('canvas'); pc.width = pc.height = 32; const px = pc.getContext('2d');
    const pg = px.createRadialGradient(16, 16, 0, 16, 16, 16); pg.addColorStop(0, 'rgba(255,90,60,1)'); pg.addColorStop(0.25, 'rgba(255,40,20,.9)'); pg.addColorStop(1, 'rgba(255,0,0,0)'); px.fillStyle = pg; px.fillRect(0, 0, 32, 32);
    this.punkt = new THREE.Mesh(new THREE.PlaneGeometry(0.011, 0.011), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, depthTest: false }));
    this.punkt.renderOrder = 10; this.szene.add(this.punkt);

    this.federZ = new Feder(220, 22); this.federNick = new Feder(170, 16); this.federRoll = new Feder(120, 12); this.federX = new Feder(150, 16); this.federY = new Feder(130, 13);
    this.sway = { x: 0, y: 0 }; this.bob = 0; this.vsZeit = 9;
    this.ruhe = new THREE.Vector3(0.19, -0.205, -0.50); this.seitNeig = 0;
    this.zielPos = new THREE.Vector3(0, -0.0992, -0.26);
    this.zeigen = true;
  }

  neu() { this.mag = this.w.magazin; this.reserve = this.w.reserve; this.ziehenStart(); this.schussIndex = 0; this.salve = 0; this.zielen = 0; this.cooldown = 0; this.autoNachladen = 0; this.hitze = 0; this.schwarm.leeren(); this.kick.nick = this.kick.gier = 0; }
  ziehenStart() { this.zustand = 'ziehen'; this.zeit = 0; }

  get muster() { return this.w.muster; }

  // ---------- fester Takt ----------
  tick(dt, sp) {
    const spiel = this.spiel;
    this.zeit += dt; this.cooldown -= dt; this.seitSchuss += dt;
    const zielWunsch = ein.maus[2] && this.zustand !== 'nachladen' && !sp.zugAktiv && this.spiel.faehigkeitAktiv() === false;
    this.zielen = Math.max(0, Math.min(1, this.zielen + (zielWunsch ? dt / 0.16 : -dt / 0.13)));
    sp.zielt = this.zielen > 0.5;

    if (this.seitSchuss > this.w.erholung) { this.schussIndex = 0; this.salve = 0; }
    // Kamera gleitet zurück
    const zur = this.seitSchuss > 0.08 ? 1 - Math.exp(-dt * 9) : 0;
    this.kick.nick -= this.kick.nick * zur; this.kick.gier -= this.kick.gier * zur;

    if (this.zustand === 'ziehen' && this.zeit >= this.w.ziehen) this.zustand = 'bereit';
    if (this.zustand === 'nachladen' && this.zeit >= this.nachladeDauer) {
      const brauch = this.w.magazin - this.mag;
      const nimm = spiel.test.unendlich ? brauch : Math.min(brauch, this.reserve);
      this.mag += nimm; if (!spiel.test.unendlich) this.reserve -= nimm;
      this.zustand = 'bereit';
    }
    if (this.zustand === 'nachladen') this.nachladeTon();

    if (this.autoNachladen > 0) { this.autoNachladen -= dt; if (this.autoNachladen <= 0 && this.zustand === 'bereit' && this.mag === 0) this.nachladenStart(); }
    if (spiel.faehigkeitAktiv() || sp.gesperrt) return;
    if (tasteFrisch('nachladen') && this.zustand === 'bereit' && this.mag < this.w.magazin && (this.reserve > 0 || spiel.test.unendlich)) this.nachladenStart();

    if ((ein.maus[0] || ein.mausFrisch[0]) && this.zustand === 'bereit' && this.cooldown <= 0) {
      if (this.mag <= 0) {
        if (ein.mausFrisch[0]) spiel.ton.spielen('leer');
        if (this.reserve > 0 || spiel.test.unendlich) this.nachladenStart();
      } else this.schiessen(sp);
    }
  }

  nachladenStart() {
    this.zustand = 'nachladen'; this.zeit = 0; this.leerNachladen = this.mag === 0;
    this.nachladeDauer = this.leerNachladen ? this.w.nachladenLeer : this.w.nachladen;
    this.tonMarken = { raus: false, rein: false, versch: false };
  }

  nachladeTon() {
    const k = this.zeit / this.nachladeDauer, m = this.tonMarken;
    if (!m.raus && k > 0.14) { m.raus = true; this.spiel.ton.spielen('magRaus', { laut: 0.6 }); this.federRoll.stoss(1.2); }
    if (!m.rein && k > 0.55) { m.rein = true; this.spiel.ton.spielen('magRein', { laut: 0.7 }); this.federY.stoss(0.35); this.federNick.stoss(0.9); }
    if (this.leerNachladen && !m.versch && k > 0.78) { m.versch = true; this.spiel.ton.spielen('verschluss', { laut: 0.6 }); this.federZ.stoss(0.7); this.federRoll.stoss(-1.4); }
  }

  streuung(sp) {
    const w = this.w;
    let s = w.streuStehen + Math.min(w.streuMax, this.salve * w.streuJeSchuss);
    const v = sp.tempo || 0;
    if (!sp.amBoden || sp.zugAktiv) s += sp.zugAktiv ? 8 : w.streuSprung;
    else if (v > 0.5) s += (sp.tempoArt === 'laufen' && v > 3.5) ? w.streuLaufen * Math.min(1, v / 5.4) : w.streuLeise * Math.min(1, v / 3);
    if (sp.duck > 0.5) s *= w.streuGeduckt;
    if (this.zielen > 0.5) s *= w.zielenStreu;
    return s;
  }

  schiessen(sp) {
    const spiel = this.spiel, w = this.w;
    this.cooldown += 60 / w.kadenz; if (this.cooldown < 0) this.cooldown = 0;
    if (!spiel.test.unendlich) this.mag--;
    const idx = Math.min(this.schussIndex, w.muster.length - 1);
    const vorher = idx > 0 ? w.muster[idx - 1] : [0, 0];
    const m = w.muster[idx];
    const mf = (this.zielen > 0.5 ? w.zielenMuster : 1) * (ein.touch && spiel.einst.zielhilfe !== 'aus' ? 0.6 : 1); // am Handy lässt sich Rückstoß kaum ausgleichen
    // Kamera macht nur einen Teil mit
    this.kick.nick += (m[0] - vorher[0]) * w.kameraAnteil * mf * DEG;
    this.kick.gier += (m[1] - vorher[1]) * w.kameraAnteil * mf * DEG;
    this.schussIndex++; this.salve++; this.seitSchuss = 0;
    // Richtung: Blick ohne Kamera-Kick + volles Muster + Streuung
    const s = this.streuung(sp) * DEG;
    const ra = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * s;
    const zf = w.zufall * DEG;
    const nick = sp.nick + m[0] * mf * DEG + Math.sin(ra) * rr + (Math.random() - 0.5) * zf;
    const gier = sp.gier - m[1] * mf * DEG + Math.cos(ra) * rr + (Math.random() - 0.5) * zf;
    const dir = new THREE.Vector3(-Math.sin(gier) * Math.cos(nick), Math.sin(nick), -Math.cos(gier) * Math.cos(nick));
    const auge = spiel.augePos();
    spiel.schussAuswerten(auge, dir, w, 'spieler');
    // Bildebene
    this.federZ.stoss(1.3); this.federNick.stoss(1.0 + Math.random() * 0.3); this.federRoll.stoss((Math.random() - 0.3) * 1.6); this.federX.stoss((Math.random() - 0.5) * 0.4);
    this.vsZeit = 0;
    this.hitze = Math.min(1, this.hitze + 0.09); this.muendungsfeuer();
    // Licht in der Welt: schwach, damit Dauerfeuer nicht flackert
    const mw = this.muendungWelt();
    spiel.effekte.licht(mw, 0xffb066, 1.8, 4, 0.05);
    // Hülse
    const aw = this.auswurfWelt();
    const rechts = V.set(1, 0, 0).applyQuaternion(spiel.kamera.quaternion);
    const hoch = V2.set(0, 1, 0).applyQuaternion(spiel.kamera.quaternion);
    spiel.effekte.huelse(aw, rechts.clone().multiplyScalar(2.2 + Math.random()).add(hoch.clone().multiplyScalar(1.6 + Math.random())).add(sp.vel));
    // Ton
    if (spiel.held.schluckt(sp.pos)) spiel.ton.spielen('schussStill', { laut: 0.7, hall: 0.03 }); else spiel.ton.spielen('schuss', { laut: 0.95, hall: 0.55 });
    spiel.geraeusch(sp.pos, 40, 'schuss');
    spiel.statistik.schuesse++;
    if (this.mag === 0 && (this.reserve > 0 || spiel.test.unendlich)) this.autoNachladen = 0.22;
  }

  muendungsfeuer() {
    const b = blitzFaktor(), m = this.muendungHand(), S = this.schwarm, z = 1 - this.zielen * 0.35, d = V2.set(0, 0, -1).transformDirection(this.halter.matrixWorld);
    S.neu({ p: m, leben: 0.032 + Math.random() * 0.014, groesse: (0.20 + Math.random() * 0.12) * z, alpha: 1.5 * b, add: 1, bild: BILD.blitz + Math.floor(Math.random() * 4), farbe: [2.2, 2, 1.8] });
    for (let i = 0; i < 3; i++) { const w = this.blitzDreh = (this.blitzDreh || 0) + 2.09 + (i ? 0 : Math.random()), l = (0.10 + Math.random() * 0.10) * z, ri = V.set(Math.cos(w) * 0.75, Math.sin(w) * 0.75, 0).add(d).normalize(); S.neu({ p: m.clone().addScaledVector(ri, l * 0.45), leben: 0.034, groesse: l * 0.55, alpha: 1.4 * b, add: 1, bild: BILD.flamme + (i & 1), strecke: ri.clone().multiplyScalar(l), farbe: [2.2, 2, 1.8] }); }
    S.neu({ p: m, leben: 0.05, groesse: 0.55 * z, alpha: 0.5 * b, add: 1, bild: BILD.schein, farbe: [0.9, 0.45, 0.15] });
    this.vmLicht.intensity = 0.55 * b;
  }
  muendungHand() { this.halter.updateMatrixWorld(true); return this.muendung.getWorldPosition(new THREE.Vector3()); }

  muendungWelt() {
    this.halter.updateMatrixWorld(true);
    const p = new THREE.Vector3(); this.muendung.getWorldPosition(p);
    return p.applyMatrix4(this.spiel.kamera.matrixWorld);
  }
  auswurfWelt() {
    const p = new THREE.Vector3(); this.auswurf.getWorldPosition(p);
    return p.applyMatrix4(this.spiel.kamera.matrixWorld);
  }

  // Licht der Umgebung auf Waffe und Werkzeuge
  licht(dt, k) {
    const sp = this.spiel, w = sp.welt; if (!w.proben) return; Q.copy(k.quaternion).invert();
    V.set(0.12, -0.15, -0.4).applyQuaternion(k.quaternion).add(k.position); w.proben.setzen(this.probe, V.x, V.y, V.z, Math.min(1, dt * 9), Q);
    const zu = V2.subVectors(sp.sonne.position, sp.sonne.target.position).normalize(), frei = sp.sonne.intensity > 0 && !w.strahl(V, zu, 60) ? 1 : 0; this.sonnig += (frei - this.sonnig) * Math.min(1, dt * 10);
    this.sonne.color.copy(sp.sonne.color); this.sonne.intensity = sp.sonne.intensity * this.sonnig; this.sonne.position.copy(zu).applyQuaternion(Q).multiplyScalar(5);
    this.szene.environmentRotation.setFromQuaternion(Q);
  }

  // ---------- je Bild (Bewegung der Waffe) ----------
  bild(dt, sp, mausDx, mausDy) {
    const wf = Math.max(0.35, wackelFaktor());
    for (const f of [this.federZ, this.federNick, this.federRoll, this.federX, this.federY]) f.tick(Math.min(dt, 1 / 30));
    // Nachziehen bei Mausbewegung
    const zielK = this.zielen;
    this.sway.x += (-mausDx * 0.00009 - this.sway.x) * Math.min(1, dt * 10);
    this.sway.y += (mausDy * 0.00009 - this.sway.y) * Math.min(1, dt * 10);
    this.sway.x = THREE.MathUtils.clamp(this.sway.x, -0.03, 0.03); this.sway.y = THREE.MathUtils.clamp(this.sway.y, -0.03, 0.03);
    // Wippen
    const v = sp.amBoden ? Math.min(1, (sp.tempo || 0) / 5.4) : 0;
    this.bob += dt * (6 + v * 5) * (v > 0.05 ? 1 : 0.3);
    const ba = (0.004 + v * 0.012) * (1 - zielK * 0.85) * wf;
    const bobX = Math.sin(this.bob) * ba, bobY = -Math.abs(Math.cos(this.bob)) * ba * 0.8;
    // seitlich laufen: Waffe neigt sich; Sprung und Landung drücken sie nach
    const seit = (sp.vel.x * Math.cos(sp.gier) - sp.vel.z * Math.sin(sp.gier)) / 5.4; this.seitNeig += (THREE.MathUtils.clamp(seit, -1, 1) - this.seitNeig) * Math.min(1, dt * 7);
    if (sp.stoss) { this.federY.stoss(-sp.stoss * wf); this.federNick.stoss(-sp.stoss * 1.2 * wf); sp.stoss = 0; }
    const atem = Math.sin(performance.now() / 1000 * 1.3) * 0.0015 * (1 - zielK);

    const pos = new THREE.Vector3().lerpVectors(this.ruhe, this.zielPos, easeInOut(zielK));
    // Ziehen: von unten hoch
    let dzN = 0, dzY = 0, rotX = 0, rotZ = 0;
    if (this.zustand === 'ziehen') { const k = easeOut(Math.min(1, this.zeit / this.w.ziehen)); dzY = -(1 - k) * 0.25; rotX = -(1 - k) * 0.9; rotZ = (1 - k) * 0.4; }
    // Werkzeug in Gebrauch: Gewehr sinkt aus dem Bild
    this.weg = (this.weg || 0) + ((this.spiel.faehigkeitAktiv() ? 1 : 0) - (this.weg || 0)) * Math.min(1, dt * 14); if (this.weg > 0.01) { dzY -= this.weg * 0.34; rotX -= this.weg * 0.7; rotZ += this.weg * 0.35; }
    // Nachladen ohne Hände: kippen, Magazin raus, neues rein, Verschluss
    this.magazinTeil.position.copy(this.magStart); this.magazinTeil.visible = true;
    this.verschluss.position.copy(this.verschlussStart);
    if (this.zustand === 'nachladen') {
      const k = this.zeit / this.nachladeDauer;
      const kipp = k < 0.15 ? easeInOut(k / 0.15) : k > 0.85 ? 1 - easeInOut((k - 0.85) / 0.15) : 1;
      rotZ += kipp * 0.42; rotX += kipp * 0.22; dzY += -kipp * 0.035;
      if (k > 0.14 && k < 0.5) { const m = (k - 0.14) / 0.12; this.magazinTeil.position.y -= Math.min(1, m) * 0.25 + Math.max(0, m - 1) * 0.3; this.magazinTeil.visible = m < 1.6; }
      else if (k >= 0.5 && k < 0.62) { const m = 1 - (k - 0.5) / 0.12; this.magazinTeil.position.y -= easeOut(m) * 0.16; this.magazinTeil.position.z += m * 0.02; }
      if (k > 0.55 && k < 0.6) { rotX -= 0.06; }
      if (this.leerNachladen && k > 0.74 && k < 0.84) { const m = (k - 0.74) / 0.1; this.verschluss.position.z += Math.sin(m * Math.PI) * 0.045; rotZ -= Math.sin(m * Math.PI) * 0.05; }
    }
    // Verschluss zuckt beim Schuss, bleibt bei leerem Magazin offen
    if (this.mag === 0 && !(this.zustand === 'nachladen' && this.zeit / this.nachladeDauer > 0.82)) this.verschluss.position.z += 0.03;
    this.vsZeit += dt; if (this.vsZeit < 0.06) this.verschluss.position.z += Math.sin(this.vsZeit / 0.06 * Math.PI) * 0.035 * (this.mag ? 1 : 0);

    const rz = this.federZ.x * 0.03 * (1 - zielK * 0.4);
    this.halter.position.set(pos.x + bobX + this.sway.x + this.federX.x * 0.004, pos.y + bobY + atem + this.sway.y + dzY + this.federY.x * 0.05 * (1 - zielK * 0.7) + (sp.amBoden ? 0 : THREE.MathUtils.clamp(-sp.vel.y * 0.003, -0.012, 0.012) * wf), pos.z + rz + dzN);
    this.halter.rotation.set(this.federNick.x * 0.05 * (1 - zielK * 0.5) + rotX + this.sway.y * 1.5, this.sway.x * 2 + this.federX.x * 0.01, this.federRoll.x * 0.03 + rotZ + this.sway.x * -1.2 - this.seitNeig * 0.05 * (1 - zielK * 0.8) * wf);
    // Rotpunkt
    this.punkt.position.set(0, 0, -0.6);
    this.punkt.visible = zielK > 0.85 && this.zustand !== 'nachladen';
    // heißer Lauf raucht nach
    this.hitze = Math.max(0, this.hitze - dt * 0.28); this.rauchUhr -= dt;
    if (this.hitze > 0.35 && this.seitSchuss > 0.12 && this.rauchUhr <= 0) { this.rauchUhr = 0.05; const u = this.spiel.effekte.beleuchtet([0.75, 0.75, 0.78], V.copy(this.spiel.kamera.position)); this.schwarm.neu({ p: this.muendungHand(), v: V2.set((Math.random() - 0.5) * 0.05, 0.16, 0.02), leben: 0.9, groesse: 0.022, wachs: 3.5, alpha: 0.22 * this.hitze, bild: Math.floor(Math.random() * 4), farbe: u, ein: 0.15, drehV: 1 }); }
    this.schwarm.tick(dt);
    this.vmLicht.intensity *= Math.exp(-dt * 40);
    // Sichtfeld der Bildebene
    this.kamera.fov = 58 - zielK * 10; this.kamera.updateProjectionMatrix();
  }
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
