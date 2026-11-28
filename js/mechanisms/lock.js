/* =========================================================================
   기구: 핀 텀블러 자물쇠 (현관문·자전거 자물쇠에 흔히 쓰이는 방식)
   구동 변수 theta = 한 바퀴 동작 각도. 한 바퀴 = 열쇠 넣기 -> 정렬 -> 돌리기
   -> 되돌리기 -> 빼기. 모든 부품 위치는 theta 하나로 계산한다.
   핀 쌍은 5개. 맞는 열쇠를 넣으면 키 핀과 드라이버 핀의 경계가 전단선
   (플러그와 하우징의 경계)에 일치해서 플러그가 돈다. "다른 열쇠로 바꾸기"
   버튼을 누르면 3번 핀의 열쇠 홈이 얕아져서 전단선이 걸리고 플러그가
   조금 돌다 멈춘다.
   ========================================================================= */
import { HUES, D2R, mod, clamp01, smooth } from '../kit.js';

// ---------- 치수 (장면 단위) ----------
const PIN_X = [-1.6, -0.8, 0, 0.8, 1.6];        // 핀 쌍 5개의 x 위치
const SHEAR = 0.85;                              // 전단선 높이 = 플러그 반지름
const SURF = [0.30, 0.02, 0.44, 0.16, 0.37];     // 맞는 열쇠가 핀 위치에서 만드는 윗면 높이
const SURF_WRONG3 = 0.06;                        // 엉뚱한 열쇠의 3번 홈 높이 (너무 얕음)
const KP = SURF.map((s) => SHEAR - s);           // 키 핀 길이: 닿는 면 + 길이 = 전단선
const DRV = 0.5;                                 // 드라이버 핀 길이 (전부 동일)
const REST = -0.05;                              // 열쇠가 없을 때 키 핀 밑면 높이
const SPRING_TOP = 2.42;                         // 스프링 위쪽 고정 높이 (하우징 안쪽 천장)
const KEY_IN = 0.2, KEY_OUT = 4.5;               // 열쇠 그룹 x: 다 들어간 값 / 빠진 값

// 단계 경계 (도)
const B = [0, 140, 185, 265, 315];

// ---------- 닫힌 형태의 운동학: 전부 theta의 함수 ----------
const seg = (phi, a, b) => smooth(a, b, phi);    // 구간 진행률 0..1 (부드럽게)

function keyXof(phi) {                           // 열쇠가 얼마나 들어갔나
  if (phi < B[1]) return KEY_OUT + (KEY_IN - KEY_OUT) * seg(phi, 0, B[1]);
  if (phi < B[4]) return KEY_IN;
  return KEY_IN + (KEY_OUT - KEY_IN) * seg(phi, B[4], 360);
}

function plugRotOf(phi, wrong) {                 // 플러그 회전 각도 (도)
  const MAXR = wrong ? 9 : 70;                   // 엉뚱한 열쇠면 9도에서 걸림
  if (phi < B[2]) return 0;
  if (phi < B[3]) return MAXR * seg(phi, B[2], B[3]);
  if (phi < B[4]) return MAXR * (1 - seg(phi, B[3], B[4]));
  return 0;
}

// 열쇠 윗면 윤곽: [열쇠 안쪽 좌표 u, 높이] 제어점들. 핀 위치에서 홈, 사이는 봉긋.
function ctrlPoints(wrong) {
  const s = SURF.slice();
  if (wrong) s[2] = SURF_WRONG3;
  const b = PIN_X.map((x) => x - KEY_IN);        // 다 들어갔을 때 핀과 만나는 u
  const PEAK = 0.58;
  return [
    [-2.75, REST], [-2.35, 0.40], [-2.2, PEAK],
    [b[0], s[0]], [-1.4, PEAK], [b[1], s[1]], [-0.6, PEAK], [b[2], s[2]],
    [0.2, PEAK], [b[3], s[3]], [1.0, PEAK], [b[4], s[4]], [1.75, PEAK], [2.1, PEAK],
  ];
}
const CTRL_OK = ctrlPoints(false), CTRL_BAD = ctrlPoints(true);

function prof(u, wrong) {                        // u 지점의 열쇠 윗면 높이, 열쇠가 없으면 null
  const c = wrong ? CTRL_BAD : CTRL_OK;
  if (u < c[0][0] || u > c[c.length - 1][0]) return null;
  for (let k = 0; k < c.length - 1; k++) {
    const [x0, y0] = c[k], [x1, y1] = c[k + 1];
    if (u >= x0 && u <= x1) return y0 + (y1 - y0) * ((u - x0) / (x1 - x0));
  }
  return c[c.length - 1][1];
}

function pinBottom(i, phi, wrong) {              // 키 핀 밑면 높이
  const u = PIN_X[i] - keyXof(phi);
  const p = prof(u, wrong);
  return p === null ? REST : Math.max(REST, p);
}
const pinTop = (i, phi, wrong) => pinBottom(i, phi, wrong) + KP[i];
const aligned = (i, phi, wrong) => Math.abs(pinTop(i, phi, wrong) - SHEAR) < 0.04;

function driverBottom(i, phi, wrong) {           // 드라이버 핀 밑면 높이
  if (phi >= B[2] && phi < B[4])                 // 도는 동안: 정렬된 핀은 플러그 표면 위,
    return aligned(i, phi, wrong) ? SHEAR : pinTop(i, phi, wrong);  // 안 된 핀은 걸린 채 유지
  return pinTop(i, phi, wrong);
}

function alignedCount(phi, wrong) {
  let n = 0;
  for (let i = 0; i < 5; i++) if (aligned(i, phi, wrong)) n++;
  return n;
}

export default {
  id: 'lock',
  meta: {
    pageTitle: '핀 텀블러 자물쇠의 원리',
    fig: 'Fig. 04',
    caption: '핀 텀블러 자물쇠 · 단면도 · 핀 쌍 5개',
    title: '열쇠가 <em>다섯 개의 핀</em>을 정렬하는 법',
    lede: '자물쇠 속에는 길이가 다른 핀 쌍이 다섯 개 들어 있습니다. 맞는 열쇠를 넣으면 핀의 경계가 전단선에 딱 맞춰지고, 그때만 속통인 플러그가 돌아갑니다.',
    titleBlock: { title: '핀 텀블러 자물쇠', dwg: 'LCK-PIN-004' },
    alt: '핀 텀블러 자물쇠의 인터랙티브 3D 단면도',
    layout: 'sheet',
  },
  cycle: 360,
  start: 10,
  phases: [
    { name: '열쇠 넣기', nick: '넣기', list: '넣기', short: '넣기', key: '열쇠 이동', color: HUES.blue,
      text: '열쇠가 들어가면서 톱니 모양 윗면이 핀들을 차례로 밀어 올렸다 내립니다. 아래쪽 키 핀은 열쇠 윗면에 닿아 있고, 위쪽 드라이버 핀과 스프링이 그 위를 누르고 있습니다.' },
    { name: '정렬', nick: '정렬', list: '정렬', short: '정렬', key: '전단선 일치', color: HUES.ochre,
      text: '열쇠가 다 들어가면 키 핀과 드라이버 핀의 경계가 다섯 쌍 모두 전단선과 일치합니다. 전단선은 플러그와 하우징이 만나는 경계로, 이 선이 비어 있어야 플러그가 돌 수 있습니다.' },
    { name: '돌리기', nick: '회전', list: '돌리기', short: '회전', key: '플러그 회전', color: HUES.red,
      text: '전단선이 비었으니 열쇠를 돌리면 플러그가 키 핀과 함께 회전합니다. 드라이버 핀은 하우징 쪽에 남아 플러그 표면에 닿은 채 미끄러집니다. 엉뚱한 열쇠를 쓰면 핀이 전단선을 걸어 조금 돌다 멈춥니다.' },
    { name: '되돌리기', nick: '복귀', list: '복귀', short: '복귀', key: '제자리로', color: HUES.grey,
      text: '열쇠를 반대로 돌려 플러그를 제자리로 되돌립니다. 핀 구멍이 다시 일직선으로 맞아야 열쇠를 뺄 수 있습니다.' },
    { name: '열쇠 빼기', nick: '빼기', list: '빼기', short: '빼기', key: '다시 잠김', color: HUES.blue,
      text: '열쇠를 빼면 스프링이 드라이버 핀을 플러그 안으로 밀어 넣어 다시 잠급니다. 빠지는 동안 핀들은 열쇠 윗면을 따라 다시 오르내립니다.' },
  ],
  bounds: () => B.slice(),
  instances: { count: 1, label: '자물쇠', short: '자물쇠', offset: [0] },
  driver: {
    inputLabel: '동작 속도',
    inputHint: '넣기부터 빼기까지 한 바퀴가 도는 속도입니다.',
    input: 0.3,
    target: (x) => 15 + 45 * x,
    inputFormat: (x) => `${Math.round(15 + 45 * x)}회/분`,
    inertia: 2,
    degPerSec: (rate) => (rate / 60) * 360,
  },
  speeds: [24, 6, 1],
  speed: 6,
  gauge: { max: 90, minor: 5, major: 15, label: '플러그 각도', unit: '°',
    value: (s) => plugRotOf(s.phi[0], !!s.mech.wrongKey), readout: (v) => Math.round(v) },
  plot: { label: '열쇠 깊이와 3번 핀의 높이', x: (phi) => clamp01((KEY_OUT - keyXof(phi)) / (KEY_OUT - KEY_IN)),
    y: (phi, s) => pinTop(2, phi, !!s.mech.wrongKey), yUnit: '핀 높이', xTicks: ['빠짐', '열쇠 깊이', '다 들어감'], yMin: 0.6 },
  chart: { label: '동작 차트', note: '돌리기 단계에서 플러그가 도는지, 전단선이 비었는지 보세요.', markers: [] },
  layers: [
    { key: 'casing', label: '하우징', on: true },
    { key: 'shear', label: '전단선', on: true },
  ],
  actions: [{ label: '다른 열쇠로 바꾸기', run: (s) => { s.mech.wrongKey = !s.mech.wrongKey; } }],
  view: { target: [1.2, 0.55, 0], dir: [1.8, 1.6, 5.2], radius: 5.4, radiusFigure: 5.2, radiusCompact: 6.4,
    minDist: 5, maxDist: 30, box: [[-2.7, -1.5, -1.3], [7.7, 2.9, 1.3]] },
  compactCallouts: [1, 2, 3, 7],

  build(kit, { state }) {
    const { THREE, part, ghost, M, xCyl, markLine, springGeometry, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);
    state.mech.wrongKey = false;

    /* ---------- 하우징 (반투명 점선 윤곽) ---------- */
    const casing = new THREE.Group();
    root.add(casing);
    casing.add(ghost(xCyl(1.18, 5.0, 48)));
    const tower = ghost(new THREE.BoxGeometry(4.0, 1.75, 1.5));
    tower.position.set(0, 1.67, 0);
    casing.add(tower);
    const faceRing = part(new THREE.TorusGeometry(1.18, 0.09, 14, 48).rotateY(Math.PI / 2), M.dark);
    faceRing.position.x = 2.5;
    casing.add(faceRing);

    /* ---------- 전단선 표시 ---------- */
    const shearGroup = new THREE.Group();
    root.add(shearGroup);
    const shearPlane = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.015, 1.72),
      new THREE.MeshBasicMaterial({ color: 0xe5482f, transparent: true, opacity: 0.15, depthWrite: false }));
    shearPlane.position.y = SHEAR;
    shearPlane.renderOrder = 3;
    shearGroup.add(shearPlane);
    const shearLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2.31, SHEAR, 0.88), new THREE.Vector3(2.31, SHEAR, 0.88)]),
      new THREE.LineBasicMaterial({ color: 0xe5482f }));
    shearGroup.add(shearLine);

    /* ---------- 플러그 (도는 속통) + 열쇠 + 키 핀 ---------- */
    const plugGroup = new THREE.Group();
    root.add(plugGroup);
    const plug = part(xCyl(0.85, 4.6, 48), M.alloy);
    plugGroup.add(plug);
    const plugFace = part(xCyl(0.95, 0.25, 48), M.steel);
    plugFace.position.x = 2.42;
    plugGroup.add(plugFace);
    const mark = markLine(0.34, 0.42);
    mark.position.x = 2.56;
    plugGroup.add(mark);

    // 열쇠 날 모양: 윤곽 제어점으로 만든 평면 형상을 밀어냄
    function bladeGeometry(wrong) {
      const c = wrong ? CTRL_BAD : CTRL_OK;
      const sh = new THREE.Shape();
      sh.moveTo(c[0][0], c[0][1]);
      for (let k = 1; k < c.length; k++) sh.lineTo(c[k][0], c[k][1]);
      sh.lineTo(2.1, -0.72); sh.lineTo(-2.55, -0.72); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false });
      g.translate(0, 0, -0.06);
      return g;
    }
    const keyGroup = new THREE.Group();
    plugGroup.add(keyGroup);
    const keyOk = part(bladeGeometry(false), M.copper);
    keyGroup.add(keyOk);
    const keyBad = part(bladeGeometry(true), M.copper);
    keyGroup.add(keyBad);
    const neck = part(new THREE.BoxGeometry(0.4, 0.5, 0.12), M.copper);
    neck.position.set(2.28, -0.07, 0);
    keyGroup.add(neck);
    const bow = part(new THREE.TorusGeometry(0.48, 0.11, 14, 40), M.copper);
    bow.position.set(2.95, -0.07, 0);
    keyGroup.add(bow);

    // 키 핀 (플러그와 함께 움직임)
    const keyPins = PIN_X.map((x, i) => {
      const p = part(new THREE.CylinderGeometry(0.13, 0.10, KP[i], 20), M.copper);
      p.position.x = x;
      plugGroup.add(p);
      return p;
    });

    /* ---------- 드라이버 핀 + 스프링 (하우징 쪽) ---------- */
    const drivers = PIN_X.map((x) => {
      const p = part(new THREE.CylinderGeometry(0.13, 0.13, DRV, 20), M.dark);
      p.position.x = x;
      root.add(p);
      return p;
    });
    const springs = PIN_X.map((x) => {
      const p = part(springGeometry(0.15, 6, 0.02), M.steel, { edges: false, outline: false });
      p.position.x = x;
      root.add(p);
      return p;
    });

    function pose(theta, dt, s) {
      const phi = s.phi[0];
      const wrong = !!s.mech.wrongKey;
      keyGroup.position.x = keyXof(phi);
      keyOk.visible = !wrong;
      keyBad.visible = wrong;
      plugGroup.rotation.x = -plugRotOf(phi, wrong) * D2R;
      for (let i = 0; i < 5; i++) {
        keyPins[i].position.y = pinBottom(i, phi, wrong) + KP[i] / 2;
        const db = driverBottom(i, phi, wrong);
        drivers[i].position.y = db + DRV / 2;
        springs[i].position.y = db + DRV;
        springs[i].scale.y = Math.max(0.05, SPRING_TOP - (db + DRV));
      }
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'casing') casing.visible = on;
        if (key === 'shear') shearGroup.visible = on;
      },
      callouts: [
        { n: 1, name: '열쇠', at: (v) => bow.getWorldPosition(v) },
        { n: 2, name: '키 핀', at: (v) => keyPins[1].getWorldPosition(v) },
        { n: 3, name: '드라이버 핀', at: (v) => drivers[1].getWorldPosition(v) },
        { n: 4, name: '스프링', at: (v) => springs[3].getWorldPosition(v).add(new THREE.Vector3(0, 0.5, 0)) },
        { n: 5, name: '플러그 (속통)', at: (v) => plug.localToWorld(v.set(-1.8, -0.55, 0.65)) },
        { n: 6, name: '하우징 (겉통)', at: (v) => v.set(-2.2, 1.1, 0.8) },
        { n: 7, name: '전단선', at: (v) => v.set(2.35, SHEAR, 0.3) },
      ],
      readouts: [
        { label: '열쇠 위치', value: ({ phi }) => {
          const kx = keyXof(phi);
          if (kx <= KEY_IN + 0.01) return '다 들어감';
          if (kx >= KEY_OUT - 0.01) return '빠져 있음';
          return `${Math.round(clamp01((KEY_OUT - kx) / (KEY_OUT - KEY_IN)) * 100)}% 들어감`;
        } },
        { label: '정렬된 핀', value: ({ phi, s }) => `${alignedCount(phi, !!s.mech.wrongKey)} / 5개` },
        { label: '플러그 각도', value: ({ phi, s }) => `${Math.round(plugRotOf(phi, !!s.mech.wrongKey))}°` },
        { label: '잠금 상태', value: ({ phi, s }) => {
          const wrong = !!s.mech.wrongKey;
          const rot = plugRotOf(phi, wrong);
          if (rot > 30) return { text: '열림', cls: 'on' };
          if (wrong && phi >= B[2] && phi < B[4]) return { text: '걸림', cls: 'hot' };
          if (alignedCount(phi, wrong) === 5) return { text: '열 수 있음', cls: 'on' };
          return '잠김';
        } },
      ],
    };
  },
};
