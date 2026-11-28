/* =========================================================================
   기구: 단기통 방켈 로터리 엔진.
   구동 변수 theta = 출력축(편심축) 각도. 한 주기 = 1080도
   (로터 1회전 = 출력축 3회전). 삼각형 로터가 에피트로코이드 하우징 안을
   돌며, 로터 옆면과 하우징 사이의 방 3개가 흡입-압축-폭발-배기를 잇는다.

   기하 (스펙 그대로, 단위 길이):
     편심 e = 0.28, 로터 중심에서 꼭짓점까지 R = 1.9
     로터 중심 C = e (cos g, sin g), 로터 각도 = g / 3
     꼭짓점 A_k = C + R (cos(g/3 + 120k), sin(g/3 + 120k))
     하우징 P(t) = e (cos t, sin t) + R (cos t/3, sin t/3), t = 0..1080
   꼭짓점 k는 t = g + 360k 인 하우징 점과 정확히 같으므로 늘 곡선 위에 있다.

   기준각 메모: 위 식을 g = theta 그대로 쓰면 방의 최소 부피(상사점)가
   출력축 90, 270, 450도에 오고 0도나 540도에는 절대 오지 않는다. 그러면
   고정 단계 경계 [0, 270, 540, 810]이 실제 부피 변화와 90도 어긋난다.
   그래서 출력축 각도의 0점만 90도 옮겨 g = theta + TH0 (TH0 = 90)로 둔다.
   식의 모양, 1:3 비율, 꼭짓점이 곡선 위에 있다는 성질은 그대로이고,
   방 i의 부피가 phi = 0과 540에서 최소, 270과 810에서 최대가 된다.

   모든 자세는 theta만의 함수다. 입자 흐름만 theta가 움직인 양을 따른다.

   모션 연출 (전부 theta 또는 각 방의 phi에서 계산):
     - 흡기 흐름: 흡기 관 밖에서 포트를 지나 방 안까지 이어지는 입자 띠. 방켈은 늘 어느
       방이든 흡입 중이므로 끊기지 않고, 흡입 방이 빨리 넓어질수록 빨라진다.
     - 배기 흐름: 방 안에서 포트·관을 지나 관 끝에서 부채꼴로 뿜어지는 입자 띠.
       배기 포트가 열리는 순간 뜨거운 색으로 확 뿜고, 점점 회색으로 식는다.
     - 폭발: 플러그 불꽃 + 폭발 방 한가운데의 큰 섬광 + 플러그에서 퍼지는 화염 앞면
       (정점 색) + 흰빛에 가까운 노랑에서 빨강, 잉걸 색으로 식는 가스.
     - 로터 표시점: 로터 꼭짓점 하나의 초록 점과 풀리의 빨간 점. 빨간 점이 세 바퀴 돌
       때 초록 점은 한 바퀴 돈다.
   ========================================================================= */
import { HUES, D2R, mod, clamp01, smooth } from '../kit.js';

// ---------- 치수 ----------
const E = 0.28;                 // 편심
const R = 1.9;                  // 로터 중심 -> 꼭짓점
const W = 0.9;                  // 하우징 두께 (Z 방향)
const HW = W / 2;
const ROTOR_W = 0.84;           // 로터 두께 (하우징보다 살짝 얇게)
const SAG = 0.24;               // 로터 옆면이 현에서 바깥으로 부푼 높이 (원호 근사)
const TH0 = 90;                 // 출력축 각도의 기준점 보정 (머리말 참고)
const N = 48;                   // 방 하나를 그리는 분할 수
const CYCLE = 1080;
const OFFSET = [0, 360, 720];
const SPARK_AT = 540;           // 폭발 시작 = 상사점에서 점화
const IN_PORT = 135;            // 흡기 포트: 하우징 곡선의 t/3 각도 (위 왼쪽)
const EX_PORT = 45;             // 배기 포트 (위 오른쪽)
const PLUG_AT = 270;            // 점화 플러그 (아래 허리)
const RING_R = 3 * E;           // 로터 안쪽 기어 피치 반지름 (3e)
const STAT_R = 2 * E;           // 고정 기어 피치 반지름 (2e) -> 3:2, 로터는 출력축의 1/3로 돈다
const TOOTH = 0.06;
const ROTOR_DOT = '#13a35a';    // 로터 꼭짓점 표시점 (단계 색과 겹치지 않는 초록)
const SHAFT_DOT = '#e5482f';    // 출력축 풀리 표시점
const FLOW_IN = 0.0028;         // 흡기 입자: 출력축 1도당 경로 비율 (흐름 세기 1일 때)
const FLOW_EX = 0.0034;         // 배기 입자

// ---------- 닫힌 형태의 기하 ----------
const housingXY = (tDeg) => {
  const t = tDeg * D2R;
  return [E * Math.cos(t) + R * Math.cos(t / 3), E * Math.sin(t) + R * Math.sin(t / 3)];
};

// 로터 옆면: 두 꼭짓점을 지나는 원호. 로터 좌표계에서 고정된 모양이라 미리 계산한다.
const HALF = (R * Math.sqrt(3)) / 2;                    // 현의 절반
const ARC_R = (HALF * HALF + SAG * SAG) / (2 * SAG);    // 원호 반지름
const ARC_D = R / 2 + SAG - ARC_R;                      // 원호 중심의 위치 (옆면 가운데 방향)
const ARC_SPAN = Math.asin(HALF / ARC_R);
// FLANK[k][j]: 꼭짓점 k(j = 0)에서 꼭짓점 k+1(j = N)까지의 옆면 점
const FLANK = [0, 1, 2].map((k) => {
  const m = (120 * k + 60) * D2R;
  return Array.from({ length: N + 1 }, (_, j) => {
    const a = m - ARC_SPAN + (2 * ARC_SPAN * j) / N;
    return [ARC_D * Math.cos(m) + ARC_R * Math.cos(a), ARC_D * Math.sin(m) + ARC_R * Math.sin(a)];
  });
});

/** 기하 각도 g에서 방 k의 경계: 하우징 호 H (꼭짓점 k -> k+1)와 로터 옆면 F (같은 방향). */
function chamberPoints(g, k, H, F) {
  const gr = g * D2R, cx = E * Math.cos(gr), cy = E * Math.sin(gr);
  const r = (g / 3) * D2R, c = Math.cos(r), s = Math.sin(r);
  for (let j = 0; j <= N; j++) {
    const [hx, hy] = housingXY(g + 360 * k + (360 * j) / N);
    H[2 * j] = hx; H[2 * j + 1] = hy;
    const [lx, ly] = FLANK[k][j];
    F[2 * j] = cx + lx * c - ly * s; F[2 * j + 1] = cy + lx * s + ly * c;
  }
}
function chamberArea(g, k) {
  const H = new Float64Array(2 * (N + 1)), F = new Float64Array(2 * (N + 1));
  chamberPoints(g, k, H, F);
  const xs = [], ys = [];
  for (let j = 0; j <= N; j++) { xs.push(H[2 * j]); ys.push(H[2 * j + 1]); }
  for (let j = N; j >= 0; j--) { xs.push(F[2 * j]); ys.push(F[2 * j + 1]); }
  let a = 0;
  for (let i = 0; i < xs.length; i++) { const n = (i + 1) % xs.length; a += xs[i] * ys[n] - xs[n] * ys[i]; }
  return Math.abs(a) / 2;
}

// 방 부피 표: 모든 방은 자기 phi에 대해 같은 부피 곡선을 갖는다 (방 0, g = phi + TH0)
const VOL = new Float64Array(CYCLE + 1);
for (let d = 0; d <= CYCLE; d++) VOL[d] = chamberArea(d + TH0, 0) * W;
const vol = (phi) => {
  const p = mod(phi, CYCLE), i = Math.floor(p), f = p - i;
  return VOL[i] + (VOL[Math.min(i + 1, CYCLE)] - VOL[i]) * f;
};
let VMIN = Infinity, VMAX = 0;
for (let d = 0; d < CYCLE; d++) { VMIN = Math.min(VMIN, VOL[d]); VMAX = Math.max(VMAX, VOL[d]); }
const CR = VMAX / VMIN;                                  // 이 그림의 압축비 (근사)
const dVol = (phi) => (vol(phi + 2) - vol(phi - 2)) / 4; // 출력축 1도당 부피 변화
let DV_MAX = 1e-9;
for (let d = 0; d < CYCLE; d += 2) DV_MAX = Math.max(DV_MAX, Math.abs(dVol(d)));

// 방 i(phi)의 뒤쪽 꼭짓점은 하우징 곡선의 t/3 = (phi + TH0) / 3 에 있다.
// 포트가 그 방의 두 꼭짓점 사이에 있으면 그 방과 이어져 있다.
const covers = (alpha, phi) => mod(alpha - (phi + TH0) / 3, 360) < 120;
// 방 i는 기하학적 방 k = (3 - i) % 3 이다 (V_k(g) = V_0(g + 360k), offset = 360i)
const chamberOf = (i) => (3 - i) % 3;
const sparkK = (phi) => (phi >= SPARK_AT - 2 && phi < SPARK_AT + 30 ? clamp01(1 - Math.abs(phi - (SPARK_AT + 8)) / 22) : 0);
const phaseIdx = (phi) => Math.min(3, Math.floor(mod(phi, CYCLE) / 270));
// 폭발 방 한가운데의 섬광: 점화 직후 확 커졌다가 빠르게 잦아든다
const burstK = (phi) => smooth(SPARK_AT - 2, SPARK_AT + 7, phi) * (1 - smooth(SPARK_AT + 10, SPARK_AT + 70, phi));
// 화염 앞면이 플러그에서 퍼져 나간 거리 (방 끝까지 약 40도 만에 다 탄다)
const flameFront = (phi) => 0.1 + 3.6 * clamp01((phi - SPARK_AT) / 40);

const C = { in: HUES.blue, co: HUES.ochre, pw: HUES.red, ex: HUES.grey };
const PHASE_COLORS = [C.in, C.co, C.pw, C.ex];
const crText = CR.toFixed(1);
const rpmOf = (x) => 800 + 8200 * Math.pow(x, 1.1);

export default {
  id: 'wankel',
  meta: {
    pageTitle: '방켈 로터리 엔진의 원리',
    fig: 'Fig. 05',
    caption: '단기통 방켈 로터리 엔진 · 단면도 · 방 3개',
    // 어절마다 줄바꿈 금지로 묶어 '엔/진'처럼 단어 중간에서 끊기지 않게 한다
    title: '<span style="white-space:nowrap"><em>삼각형 로터</em>로</span> <span style="white-space:nowrap">도는</span> <span style="white-space:nowrap">엔진</span>',
    lede: '누에고치 모양 하우징 안에서 둥근 삼각형 로터가 돌면, 로터와 벽 사이에 생긴 방 세 개가 번갈아 넓어졌다 좁아집니다. 로터가 한 바퀴 도는 동안 출력축은 세 바퀴 돌고, 폭발은 세 번 일어납니다.',
    titleBlock: { title: '방켈 로터리 엔진', dwg: 'WNK-1R-005', scale: '축척 없음' },
    alt: '단기통 방켈 로터리 엔진의 인터랙티브 3D 단면도',
    layout: 'sheet',
  },
  cycle: CYCLE,
  start: 100,
  phases: [
    { name: '흡입', nick: '들이쉬기', list: '흡입', short: '흡입', key: '혼합기', color: C.in,
      text: '배기가 끝나 갈 무렵 앞쪽 꼭짓점이 흡기 포트를 지나 방이 포트와 이어집니다. 로터가 돌수록 방이 넓어지고, 그 빈자리로 공기와 연료가 섞인 혼합기가 빨려 들어옵니다. 밸브가 따로 없고 로터 자신이 포트를 열고 닫습니다.' },
    { name: '압축', nick: '조이기', list: '압축', short: '압축', key: '눌린 혼합기', color: C.co,
      text: `압축이 시작되고 조금 뒤 뒤쪽 꼭짓점이 흡기 포트를 지나면 방은 꽉 닫힌 주머니가 됩니다. 로터가 방을 하우징의 잘록한 허리 쪽으로 밀어 넣으며 혼합기를 약 ${crText}분의 1 부피로 누르고, 눌린 혼합기는 뜨거워집니다. 실제 엔진은 로터 옆면 모양이 달라 9분의 1 안팎까지 누르지만, 이 그림은 옆면을 단순한 원호로 그렸습니다.` },
    { name: '폭발', nick: '쾅', list: '폭발', short: '폭발', key: '연소', color: C.pw,
      text: '방이 가장 좁아진 순간 점화 플러그가 불꽃을 튀깁니다. 불붙은 가스가 로터 옆면을 세게 밀고, 로터는 편심축의 둥근 캠을 밀어 출력축을 돌립니다. 네 단계 중 힘을 만드는 건 이 단계뿐입니다.' },
    { name: '배기', nick: '내뱉기', list: '배기', short: '배기', key: '배기가스', color: C.ex,
      text: '폭발이 끝나 갈 무렵 앞쪽 꼭짓점이 배기 포트를 지나 다 탄 가스가 빠져나갈 길이 열립니다. 방이 다시 좁아지면서 남은 가스를 포트 밖으로 밀어내고, 끝 무렵 흡기 포트가 열리며 다음 바퀴가 이어집니다.' },
  ],
  bounds: () => [0, 270, 540, 810],
  instances: { count: 3, label: '방', short: '방', offset: OFFSET },
  driver: {
    inputLabel: '출력축 회전 속도',
    inputHint: '출력축이 1분에 몇 바퀴 도는지 정합니다. 로터는 언제나 그 3분의 1 빠르기로 돕니다. 풀리의 빨간 점이 세 바퀴 돌 때 로터의 초록 점은 한 바퀴 돕니다.',
    input: 0.12,
    target: rpmOf,
    inputFormat: (x) => `${Math.round(rpmOf(x) / 10) * 10}회/분`,
    inertia: 1.4,
    degPerSec: (rpm) => (rpm / 60) * 360,
  },
  speeds: [100, 20, 5],
  speed: 20,                      // 열자마자 회전이 보이도록 기본 1/20
  gauge: { max: 10000, red: 9000, minor: 250, major: 1000, tick: (v) => v / 1000, label: '출력축 ×1000 회/분', unit: '회/분',
    value: (s) => s.rate, readout: (v) => Math.round(v / 10) * 10 },
  plot: { label: '선택한 방의 부피 변화', x: (phi) => phi / CYCLE, y: (phi) => vol(phi), yUnit: '부피',
    xTicks: ['0°', '출력축 각도', '1080°'], yMin: VMAX * 1.1 },
  chart: {
    label: '행정 차트',
    note: '방 세 개가 출력축 360°씩 어긋나 같은 순서를 밟습니다. 그래서 출력축이 한 바퀴 돌 때마다 폭발이 한 번씩 일어납니다. 끌어서 넘겨 보고, 왼쪽 방 이름을 누르면 그 방을 따라갑니다.',
    markers: [{ at: SPARK_AT, kind: 'spark' }],
  },
  layers: [
    { key: 'casing', label: '하우징', on: true },
    { key: 'gas', label: '가스', on: true },
    { key: 'gears', label: '기어', on: true },
  ],
  view: { target: [0, 0.1, 0.2], dir: [2.4, 1.8, 9.0], radius: 3.5, radiusFigure: 3.4, radiusCompact: 4.3, minDist: 6, maxDist: 30,
    box: [[-2.8, -3.0, -0.6], [2.8, 3.4, 1.6]] },   // 위쪽은 관 끝에서 뿜어지는 배기까지
  compactCallouts: [1, 2, 3, 5, 6, 7],

  build(kit, { state }) {
    const { THREE, part, ghost, ghostRings, M, markLine, flash, stream, scene, toon } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const zCyl = (r, len, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
    const C_IN = new THREE.Color(C.in), C_CO = new THREE.Color(C.co), C_PW = new THREE.Color(C.pw), C_EX = new THREE.Color(C.ex);
    const C_HOT = new THREE.Color('#ffc93a'), C_EMBER = new THREE.Color('#a3341f');
    const C_FLASH = new THREE.Color('#fff6cf');           // 점화 순간의 흰빛 노랑
    const C_IN2 = new THREE.Color('#7fb3f2');             // 흡기 띠의 옅은 결

    /* ---------- 하우징 (고스트: 옅은 면 + 점선 숨은선) ---------- */
    const casing = new THREE.Group();
    root.add(casing);
    const HX = 2.75, HY = 2.2, CRN = 0.8;
    const outer = new THREE.Shape();
    outer.moveTo(-HX + CRN, -HY);
    outer.lineTo(HX - CRN, -HY);
    outer.absarc(HX - CRN, -HY + CRN, CRN, -Math.PI / 2, 0, false);
    outer.lineTo(HX, HY - CRN);
    outer.absarc(HX - CRN, HY - CRN, CRN, 0, Math.PI / 2, false);
    outer.lineTo(-HX + CRN, HY);
    outer.absarc(-HX + CRN, HY - CRN, CRN, Math.PI / 2, Math.PI, false);
    outer.lineTo(-HX, -HY + CRN);
    outer.absarc(-HX + CRN, -HY + CRN, CRN, Math.PI, Math.PI * 1.5, false);
    const trochoid = new THREE.Path();
    for (let j = 0; j < 360; j++) {
      const [x, y] = housingXY(3 * j);
      if (j === 0) trochoid.moveTo(x, y); else trochoid.lineTo(x, y);
    }
    outer.holes.push(trochoid);
    const housingGeo = new THREE.ExtrudeGeometry(outer, { depth: W, bevelEnabled: false, curveSegments: 16 });
    housingGeo.translate(0, 0, -HW);
    casing.add(ghost(housingGeo));

    /* ---------- 흡기·배기 포트 (반투명 관) ---------- */
    const [ix, iy] = housingXY(3 * IN_PORT);
    const [ex, ey] = housingXY(3 * EX_PORT);
    const inCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ix, iy, 0), new THREE.Vector3(-1.38, 2.0, 0), new THREE.Vector3(-1.62, 2.5, 0), new THREE.Vector3(-1.95, 3.0, 0)]);
    const exCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex, ey, 0), new THREE.Vector3(1.38, 2.0, 0), new THREE.Vector3(1.62, 2.5, 0), new THREE.Vector3(1.95, 3.0, 0)]);
    [inCurve, exCurve].forEach((cv) => {
      root.add(part(new THREE.TubeGeometry(cv, 24, 0.2, 18), M.glass, { edges: false, outline: false }));
      root.add(ghostRings(cv, 0.2, 4));
    });

    /* ---------- 점화 플러그 (아래 허리) ---------- */
    const [px, py] = housingXY(3 * PLUG_AT);
    const plug = new THREE.Group();
    plug.position.set(px, py, 0);
    plug.rotation.z = Math.PI;               // 로컬 +Y가 하우징 바깥(아래)을 향한다
    plug.add(
      part(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8).translate(0, 0.03, 0), M.copper, { outline: false }),
      part(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 16).translate(0, 0.33, 0), M.steel),
      part(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 6).translate(0, 0.65, 0), M.steel),
      part(new THREE.CylinderGeometry(0.06, 0.085, 0.5, 18).translate(0, 0.97, 0), M.ceramic),
      part(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10).translate(0, 1.28, 0), M.steel, { outline: false }));
    root.add(plug);
    const spark = flash();
    spark.position.set(px, py + 0.08, 0.25);
    root.add(spark);

    /* ---------- 출력축 (편심축): 축 + 편심 캠 + 앞 풀리 ---------- */
    const shaft = new THREE.Group();
    root.add(shaft);
    shaft.add(part(zCyl(0.2, 2.5, 28).translate(0, 0, 0.35), M.steel));
    const lobe = part(zCyl(0.52, 0.8, 48), M.valve);
    lobe.position.set(E, 0, -0.02);
    shaft.add(lobe);
    const lobeMark = markLine(0.3, 0.1);
    lobeMark.rotation.z = -Math.PI / 2;
    lobeMark.position.set(E, 0, 0.39);
    shaft.add(lobeMark);
    const pulley = part(zCyl(0.55, 0.14, 48), M.dark);
    pulley.position.z = 1.25;
    shaft.add(pulley);
    const pulleyMark = markLine(0.42, 0.08);
    pulleyMark.rotation.z = -Math.PI / 2;    // 편심 방향(로컬 +X)을 가리킨다
    pulleyMark.position.z = 1.33;
    shaft.add(pulleyMark);
    // 풀리 표시점: 출력축 한 바퀴가 또렷이 보이도록 눈금 끝에 빨간 구슬
    const shaftDot = part(new THREE.SphereGeometry(0.075, 18, 12), toon(SHAFT_DOT), { edges: false });
    shaftDot.position.set(0.47, 0, 1.36);
    shaft.add(shaftDot);

    /* ---------- 기어: 고정 기어(2e)와 로터 안쪽 기어(3e) ---------- */
    const gears = new THREE.Group();
    root.add(gears);
    // 이빨 윤곽: 4점마다 한 이빨. 고정 기어는 k%4<2가 이 끝, 안쪽 기어는 같은 자리가 이뿌리라서
    // 접점에서 고정 기어의 이 끝이 늘 안쪽 기어의 홈에 들어간다 (구름 조건 20:30 = 2e:3e)
    const toothR = (r, k) => (k % 4 < 2 ? r + TOOTH / 2 : r - TOOTH / 2);
    const stat = new THREE.Shape();
    const ST_T = 20, RG_T = 30;
    for (let k = 0; k < ST_T * 4; k++) {
      const a = (k / (ST_T * 4)) * Math.PI * 2, r = toothR(STAT_R, k);
      if (k === 0) stat.moveTo(r * Math.cos(a), r * Math.sin(a)); else stat.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    const statHole = new THREE.Path();
    statHole.absarc(0, 0, 0.24, 0, Math.PI * 2, true);
    stat.holes.push(statHole);
    const statGeo = new THREE.ExtrudeGeometry(stat, { depth: 0.1, bevelEnabled: false, curveSegments: 32 });
    statGeo.translate(0, 0, 0.43);
    gears.add(part(statGeo, M.dark, { edges: 40 }));

    /* ---------- 로터 ---------- */
    const rotor = new THREE.Group();
    root.add(rotor);
    const rotorShape = new THREE.Shape();
    let first = true;
    for (let k = 0; k < 3; k++) {
      for (let j = 0; j < N; j++) {          // j = N은 다음 옆면의 j = 0과 같은 꼭짓점
        const [x, y] = FLANK[k][j];
        if (first) { rotorShape.moveTo(x, y); first = false; } else rotorShape.lineTo(x, y);
      }
    }
    const bore = new THREE.Path();
    bore.absarc(0, 0, 0.54, 0, Math.PI * 2, true);
    rotorShape.holes.push(bore);
    const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, { depth: ROTOR_W, bevelEnabled: false, curveSegments: 48 });
    rotorGeo.translate(0, 0, -ROTOR_W / 2);
    const rotorBody = part(rotorGeo, M.alloy);
    rotor.add(rotorBody);
    // 안쪽 기어: 바깥 원 + 이빨 모양 구멍. 이빨 위상은 고정 기어와 맞물리도록 맞췄다
    const ring = new THREE.Shape();
    ring.absarc(0, 0, 1.02, 0, Math.PI * 2, false);
    const ringTeeth = new THREE.Path();
    for (let k = 0; k < RG_T * 4; k++) {
      const a = (k / (RG_T * 4)) * Math.PI * 2, r = toothR(RING_R, k);
      if (k === 0) ringTeeth.moveTo(r * Math.cos(a), r * Math.sin(a)); else ringTeeth.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    ring.holes.push(ringTeeth);
    const ringGeo = new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false, curveSegments: 64 });
    ringGeo.translate(0, 0, ROTOR_W / 2);
    const ringGear = part(ringGeo, M.steel, { edges: 40 });
    rotor.add(ringGear);
    // 꼭짓점 씰 3개
    const seals = [0, 1, 2].map((k) => {
      const pivot = new THREE.Group();
      pivot.rotation.z = 120 * k * D2R;
      const seal = part(new THREE.BoxGeometry(0.16, 0.06, ROTOR_W + 0.02), M.dark);
      seal.position.x = R - 0.07;
      pivot.add(seal);
      rotor.add(pivot);
      return seal;
    });
    const rotorMark = markLine(0.3, 1.05);   // 꼭짓점 0을 가리키는 표시: 로터의 느린 회전이 보인다
    rotorMark.rotation.z = -Math.PI / 2;
    rotorMark.position.z = ROTOR_W / 2 + 0.005;
    rotor.add(rotorMark);
    // 로터 표시점: 꼭짓점 0 근처 앞면의 초록 구슬 + 꼭짓점까지 이어진 초록 띠.
    // 풀리의 빨간 점과 견주면 로터가 출력축의 3분의 1 속도로 도는 것이 눈에 들어온다.
    const rotorDotMat = toon(ROTOR_DOT);
    const rotorDot = part(new THREE.SphereGeometry(0.15, 24, 16), rotorDotMat, { edges: false });
    rotorDot.position.set(R - 0.42, 0, ROTOR_W / 2 + 0.06);
    rotor.add(rotorDot);
    const rotorStripe = part(new THREE.BoxGeometry(0.22, 0.07, 0.02), rotorDotMat, { edges: false, outline: false });
    rotorStripe.position.set(R - 0.27, 0, ROTOR_W / 2 + 0.012);   // 꼭짓점 씰 바로 앞에서 멈춘다
    rotor.add(rotorStripe);

    /* ---------- 방 3개의 가스 (앞뒤 두 면, 매 프레임 모양 갱신) ---------- */
    const gas = new THREE.Group();
    root.add(gas);
    const ZF = HW - 0.01;
    const chambers = [0, 1, 2].map(() => {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(2 * 2 * (N + 1) * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const col = new Float32Array(pos.length);         // 정점 색: 폭발 때 화염 앞면을 그린다
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const idx = [];
      for (let L = 0; L < 2; L++) {
        const b = L * 2 * (N + 1);
        for (let j = 0; j < N; j++) {
          const h0 = b + j, h1 = h0 + 1, f0 = b + N + 1 + j, f1 = f0 + 1;
          idx.push(h0, h1, f1, h0, f1, f0);
        }
      }
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      gas.add(mesh);
      return { geo, pos, col, mat, mesh, base: new THREE.Color(), H: new Float64Array(2 * (N + 1)), F: new Float64Array(2 * (N + 1)), mid: new THREE.Vector3() };
    });
    // 방의 정점 색. 점화 직후에는 플러그에서 거리 d까지 탄 부분만 뜨거운 색, 나머지는 눌린 혼합기 색.
    const tmpC = new THREE.Color();
    function paintGas(c, phi) {
      const burning = phi >= SPARK_AT - 2 && phi < SPARK_AT + 45;
      const front = flameFront(phi);
      for (let v = 0; v < c.col.length / 3; v++) {
        let src = c.base;
        if (burning) {
          const d = Math.hypot(c.pos[3 * v] - px, c.pos[3 * v + 1] - py);
          const h = 1 - smooth(front - 0.45, front, d);   // 1 = 이미 탐
          src = tmpC.copy(C_CO).lerp(c.base, h);
        }
        c.col[3 * v] = src.r; c.col[3 * v + 1] = src.g; c.col[3 * v + 2] = src.b;
      }
      c.geo.attributes.color.needsUpdate = true;
    }
    function writeGas(c) {
      for (let L = 0; L < 2; L++) {
        const b = L * 2 * (N + 1), z = L ? -ZF : ZF;
        for (let j = 0; j <= N; j++) {
          let o = (b + j) * 3;
          c.pos[o] = c.H[2 * j]; c.pos[o + 1] = c.H[2 * j + 1]; c.pos[o + 2] = z;
          o = (b + N + 1 + j) * 3;
          c.pos[o] = c.F[2 * j]; c.pos[o + 1] = c.F[2 * j + 1]; c.pos[o + 2] = z;
        }
      }
      c.geo.attributes.position.needsUpdate = true;
    }
    function gasLook(phi, col) {             // 색 = 단계, 불투명도 = 얼마나 차 있나
      if (phi < 270) { col.copy(C_IN); return 0.14 + 0.3 * (phi / 270); }
      if (phi < 540) { const k = (phi - 270) / 270; col.copy(C_IN).lerp(C_CO, k); return 0.44 + 0.3 * k; }
      if (phi < 810) {
        // 점화 순간 흰빛 노랑으로 번쩍 -> 노랑 -> 빨강 -> 잉걸 색으로 식는다
        const d = phi - 540, k = d / 270;
        if (d < 8) col.copy(C_CO).lerp(C_FLASH, d / 8);
        else if (d < 40) col.copy(C_FLASH).lerp(C_HOT, (d - 8) / 32);
        else if (d < 110) col.copy(C_HOT).lerp(C_PW, (d - 40) / 70);
        else col.copy(C_PW).lerp(C_EMBER, (d - 110) / 160);
        return Math.min(1, 0.92 + 0.08 * (1 - smooth(8, 40, d))) - 0.3 * k;
      }
      const k = (phi - 810) / 270;
      col.copy(C_EMBER).lerp(C_EX, Math.min(1, k * 2.5));
      return 0.6 - 0.42 * k;
    }

    /* ---------- 흡기·배기 흐름: 입자 띠 (kit stream 여러 줄) ----------
       pts = [x, y, w]: w는 그 자리에서 줄 사이가 벌어지는 정도. 관 안에서는 좁고,
       방 안이나 관 끝 밖에서는 넓게 벌어져 퍼지는 흐름이 된다. */
    function flowBand(pts, colors, { lanes = 3, gap = 0.075, count = 22, size = 8, z = [0.16, 0.08, 0.2] } = {}) {
      return Array.from({ length: lanes }, (_, l) => {
        const o = (l - (lanes - 1) / 2) * gap;
        const path = pts.map(([x, y, w], i) => {
          const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
          const tl = Math.hypot(bx - ax, by - ay) || 1;
          return new THREE.Vector3(x - ((by - ay) / tl) * o * w, y + ((bx - ax) / tl) * o * w, z[l % z.length]);
        });
        return stream(path, colors[l % colors.length], { parent: gas, count, size });
      });
    }
    // 흡기: 관 바깥 입구 -> 관 -> 포트 -> 방 안으로 퍼진다
    const inBand = flowBand([
      [-2.1, 3.24, 1.6], [-1.95, 3.0, 1], [-1.62, 2.5, 1], [-1.38, 2.0, 1], [ix, iy, 1.3],
      [ix * 0.86 + 0.05, iy * 0.84, 2.6], [ix * 0.74 + 0.12, iy * 0.7, 3.4]], [C_IN, C_IN2, C_IN], { count: 24 });
    // 배기: 방 안 -> 포트 -> 관 -> 관 끝에서 부채꼴로 뿜어진다
    const exBand = flowBand([
      [ex * 0.74 - 0.12, ey * 0.7, 3.0], [ex * 0.86 - 0.05, ey * 0.84, 2.2], [ex, ey, 1.2], [1.38, 2.0, 1],
      [1.62, 2.5, 1], [1.95, 3.0, 1.2], [2.1, 3.24, 3.0], [2.22, 3.4, 5.0]], [C_EX], { count: 26, size: 9 });
    const exCol = new THREE.Color();

    // 폭발 방 한가운데의 큰 섬광 (가스 레이어와 함께 켜고 끈다)
    const burst = flash();
    gas.add(burst);

    // 선택한 방 테두리
    const focusPos = new Float32Array(2 * (N + 1) * 3);
    const focusGeo = new THREE.BufferGeometry();
    focusGeo.setAttribute('position', new THREE.BufferAttribute(focusPos, 3));
    const focusMat = new THREE.LineBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.95 });
    const focusLine = new THREE.LineLoop(focusGeo, focusMat);
    focusLine.frustumCulled = false;
    focusLine.renderOrder = 6;
    root.add(focusLine);

    /* ---------- pose: 전부 theta에서 ---------- */
    let lastTheta = state.theta;
    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < CYCLE / 2 ? dTheta : 0;
      const g = theta + TH0, gr = g * D2R;
      shaft.rotation.z = gr;
      rotor.position.set(E * Math.cos(gr), E * Math.sin(gr), 0);
      rotor.rotation.z = (g / 3) * D2R;

      chambers.forEach((c, k) => {
        chamberPoints(g, k, c.H, c.F);
        writeGas(c);
        c.mid.set((c.H[N] + c.F[N]) / 2, (c.H[N + 1] + c.F[N + 1]) / 2, HW);
      });

      let sk = 0, inRate = 0, exRate = 0, exHeat = 0, bk = 0, bc = null;
      for (let i = 0; i < 3; i++) {
        const phi = s.phi[i], c = chambers[chamberOf(i)];
        c.mat.opacity = gasLook(phi, c.base);
        paintGas(c, phi);
        sk = Math.max(sk, sparkK(phi));
        const b = burstK(phi);
        if (b > bk) { bk = b; bc = c; }
        // 흡기: 포트와 이어진 방이 넓어지는 만큼 빨려 들어온다
        if (covers(IN_PORT, phi) && phi < 540) inRate = Math.max(inRate, Math.max(0, dVol(phi)) / DV_MAX);
        // 배기: 포트가 열린 직후 압력으로 확 빠지고, 그 뒤엔 좁아지는 만큼 밀려 나간다
        if (covers(EX_PORT, phi) && phi > 700) {
          exRate = Math.max(exRate, 1.0 * (1 - smooth(765, 830, phi)), Math.max(0, -dVol(phi)) / DV_MAX);
          exHeat = Math.max(exHeat, 1 - smooth(770, 900, phi));   // 갓 빠져나온 가스는 뜨겁다
        }
      }
      // 플러그 불꽃
      spark.scale.setScalar(Math.max(0.001, sk) * 1.7);
      spark.material.opacity = clamp01(sk * 1.6);
      // 폭발 방 전체가 번쩍: 방 한가운데의 큰 섬광
      if (bc) burst.position.set(bc.mid.x, bc.mid.y, HW + 0.12);
      burst.scale.setScalar(0.001 + bk * 2.1);
      burst.material.opacity = clamp01(bk * 1.2);
      // 흐름: 방켈은 늘 어느 방이든 흡입 중이라 흡기는 끊기지 않는다 (세기만 오르내린다)
      const inFlow = 0.3 + 0.7 * Math.min(1, inRate);
      const exFlow = 0.18 + 0.82 * Math.min(1, exRate);
      inBand.forEach((st) => { st.advance(step * inFlow * FLOW_IN); st.mat.opacity = 0.55 + 0.4 * inFlow; });
      exCol.copy(C_EX).lerp(C_EMBER, exHeat);
      exBand.forEach((st) => { st.advance(step * exFlow * FLOW_EX); st.mat.opacity = 0.35 + 0.6 * exFlow; st.mat.color.copy(exCol); });

      const fc = chambers[chamberOf(s.focus)];
      for (let j = 0; j <= N; j++) {
        let o = j * 3;
        focusPos[o] = fc.H[2 * j]; focusPos[o + 1] = fc.H[2 * j + 1]; focusPos[o + 2] = HW + 0.012;
        o = (2 * N + 1 - j) * 3;
        focusPos[o] = fc.F[2 * j]; focusPos[o + 1] = fc.F[2 * j + 1]; focusPos[o + 2] = HW + 0.012;
      }
      focusGeo.attributes.position.needsUpdate = true;
      focusMat.color.set(PHASE_COLORS[phaseIdx(s.phi[s.focus])]);
    }

    const portText = (phi) => {
      const a = covers(IN_PORT, phi), b = covers(EX_PORT, phi);
      if (a && b) return { text: '흡기·배기 겹침', cls: 'on' };
      if (a) return { text: '흡기 열림', cls: 'on' };
      if (b) return { text: '배기 열림', cls: 'on' };
      return '닫힘';
    };

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'casing') casing.visible = on;
        if (key === 'gas') gas.visible = on;
        if (key === 'gears') { gears.visible = on; ringGear.visible = on; }
      },
      tagAnchor(i, v, where) {
        const m = chambers[chamberOf(i)].mid;
        if (where === 'above') {
          const d = Math.hypot(m.x, m.y) || 1, k = (d + 1.5) / d;
          return v.set(m.x * k, m.y * k, HW);
        }
        return v.copy(m);                  // 'below' (도면 풍선)과 'point': 방 한가운데
      },
      callouts: [
        { n: 1, name: '하우징', at: (v) => v.set(-HX, -0.9, HW) },
        { n: 2, name: '로터', at: (v) => rotor.localToWorld(v.set(-1.1, 0, ROTOR_W / 2)) },
        { n: 3, name: '꼭짓점 씰', at: (v) => seals[0].localToWorld(v.set(0.04, 0, ROTOR_W / 2)) },
        { n: 4, name: '편심축', at: (v) => shaft.localToWorld(v.set(E + 0.42, 0, 0.38)) },
        { n: 5, name: '점화 플러그', at: (v) => plug.localToWorld(v.set(0, 1.0, 0)) },
        { n: 6, name: '흡기 포트', at: (v) => v.set(-1.62, 2.5, 0.2) },
        { n: 7, name: '배기 포트', at: (v) => v.set(1.62, 2.5, 0.2) },
        { n: 8, name: '고정 기어', at: (v) => v.set(-0.32, -0.32, 0.53) },
        { n: 9, name: '출력축 풀리', at: (v) => v.set(0, -0.48, 1.32) },
      ],
      readouts: [
        { label: '출력축 각도', value: ({ phi }) => `${Math.round(phi)}° / 1080°` },
        { label: '로터 회전각', value: ({ phi }) => `${Math.round(phi / 3)}° / 360°` },
        { label: '방 부피', value: ({ phi }) => `최대의 ${Math.round((vol(phi) / VMAX) * 100)}%` },
        { label: '포트', value: ({ phi }) => portText(phi) },
        { label: '점화', value: ({ phi }) => (phi >= SPARK_AT - 2 && phi < SPARK_AT + 30 ? { text: '점화!', cls: 'hot' }
          : phi >= 270 && phi < SPARK_AT ? `${Math.round(SPARK_AT - phi)}° 남음` : '꺼짐') },
      ],
    };
  },
};

// 테스트·소리 스크립트용
export { vol, VMIN, VMAX, CR, covers, chamberOf, housingXY, TH0 };
