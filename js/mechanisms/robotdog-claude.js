/* =========================================================================
   기구: 사족보행 로봇 개, 트로트 보행
   구동 변수 theta = 보행 주기 각도. 한 주기 = 360도.
   다리 4개: [앞왼쪽, 앞오른쪽, 뒤왼쪽, 뒤오른쪽], 위상 오프셋 [0, 180, 180, 0].
   즉 앞왼쪽+뒤오른쪽 한 짝, 앞오른쪽+뒤왼쪽 한 짝이 번갈아 땅을 딛는다.
   각 다리의 phi 0-180 = 디딤(발이 땅에 붙어 뒤로 밀림), 180-360 = 들림(공중에서 앞으로).
   발끝 목표 위치는 phi의 닫힌 식, 관절 각은 2링크 역기구학의 닫힌 해.
   몸통 높이는 theta의 2배 주파수 코사인, 지면 스크롤은 theta에 비례.
   모든 자세가 theta 하나의 함수라서 스크럽과 단계 점프에도 자세가 깨지지 않는다.
   ========================================================================= */
import { HUES, D2R, mod, clamp01, smooth } from '../kit.js';

// ---------- 치수 (장면 단위, 1 = 40 cm) ----------
const UNIT_M = 0.4;            // 장면 1단위가 몇 m인지 (읽기값 환산용)
const L1 = 0.6;                // 허벅지 길이 (고관절 ~ 무릎)
const L2 = 0.6;                // 정강이 길이 (무릎 ~ 발끝)
const FOOT_R = 0.06;           // 발 패드 반지름: 디딤 중 발끝 중심 높이
const HIP_H = 1.0;             // 몸통(고관절) 평균 높이
const BOB = 0.035;             // 몸통 오르내림 진폭
const STRIDE = 0.6;            // 보폭: 디딤 동안 발이 고관절 기준으로 뒤로 밀리는 거리
const STEP_H = 0.16;           // 들림 때 발을 드는 높이
const HX = 0.62;               // 고관절의 앞뒤 위치 (몸통 중심 기준 ±)
const HZ = 0.31;               // 다리 평면의 좌우 위치 (±)
const GAP = 0.3;               // 지면 눈금 간격
const SPAN = 5.4;              // 지면 눈금이 흐르는 구간 길이

// 다리 정의: 인스턴스 순서 = [앞왼쪽, 앞오른쪽, 뒤왼쪽, 뒤오른쪽]
// 개가 +X를 보고 서 있으면 왼쪽은 -Z, 오른쪽은 +Z
const LEGS = [
  { name: '앞왼쪽', front: true, x: HX, z: -HZ },
  { name: '앞오른쪽', front: true, x: HX, z: HZ },
  { name: '뒤왼쪽', front: false, x: -HX, z: -HZ },
  { name: '뒤오른쪽', front: false, x: -HX, z: HZ },
];
const OFFSET = [0, 180, 180, 0];

// ---------- 닫힌 형태의 운동학 ----------
// 몸통 높이: 보행 주기의 2배 주파수. 디딤 한가운데(theta 90, 270)에서 가장 높다.
const bodyY = (theta) => HIP_H - BOB * Math.cos(2 * theta * D2R);

// 발끝 목표 (고관절 바로 아래 지면 기준 x, 지면 기준 높이 y)
function footOf(phi) {
  const p = mod(phi, 360);
  if (p < 180) {                                   // 디딤: 일정한 속도로 뒤로 (지면 스크롤과 같은 속도)
    const u = p / 180;
    return { x: STRIDE / 2 - STRIDE * u, y: FOOT_R };
  }
  const u = (p - 180) / 180;                       // 들림: 부드럽게 앞으로, 사인 곡선으로 들었다 내림
  return { x: -STRIDE / 2 + STRIDE * (1 - Math.cos(Math.PI * u)) / 2, y: FOOT_R + STEP_H * Math.sin(Math.PI * u) };
}

// 2링크 역기구학 (고관절 = 원점, 다리 평면 = XY)
// front: 무릎을 뒤(-X)로, rear: 무릎을 앞(+X)으로 굽힌다.
function legIK(phi, theta, front) {
  const f = footOf(phi);
  let px = f.x, py = f.y - bodyY(theta);
  let D = Math.hypot(px, py);
  const DMAX = L1 + L2 - 1e-4;
  if (D > DMAX) { px *= DMAX / D; py *= DMAX / D; D = DMAX; }
  const ex = px / D, ey = py / D;
  const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const nx = front ? ey : -ey, ny = front ? -ex : ex;   // 무릎이 튀어나갈 방향
  const kx = a * ex + h * nx, ky = a * ey + h * ny;
  const thigh = Math.atan2(ky, kx) + Math.PI / 2;       // -Y를 기준으로 잰 허벅지 회전 (+ = 앞으로)
  const shin = Math.atan2(py - ky, px - kx) + Math.PI / 2;
  const inner = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))));
  return { px, py, kx, ky, thigh, shin, knee: 180 - inner / D2R, foot: f, D };
}

const groundTravel = (theta) => (theta / 180) * STRIDE;   // 지면이 뒤로 흘러간 거리
const mPerCycle = 2 * STRIDE * UNIT_M;                      // 한 주기에 몸이 나아가는 거리 (m)
const kmh = (cpm) => (cpm / 60) * mPerCycle * 3.6;
const rateOf = (x) => 30 + 90 * x;                          // 분당 보행 주기 수

const C = { stance: HUES.blue, swing: HUES.ochre };

export default {
  id: 'robotdog',
  meta: {
    pageTitle: '로봇 개가 걷는 원리',
    fig: 'Fig. 05',
    caption: '사족보행 로봇 · 트로트 보행 · 2링크 다리',
    title: '로봇 개가 <em>대각선 다리</em>로 걷는 법',
    lede: '네 다리 중 대각선으로 마주 보는 두 다리가 한 짝이 되어 함께 딛고, 다른 짝은 그동안 공중에서 앞으로 나아갑니다. 각 다리의 관절 각은 발끝을 놓을 자리에서 거꾸로 계산합니다.',
    titleBlock: { title: '사족보행 로봇 개', dwg: 'RBT-TRT-005' },
    alt: '트로트로 걷는 사족보행 로봇 개의 인터랙티브 3D 도면',
    layout: 'sheet',
  },
  cycle: 360,
  start: 30,
  phases: [
    { name: '디딤', nick: '밀기', list: '디딤', short: '디딤', key: '발이 땅에', color: C.stance,
      text: '발이 땅에 붙은 채 고관절 아래에서 뒤로 밀려납니다. 발은 미끄러지지 않으니 그만큼 몸통이 앞으로 나아가고, 대각선 짝 다리도 똑같이 밀어 줍니다. 이 구간의 발끝 속도가 지면이 흐르는 속도와 같습니다.' },
    { name: '들림', nick: '휘두르기', list: '들림', short: '들림', key: '발이 공중에', color: C.swing,
      text: '발을 살짝 들어 공중에서 앞으로 휘둘러 다음 디딤 자리로 옮깁니다. 그동안 몸무게는 반대쪽 대각선 짝이 받칩니다. 실제 로봇에는 다리를 옆으로 벌리는 모터도 있지만, 여기서는 앞뒤로 굽히는 관절 두 개만 보여 줍니다.' },
  ],
  bounds: () => [0, 180],
  instances: { count: 4, label: '다리', short: '다리', offset: OFFSET },
  driver: {
    inputLabel: '보행 속도',
    inputHint: '1분에 걷는 주기 수입니다. 빠를수록 같은 보폭을 더 자주 딛습니다.',
    input: 0.33,
    target: rateOf,
    inputFormat: (x) => `${Math.round(rateOf(x))}주기/분`,
    inertia: 2,
    degPerSec: (cpm) => (cpm / 60) * 360,
  },
  speeds: [8, 4, 1],
  speed: 4,
  gauge: { max: 4, red: 3.5, minor: 0.25, major: 1, label: '속도 · KM/H', unit: 'km/h',
    value: (s) => kmh(s.rate), readout: (v) => v.toFixed(1) },
  plot: {
    label: '발끝 궤적 (고관절 기준)',
    x: (phi) => clamp01((footOf(phi).x + STRIDE / 2) / STRIDE),
    y: (phi) => (footOf(phi).y - FOOT_R) * UNIT_M * 100,
    yUnit: '높이 cm',
    xTicks: ['뒤', '발끝 앞뒤 위치', '앞'],
    yMin: 8,
  },
  chart: {
    label: '보행 차트',
    note: '다리 1 앞왼쪽, 2 앞오른쪽, 3 뒤왼쪽, 4 뒤오른쪽. 1과 4, 2와 3이 늘 같은 색이면 트로트입니다. 차트를 끌어 한 주기를 훑고, 줄 이름을 눌러 그 다리를 따라가 보세요.',
    markers: [],
  },
  layers: [
    { key: 'shell', label: '몸통 덮개', on: true },
    { key: 'trail', label: '발끝 궤적', on: true },
  ],
  view: { target: [0.1, 0.75, 0], dir: [2.6, 1.7, -5.2], radius: 2.15, radiusFigure: 2.05, radiusCompact: 2.6,
    minDist: 3, maxDist: 25, box: [[-1.35, 0, -0.45], [1.45, 1.75, 0.45]] },
  compactCallouts: [1, 6, 8, 10, 11],

  build(kit, { state }) {
    const { THREE, part, ghost, toon, M, lineMat, inkRing, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const zCyl = (r, len, seg = 28) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
    const C_ST = new THREE.Color(C.stance), C_SW = new THREE.Color(C.swing), PAD_BASE = new THREE.Color('#5a6270');
    const tmpColor = new THREE.Color();

    /* ---------- 지면: 정지한 바닥판 + 뒤로 흐르는 눈금과 자갈 ---------- */
    const ground = new THREE.Group();
    root.add(ground);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, 1.3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe9ecf1, transparent: true, opacity: 0.6, depthWrite: false }));
    floor.position.y = -0.002;
    ground.add(floor);
    [-0.65, 0.65].forEach((z) => ground.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(
      [new THREE.Vector3(-SPAN / 2, 0, z), new THREE.Vector3(SPAN / 2, 0, z)]), lineMat)));
    const NT = Math.round(SPAN / GAP);
    const tickGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NT * 6), 3));
    const ticks = new THREE.LineSegments(tickGeo, new THREE.LineBasicMaterial({ color: 0x161b26, transparent: true, opacity: 0.35 }));
    ground.add(ticks);
    const pebbles = [[0.2, 0.42], [1.7, -0.5], [3.1, 0.12], [4.3, -0.2], [2.4, 0.55]].map(([x0, z], k) => {
      const p = part(new THREE.DodecahedronGeometry(0.035 + 0.012 * (k % 3), 0), M.ceramic, { edges: false });
      p.position.set(0, 0.02, z);
      ground.add(p);
      return { p, x0 };
    });

    /* ---------- 몸통 ---------- */
    const body = new THREE.Group();
    root.add(body);
    const shell = new THREE.Group();
    body.add(shell);
    const shellBox = ghost(new THREE.BoxGeometry(1.55, 0.32, 0.44));
    shellBox.position.y = 0.04;
    shell.add(shellBox);
    // 안쪽 부품: 덮개가 반투명이라 보인다
    const battery = part(new THREE.BoxGeometry(0.72, 0.13, 0.26), M.dark);
    battery.position.set(-0.05, -0.04, 0);
    body.add(battery);
    const board = part(new THREE.BoxGeometry(0.42, 0.03, 0.26), M.copper);
    board.position.set(0.12, 0.1, 0);
    body.add(board);
    const chip = part(new THREE.BoxGeometry(0.1, 0.03, 0.1), M.dark, { outline: false });
    chip.position.set(0.12, 0.13, 0);
    body.add(chip);
    const spine = part(new THREE.BoxGeometry(1.4, 0.05, 0.08), M.steel);
    spine.position.set(0, -0.12, 0);
    body.add(spine);

    // 머리: 카메라 두 개 + 위에 라이다
    const head = new THREE.Group();
    head.position.set(0.95, 0.1, 0);
    body.add(head);
    head.add(part(new THREE.BoxGeometry(0.3, 0.24, 0.32), M.alloy));
    const eyes = [-0.08, 0.08].map((z) => {
      const e = part(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 20).rotateZ(Math.PI / 2), M.dark);
      e.position.set(0.16, 0.02, z);
      head.add(e);
      return e;
    });
    const lidarBase = part(new THREE.CylinderGeometry(0.08, 0.09, 0.05, 28), M.dark);
    lidarBase.position.y = 0.145;
    head.add(lidarBase);
    const lidar = part(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 28), M.steel);
    lidar.position.y = 0.205;
    head.add(lidar);
    const neck = part(new THREE.BoxGeometry(0.16, 0.12, 0.2), M.steel);
    neck.position.set(0.79, 0.06, 0);
    body.add(neck);

    // 안테나
    const antenna = new THREE.Group();
    antenna.position.set(-0.55, 0.2, -0.1);
    antenna.rotation.z = 0.35;
    body.add(antenna);
    antenna.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8).translate(0, 0.18, 0), M.dark, { outline: false }));
    const tip = part(new THREE.SphereGeometry(0.03, 14, 10), M.rubber);
    tip.position.y = 0.37;
    antenna.add(tip);

    /* ---------- 다리 4개 ---------- */
    const THIGH = new THREE.BoxGeometry(0.11, L1, 0.08).translate(0, -L1 / 2, 0);
    const SHIN = new THREE.CylinderGeometry(0.035, 0.05, L2, 16).translate(0, -L2 / 2, 0);
    const HIP_MOTOR = zCyl(0.095, 0.13);
    const KNEE_JOINT = zCyl(0.06, 0.12, 22);
    const FOOT = new THREE.SphereGeometry(FOOT_R, 20, 14);
    const legs = LEGS.map((d, i) => {
      const side = Math.sign(d.z);
      const hip = new THREE.Group();          // 고관절 위치, 몸통과 함께 오르내림
      hip.position.set(d.x, 0, d.z);
      body.add(hip);
      const motor = part(HIP_MOTOR, M.dark);
      motor.position.z = -side * 0.07;        // 몸통 쪽으로 약간 들어감
      hip.add(motor);
      const thigh = new THREE.Group();
      thigh.add(part(THIGH, M.alloy));
      hip.add(thigh);
      const shin = new THREE.Group();
      shin.add(part(SHIN, M.steel));
      const kneeJ = part(KNEE_JOINT, M.dark);
      shin.add(kneeJ);
      hip.add(shin);
      const padMat = toon('#5a6270');
      const foot = part(FOOT, padMat);
      foot.position.y = -L2;
      shin.add(foot);
      return { ...d, i, side, hip, motor, thigh, shin, kneeJ, foot, padMat, ik: null };
    });

    /* ---------- 발끝 궤적 (지면 기준, 디딤 파랑 / 들림 황토) ---------- */
    const trail = new THREE.Group();
    root.add(trail);
    const loopPts = (a, b, lx, lz) => {
      const pts = [];
      for (let k = 0; k <= 48; k++) { const f = footOf(a + (b - a) * k / 48); pts.push(new THREE.Vector3(lx + f.x, f.y - FOOT_R + 0.004, lz)); }
      return new THREE.BufferGeometry().setFromPoints(pts);
    };
    const stMat = new THREE.LineBasicMaterial({ color: C.stance, transparent: true, opacity: 0.85 });
    const swMat = new THREE.LineBasicMaterial({ color: C.swing, transparent: true, opacity: 0.85 });
    LEGS.forEach((d) => {
      trail.add(new THREE.Line(loopPts(0, 180, d.x, d.z), stMat));
      trail.add(new THREE.Line(loopPts(180, 359.9, d.x, d.z), swMat));
    });

    // 따라가는 다리의 발 밑 표시 링
    const focusMat = new THREE.LineBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.95 });
    const focusRing = inkRing(0.13, 0.006, focusMat, 48);
    focusRing.renderOrder = 6;
    root.add(focusRing);

    /* ---------- pose: 모든 것이 theta의 함수 ---------- */
    function pose(theta, dt, s) {
      const by = bodyY(theta);
      body.position.y = by;

      legs.forEach((g, i) => {
        const phi = s.phi[i];
        const ik = legIK(phi, theta, g.front);
        g.ik = ik;
        g.thigh.rotation.z = ik.thigh;
        g.shin.position.set(ik.kx, ik.ky, 0);
        g.shin.rotation.z = ik.shin;
        const stance = mod(phi, 360) < 180;
        // 발 패드 색 = 단계 색 (착지·이륙 근처에서 부드럽게 전환)
        const p = mod(phi, 360);
        const k = stance ? smooth(0, 12, p) * (1 - smooth(168, 180, p)) : 0;
        const w = stance ? 0 : smooth(180, 192, p) * (1 - smooth(348, 360, p));
        g.padMat.color.copy(PAD_BASE).lerp(C_ST, 0.75 * k).lerp(C_SW, 0.75 * w);
      });

      // 지면 스크롤: 디딤 발의 속도와 같은 속도로 뒤로
      const travel = groundTravel(theta);
      const tp = tickGeo.attributes.position;
      for (let k = 0; k < NT; k++) {
        const x = mod(k * GAP - travel, SPAN) - SPAN / 2;
        tp.setXYZ(2 * k, x, 0.001, -0.62);
        tp.setXYZ(2 * k + 1, x, 0.001, 0.62);
      }
      tp.needsUpdate = true;
      pebbles.forEach(({ p, x0 }) => { p.position.x = mod(x0 - travel, SPAN) - SPAN / 2; });

      // 라이다가 천천히 회전 (theta에 묶음)
      lidar.rotation.y = theta * 2 * D2R;

      const f = legs[s.focus];
      const fp = footOf(s.phi[s.focus]);
      focusRing.position.set(f.x + fp.x, 0, f.z);
      focusMat.color.set(mod(s.phi[s.focus], 360) < 180 ? C.stance : C.swing);
    }

    const focused = () => legs[state.focus];
    const ikNow = (i) => legIK(state.phi[i], state.theta, LEGS[i].front);
    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'shell') shell.visible = on;
        if (key === 'trail') trail.visible = on;
      },
      tagAnchor(i, v, where) {
        const d = LEGS[i];
        const dx = d.z < 0 ? 0.16 : -0.16;   // 같은 x에 놓인 좌우 다리 꼬리표가 겹치지 않게
        if (where === 'below') return v.set(d.x + dx, -0.32, d.z);
        if (where === 'above') return v.set(d.x + dx, HIP_H + (d.z < 0 ? 0.75 : 1.0), d.z);
        return legs[i].hip.localToWorld(v.set(0, 0.1, 0));   // 'point': 고관절 모터 위
      },
      callouts: [
        { n: 1, name: '라이다 센서', at: (v) => lidar.localToWorld(v.set(0, 0.035, 0)) },
        { n: 2, name: '스테레오 카메라', at: (v) => eyes[0].localToWorld(v.set(0.02, 0, 0)) },
        { n: 3, name: '몸통 덮개', at: (v) => body.localToWorld(v.set(-0.3, 0.2, -0.22)) },
        { n: 4, name: '배터리', at: (v) => battery.localToWorld(v.set(-0.25, 0, -0.13)) },
        { n: 5, name: '제어 컴퓨터', at: (v) => board.localToWorld(v.set(0.1, 0.015, -0.13)) },
        { n: 6, name: '고관절 모터', at: (v) => focused().motor.localToWorld(v.set(0, 0.095, 0)) },
        { n: 7, name: '허벅지', at: (v) => focused().thigh.localToWorld(v.set(0, -L1 * 0.45, 0)) },
        { n: 8, name: '무릎 관절', at: (v) => focused().kneeJ.localToWorld(v.set(0, 0, focused().side * 0.06)) },
        { n: 9, name: '정강이', at: (v) => focused().shin.localToWorld(v.set(0, -L2 * 0.55, 0)) },
        { n: 10, name: '발 패드', at: (v) => focused().foot.getWorldPosition(v) },
        { n: 11, name: '지면 (뒤로 흐름)', at: (v) => v.set(-1.2, 0, -0.62) },
        { n: 12, name: '안테나', at: (v) => tip.getWorldPosition(v) },
      ],
      readouts: [
        { label: '따라가는 다리', value: ({ i }) => LEGS[i].name },
        { label: '다리 상태', value: ({ phi }) => (mod(phi, 360) < 180 ? { text: '디딤 · 땅을 밂', cls: 'on' } : '들림 · 공중 이동') },
        { label: '발끝 높이', value: ({ phi }) => `${((footOf(phi).y - FOOT_R) * UNIT_M * 100).toFixed(1)} cm` },
        { label: '고관절 각', value: ({ i }) => `${Math.round(ikNow(i).thigh / D2R)}°` },
        { label: '무릎 굽힘', value: ({ i }) => `${Math.round(ikNow(i).knee)}°` },
        { label: '몸통 높이', value: ({ api }) => {
          const dy = (bodyY(api.state.theta) - HIP_H) * UNIT_M * 100;
          return `${dy >= 0 ? '+' : ''}${dy.toFixed(1)} cm`;
        } },
      ],
    };
  },
};

export { footOf, legIK, bodyY };
