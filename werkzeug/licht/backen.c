// Licht-Berechnung (Pfadverfolgung) für die Karten: indirektes Sonnenlicht, Himmel, Lampen.
// gcc -O3 -march=native -ffast-math -fopenmp backen.c -o backen -lm ; ./backen szene.bin ergebnis.bin <Strahlen>
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float a, float b, float c) { V r = {a, b, c}; return r; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static inline V mulv(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V kreuz(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V norm(V a) { return mul(a, 1.f / sqrtf(dot(a, a) + 1e-20f)); }
typedef struct { V a, e1, e2, n, alb; } Tri;
typedef struct { V mn, mx; int links, anz; } Knoten;  // anz>0: Blatt ab links
typedef struct { V c, u, w, n, L; float fl; } Lampe;
static Tri *T; static int nT; static Knoten *K; static int nK; static int *ord; static V *mitte;
static Lampe *lam; static int nLam; static V sonneD, sonneE; static float himmelAn;

static int bauen(int a, int b) {
  int k = nK++; V mn = v(1e9, 1e9, 1e9), mx = v(-1e9, -1e9, -1e9), cn = mn, cx = mx;
  for (int i = a; i < b; i++) { Tri *t = &T[ord[i]]; V p[3] = {t->a, add(t->a, t->e1), add(t->a, t->e2)};
    for (int j = 0; j < 3; j++) { mn = v(fminf(mn.x, p[j].x), fminf(mn.y, p[j].y), fminf(mn.z, p[j].z)); mx = v(fmaxf(mx.x, p[j].x), fmaxf(mx.y, p[j].y), fmaxf(mx.z, p[j].z)); }
    V c = mitte[ord[i]]; cn = v(fminf(cn.x, c.x), fminf(cn.y, c.y), fminf(cn.z, c.z)); cx = v(fmaxf(cx.x, c.x), fmaxf(cx.y, c.y), fmaxf(cx.z, c.z)); }
  K[k].mn = sub(mn, v(1e-4, 1e-4, 1e-4)); K[k].mx = add(mx, v(1e-4, 1e-4, 1e-4));
  if (b - a <= 4) { K[k].links = a; K[k].anz = b - a; return k; }
  // Kosten-Aufteilung mit 16 Fächern
  float best = 1e30f; int ba = -1, bf = 0; float g0[3] = {cn.x, cn.y, cn.z}, g1[3] = {cx.x, cx.y, cx.z};
  for (int ax = 0; ax < 3; ax++) { float w = g1[ax] - g0[ax]; if (w < 1e-6f) continue;
    V fm[16], fx[16]; int fn[16] = {0}; for (int i = 0; i < 16; i++) { fm[i] = v(1e9, 1e9, 1e9); fx[i] = v(-1e9, -1e9, -1e9); }
    for (int i = a; i < b; i++) { V c = mitte[ord[i]]; int f = (int)(((&c.x)[ax] - g0[ax]) / w * 15.999f); Tri *t = &T[ord[i]]; V p[3] = {t->a, add(t->a, t->e1), add(t->a, t->e2)}; fn[f]++;
      for (int j = 0; j < 3; j++) { fm[f] = v(fminf(fm[f].x, p[j].x), fminf(fm[f].y, p[j].y), fminf(fm[f].z, p[j].z)); fx[f] = v(fmaxf(fx[f].x, p[j].x), fmaxf(fx[f].y, p[j].y), fmaxf(fx[f].z, p[j].z)); } }
    for (int s = 1; s < 16; s++) { V m0 = v(1e9, 1e9, 1e9), x0 = v(-1e9, -1e9, -1e9), m1 = m0, x1 = x0; int n0 = 0, n1 = 0;
      for (int i = 0; i < 16; i++) { if (!fn[i]) continue; V *m = i < s ? &m0 : &m1, *x = i < s ? &x0 : &x1; if (i < s) n0 += fn[i]; else n1 += fn[i];
        *m = v(fminf(m->x, fm[i].x), fminf(m->y, fm[i].y), fminf(m->z, fm[i].z)); *x = v(fmaxf(x->x, fx[i].x), fmaxf(x->y, fx[i].y), fmaxf(x->z, fx[i].z)); }
      if (!n0 || !n1) continue; V d0 = sub(x0, m0), d1 = sub(x1, m1); float c = n0 * (d0.x * d0.y + d0.y * d0.z + d0.z * d0.x) + n1 * (d1.x * d1.y + d1.y * d1.z + d1.z * d1.x);
      if (c < best) { best = c; ba = ax; bf = s; } } }
  int m = a; if (ba >= 0) { float w = g1[ba] - g0[ba]; for (int i = a; i < b; i++) { V c = mitte[ord[i]]; int f = (int)(((&c.x)[ba] - g0[ba]) / w * 15.999f); if (f < bf) { int t = ord[i]; ord[i] = ord[m]; ord[m++] = t; } } }
  if (m == a || m == b) m = (a + b) / 2;
  bauen(a, m); int r = bauen(m, b); K[k].links = r; K[k].anz = 0; return k; // linkes Kind = k+1
}
// nächster Treffer; schatten=1: irgendein Treffer genügt
static int strahl(V o, V d, float *tMax, int schatten) {
  int st[64], sp = 0, k = 0, hit = -1; float t = *tMax; V inv = v(1.f / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1.f / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1.f / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z));
  for (;;) { Knoten *n = &K[k];
    float x0 = (n->mn.x - o.x) * inv.x, x1 = (n->mx.x - o.x) * inv.x, y0 = (n->mn.y - o.y) * inv.y, y1 = (n->mx.y - o.y) * inv.y, z0 = (n->mn.z - o.z) * inv.z, z1 = (n->mx.z - o.z) * inv.z;
    float ein = fmaxf(fmaxf(fminf(x0, x1), fminf(y0, y1)), fmaxf(fminf(z0, z1), 0)), aus = fminf(fminf(fmaxf(x0, x1), fmaxf(y0, y1)), fminf(fmaxf(z0, z1), t));
    if (ein <= aus) {
      if (n->anz) { for (int i = 0; i < n->anz; i++) { Tri *q = &T[ord[n->links + i]]; V p = kreuz(d, q->e2); float det = dot(q->e1, p); if (fabsf(det) < 1e-12f) continue; float id = 1.f / det; V s = sub(o, q->a); float u = dot(s, p) * id; if (u < 0 || u > 1) continue; V qq = kreuz(s, q->e1); float w = dot(d, qq) * id; if (w < 0 || u + w > 1) continue; float tt = dot(q->e2, qq) * id; if (tt > 1e-4f && tt < t) { t = tt; hit = ord[n->links + i]; if (schatten) return hit; } } }
      else { st[sp++] = n->links; k = k + 1; continue; }
    }
    if (!sp) break; k = st[--sp];
  }
  *tMax = t; return hit;
}
static inline float rnd(unsigned long long *s) { *s ^= *s << 13; *s ^= *s >> 7; *s ^= *s << 17; return (float)((*s >> 40) & 0xffffff) / 16777216.f; }
static V himmel(V d) { if (!himmelAn) return v(0, 0, 0);
  float h = d.y; if (h < -0.02f) return v(0.16f, 0.15f, 0.17f);
  if (himmelAn > 1.5f) { float k = powf(1.f - fmaxf(0, h), 3.5f), s = fmaxf(0, dot(d, sonneD)); return add(add(mul(v(0.52f, 0.80f, 1.25f), 1 - k), mul(v(1.15f, 1.16f, 1.12f), k)), mul(v(2.4f, 1.9f, 1.3f), powf(s, 10))); }
  float k = powf(1.f - fmaxf(0, h), 3.5f), s = fmaxf(0, dot(d, sonneD)); V z = v(0.40f, 0.70f, 1.35f), w = v(1.45f, 1.0f, 0.72f);
  V c = add(mul(z, 1 - k), mul(w, k)); return add(c, mul(v(3.2f, 1.7f, 0.75f), powf(s, 10))); }
static void basis(V n, V *a, V *b) { V h = fabsf(n.y) < 0.9f ? v(0, 1, 0) : v(1, 0, 0); *a = norm(kreuz(h, n)); *b = kreuz(n, *a); }
static V kosinus(V n, float r1, float r2) { V a, b; basis(n, &a, &b); float r = sqrtf(r1), p = 6.2831853f * r2; return norm(add(add(mul(a, r * cosf(p)), mul(b, r * sinf(p))), mul(n, sqrtf(fmaxf(0, 1 - r1))))); }
// direktes Licht (Bestrahlungsstärke) an p; mitSonne nur nach dem ersten Abprall
static V direkt(V p, V n, int mitSonne, unsigned long long *s) {
  V e = v(0, 0, 0); float c = dot(n, sonneD);
  if (mitSonne && c > 0 && sonneE.x > 0) { float t = 1e3f; if (strahl(p, sonneD, &t, 1) < 0) e = add(e, mul(sonneE, c)); }
  // eine Lampe zufällig nach geschätzter Stärke
  float g[32], sum = 0; for (int i = 0; i < nLam; i++) { V d = sub(lam[i].c, p); float d2 = dot(d, d) + 0.2f; float cl = -dot(d, lam[i].n); g[i] = cl <= -0.6f ? 0 : lam[i].fl * lam[i].L.x / d2 * (cl > 0 ? 1 : 0.05f); sum += g[i]; }
  if (sum > 0) { float r = rnd(s) * sum; int i = 0; while (i < nLam - 1 && r > g[i]) r -= g[i++]; if (g[i] > 0) { Lampe *l = &lam[i]; V q = add(l->c, add(mul(l->u, 2 * rnd(s) - 1), mul(l->w, 2 * rnd(s) - 1))), d = sub(q, p); float d2 = dot(d, d), L = sqrtf(d2); d = mul(d, 1 / L); float cn = dot(n, d), cl = -dot(d, l->n);
      if (cn > 0 && cl > 0) { float t = L - 0.02f; if (strahl(p, d, &t, 1) < 0) e = add(e, mul(l->L, fminf(60.f, cn * cl * l->fl / (d2 + 0.01f)) * sum / g[i])); } } }
  return e;
}
// einfallende Leuchtdichte entlang d; rueck: erster Treffer war eine Rückseite
static V verfolgen(V o, V d, unsigned long long *s, int *rueck) {
  V thr = v(1, 1, 1), sum = v(0, 0, 0);
  for (int b = 0; b < 6; b++) {
    float t = 1e3f; int h = strahl(o, d, &t, 0); if (h < 0) { sum = add(sum, mulv(thr, himmel(d))); break; }
    Tri *q = &T[h]; if (dot(q->n, d) > 0) { if (b == 0) *rueck = 1; break; }
    V p = add(add(o, mul(d, t)), mul(q->n, 2e-3f)), e = direkt(p, q->n, 1, s); thr = mulv(thr, q->alb); sum = add(sum, mulv(thr, mul(e, 0.31831f)));
    if (b > 2) { float w = fmaxf(thr.x, fmaxf(thr.y, thr.z)) * 2; if (w < 1) { if (rnd(s) > w) break; thr = mul(thr, 1 / w); } }
    o = p; d = kosinus(q->n, rnd(s), rnd(s));
  }
  float m = fmaxf(sum.x, fmaxf(sum.y, sum.z)); if (m > 14) sum = mul(sum, 14 / m); // einzelne Ausreißer dämpfen
  return sum;
}
int main(int c, char **a) {
  FILE *f = fopen(a[1], "rb"); int kopf[4], N = atoi(a[3]); fread(kopf, 4, 4, f); float so[7]; fread(so, 4, 7, f); sonneD = v(so[0], so[1], so[2]); sonneE = v(so[3], so[4], so[5]); himmelAn = so[6];
  nT = kopf[0]; T = malloc(sizeof(Tri) * nT); ord = malloc(4 * nT); mitte = malloc(sizeof(V) * nT); K = malloc(sizeof(Knoten) * nT * 2);
  for (int i = 0; i < nT; i++) { float q[12]; fread(q, 4, 12, f); T[i].a = v(q[0], q[1], q[2]); T[i].e1 = sub(v(q[3], q[4], q[5]), T[i].a); T[i].e2 = sub(v(q[6], q[7], q[8]), T[i].a); T[i].n = norm(kreuz(T[i].e1, T[i].e2)); T[i].alb = v(q[9], q[10], q[11]); ord[i] = i; mitte[i] = add(T[i].a, mul(add(T[i].e1, T[i].e2), 1 / 3.f)); }
  bauen(0, nT);
  nLam = kopf[1]; lam = malloc(sizeof(Lampe) * (nLam + 1)); for (int i = 0; i < nLam; i++) { float q[15]; fread(q, 4, 15, f); memcpy(&lam[i], q, 60); V k = kreuz(lam[i].u, lam[i].w); lam[i].fl = 4 * sqrtf(dot(k, k)); }
  int nP = kopf[2], nPr = kopf[3]; float *P = malloc(24L * nP), *Q = malloc(12L * nPr); fread(P, 24, nP, f); fread(Q, 12, nPr, f); fclose(f);
  float *E = calloc(nP, 16), *S = calloc(nPr, 52);
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < nP; i++) { V n = v(P[i * 6 + 3], P[i * 6 + 4], P[i * 6 + 5]), p = add(v(P[i * 6], P[i * 6 + 1], P[i * 6 + 2]), mul(n, 4e-3f)); unsigned long long s = 88172645463325252ULL ^ ((unsigned long long)(i + 1) * 0x9E3779B97F4A7C15ULL); for (int j = 0; j < 4; j++) rnd(&s);
    V sum = v(0, 0, 0); int rk = 0, W = (int)sqrtf(N); float o1 = rnd(&s), o2 = rnd(&s);
    for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) { int r = 0; float r1 = (x + rnd(&s)) / W, r2 = (y + rnd(&s)) / W; (void)o1; (void)o2; V L = verfolgen(p, kosinus(n, r1, r2), &s, &r); rk += r; sum = add(sum, L); if (y < 6) sum = add(sum, mul(direkt(p, n, 0, &s), W / 6.f * 0.31831f)); if (x == W - 1 && y == 3 && rk > W * 3) goto raus; }
  raus:; float k = 3.14159265f / (W * W); E[i * 4] = sum.x * k; E[i * 4 + 1] = sum.y * k; E[i * 4 + 2] = sum.z * k; E[i * 4 + 3] = rk > W * W * 0.3f || rk > W * 3 ? 1 : 0; }
  int M = N * 4;
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < nPr; i++) { V p = v(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]); unsigned long long s = 1234567ULL + (unsigned long long)(i + 1) * 0x9E3779B97F4A7C15ULL; for (int j = 0; j < 4; j++) rnd(&s); int rk = 0; double c[12] = {0};
    for (int j = 0; j < M; j++) { float z = 1 - 2 * (j + rnd(&s)) / M, ph = 6.2831853f * rnd(&s), r = sqrtf(fmaxf(0, 1 - z * z)); V d = v(r * cosf(ph), z, r * sinf(ph)); int b = 0; V L = verfolgen(p, d, &s, &b); rk += b; float w[4] = {1, d.x, d.y, d.z}; for (int k = 0; k < 4; k++) { c[k * 3] += L.x * w[k]; c[k * 3 + 1] += L.y * w[k]; c[k * 3 + 2] += L.z * w[k]; } }
    // Lampen direkt (punktförmig genug)
    for (int l = 0; l < nLam; l++) for (int j = 0; j < 8; j++) { V q = add(lam[l].c, add(mul(lam[l].u, 2 * rnd(&s) - 1), mul(lam[l].w, 2 * rnd(&s) - 1))), d = sub(q, p); float d2 = dot(d, d), L = sqrtf(d2); d = mul(d, 1 / L); float cl = -dot(d, lam[l].n); if (cl <= 0) continue; float t = L - 0.02f; if (strahl(p, d, &t, 1) >= 0) continue; float g = cl * lam[l].fl / (d2 + 0.05f) / 8 * M / 12.566f; float w[4] = {1, d.x, d.y, d.z}; for (int k = 0; k < 4; k++) { c[k * 3] += lam[l].L.x * g * w[k]; c[k * 3 + 1] += lam[l].L.y * g * w[k]; c[k * 3 + 2] += lam[l].L.z * g * w[k]; } }
    // Bestrahlung E(n) = pi*(Mittel) + 2pi*(Mittel L*d).n  (SH bis Grad 1)
    for (int k = 0; k < 12; k++) S[i * 13 + k] = (float)(c[k] / M) * (k < 3 ? 3.14159265f : 6.2831853f); S[i * 13 + 12] = rk > M * 0.25f ? 1 : 0; }
  f = fopen(a[2], "wb"); fwrite(E, 16, nP, f); fwrite(S, 52, nPr, f); fclose(f); return 0;
}
