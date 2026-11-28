/* =========================================================================
   기구: 사족보행 로봇 (로봇 개)의 트로트 보행
   구동 변수 theta = 보행 주기 각도. 다리 4개가 위상 오프셋을 갖고 같은
   궤적을 반복한다: 앞왼쪽·뒤오른쪽이 한 짝(0도), 앞오른쪽·뒤왼쪽이
   다른 짝(180도). 다리는 허벅지+정강이 2링크, 발끝 목표에서 역기구학으로
   관절을 계산한다. 모든 자세는 theta의 닫힌 형태 함수.
   ========================================================================= */
import { HUES, D2R, mod, clamp01, smooth } from '../kit.js';

// ---------- 치수 ----------
const L1 = 0.85, L2 = 0.85;                    // 허벅지, 정강이 길이
const HIP_Y = 1.5;                             // 고관절 높이 (bob 제외)
const STRIDE = 1.1;                            // 보폭 (디딤 동안 발이 이동하는 거리)
const STEP_H = 0.38;                           // 들림에서 발이 드는 높이
const LEGS = [
  { name: '앞왼쪽 다리', x: 0.95, z: 0.52, bend: -1 },
  { name: '앞오른쪽 다리', x: 0.95, z: -0.52, bend: -1 },
  { name: '뒤왼쪽 다리', x: -0.95, z: 0.52, bend: 1 },
  { name: '뒤오른쪽 다리', x: -0.95, z: -0.52, bend: 1 },
];

// ---------- 닫힌 형태 운동학 ----------
function footRel(phi) {                        // 엉덩이 기준 발끝 위치 {x, h(지면 높이)}
  if (phi < 180) {                             // 디딤: 지면에서 등속으로 뒤로
    const p = phi / 180;
    return { x: STRIDE / 2 - STRIDE * p, h: 0 };
  }
  const p = (phi - 180) / 180;                 // 들림: 부드럽게 앞으로, 사인 높이
  const e = p * p * (3 - 2 * p);
  return { x: -STRIDE / 2 + STRIDE * e, h: STEP_H * Math.sin(Math.PI * p) };
}
const bobOf = (phi0) => 0.04 * Math.sin(2 * phi0 * D2R);   // 몸통 오르내림 (주기 2배)

function solveLeg(leg, phi, bob) {             // {hip, knee, foot} 세계 좌표 (x, y)
  const hip = { x: leg.x, y: HIP_Y + bob };
  const f = footRel(phi);
  const foot = { x: leg.x + f.x, y: f.h };
  let dx = foot.x - hip.x, dy = foot.y - hip.y;
  let d = Math.hypot(dx, dy);
  d = Math.min(Math.max(d, 0.3), L1 + L2 - 0.02);
  const a1 = Math.atan2(dy, dx);
  const a2 = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const ta = a1 + leg.bend * a2;
  const knee = { x: hip.x + L1 * Math.cos(ta), y: hip.y + L1 * Math.sin(ta) };
  return { hip, knee, foot };
}

export default {
  id: 'robotdog',
  meta: {
    pageTitle: '로봇 개 보행의 원리 (트로트)',
    fig: 'Fig. 05',
    caption: '사족보행 로봇 · 트로트 보행 · 다리 4개',
    title: '로봇 개는 <em>대각선 짝</em>으로 걷는다',
    lede: '네 다리는 대각선끼리 짝을 이뤄 번갈아 땅을 딛습니다. 한 짝이 몸을 밀어내는 동안 다른 짝은 공중에서 앞으로 이동합니다.',
    titleBlock: { title: '사족보행 로봇', dwg: 'RBT-GAIT-005' },
    alt: '트로트로 걷는 사족보행 로봇의 인터랙티브 3D 모델',
    layout: 'sheet',
  },
  cycle: 360,
  start: 20,
  phases: [
    { name: '디딤', nick: '지지', list: '디딤', short: '디딤', key: '지면 지지', color: HUES.red,
      text: '발이 지면에 닿아 몸을 지탱하고 뒤로 밀어내는 구간입니다. 몸통이 앞으로 나가는 동안 발은 지면에 붙은 채로 뒤로 이동합니다. 트로트에서는 왼쪽 앞다리와 오른쪽 뒷다리 같은 대각선 짝이 함께 딛습니다.' },
    { name: '들림', nick: '이동', list: '들림', short: '들림', key: '공중 이동', color: HUES.blue,
      text: '발이 공중에 떠서 다음 착지 위치로 이동하는 구간입니다. 무릎을 접어 발을 높이 든 뒤 앞으로 내보냅니다. 이 다리가 들려 있는 동안 반대쪽 대각선 짝이 몸 전체를 지탱합니다.' },
  ],
  bounds: () => [0, 180],
  instances: { count: 4, label: '다리', short: '다리', offset: [0, 180, 180, 0] },
  driver: {
    inputLabel: '걸음 속도',
    inputHint: '1분에 보행 주기를 몇 번 반복하는지 정합니다.',
    input: 0.35,
    target: (x) => 40 + 100 * x,
    inputFormat: (x) => `${Math.round(40 + 100 * x)}걸음/분`,
    inertia: 2,
    degPerSec: (rate) => (rate / 60) * 360,
  },
  speeds: [30, 12, 1],
  speed: 12,
  gauge: { max: 3, minor: 0.2, major: 1, label: '보행 속도', unit: 'km/h', tick: (v) => `${Math.round(v)}`,
    value: (s) => s.rate * STRIDE * 0.3 * 0.06, readout: (v) => v.toFixed(1) },
  plot: { label: '발끝 궤적', x: (phi) => footRel(phi).x / STRIDE + 0.5, y: (phi) => footRel(phi).h,
    yUnit: '높이', xTicks: ['뒤쪽', '발끝 위치', '앞쪽'], yMin: 0.45 },
  chart: { label: '보행 차트', note: '대각선 짝 두 개가 반 주기씩 어긋나 번갈아 딛는 순서를 보세요.', markers: [] },
  layers: [
    { key: 'ground', label: '지면', on: true },
    { key: 'traj', label: '발끝 궤적', on: true },
  ],
  view: { target: [0, 1.0, 0], dir: [2.6, 1.2, 5.2], radius: 3.6, radiusFigure: 3.6, radiusCompact: 4.5,
    minDist: 4, maxDist: 24, box: [[-2.6, -0.2, -1.2], [2.6, 2.6, 1.2]] },
  compactCallouts: [1, 3, 5, 7],

  build(kit, { state }) {
    const { THREE, part, M, lineMat, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const zCyl = (r, len, seg = 24) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
    const segGeo = (r) => new THREE.CylinderGeometry(r, r, 1, 14).translate(0, 0.5, 0);
    const UP = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();

    /* ---------- 몸통 ---------- */
    const body = new THREE.Group();
    root.add(body);
    const bodyBox = part(new THREE.BoxGeometry(2.6, 0.55, 0.95), M.alloy);
    bodyBox.position.set(0, 1.62, 0);
    body.add(bodyBox);
    const deck = part(new THREE.BoxGeometry(2.2, 0.12, 0.7), M.dark);
    deck.position.set(0, 1.96, 0);
    body.add(deck);
    const belly = part(new THREE.BoxGeometry(1.8, 0.25, 0.7), M.dark);
    belly.position.set(0, 1.28, 0);
    body.add(belly);
    const head = part(new THREE.BoxGeometry(0.5, 0.4, 0.55), M.alloy);
    head.position.set(1.5, 1.78, 0);
    body.add(head);
    const visor = part(new THREE.BoxGeometry(0.1, 0.18, 0.45), M.dark);
    visor.position.set(1.76, 1.82, 0);
    body.add(visor);
    const lidar = part(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 20), M.dark);
    lidar.position.set(1.5, 2.08, 0);
    body.add(lidar);
    const antenna = part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), M.steel, { outline: false });
    antenna.position.set(-1.25, 2.15, 0.3);
    antenna.rotation.z = 0.3;
    body.add(antenna);

    /* ---------- 다리 ---------- */
    function placeSeg(group, ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy);
      group.position.set(ax, ay, group.position.z);
      tmpDir.set(dx / len, dy / len, 0);
      group.quaternion.setFromUnitVectors(UP, tmpDir);
      group.scale.set(1, len, 1);
    }
    const legs = LEGS.map((leg) => {
      const g = {};
      g.motor = part(zCyl(0.14, 0.2), M.dark);
      g.motor.position.set(leg.x, HIP_Y, leg.z);
      root.add(g.motor);
      g.thigh = part(segGeo(0.09), M.steel);
      g.thigh.position.z = leg.z;
      root.add(g.thigh);
      g.shin = part(segGeo(0.065), M.alloy);
      g.shin.position.z = leg.z;
      root.add(g.shin);
      g.knee = part(new THREE.SphereGeometry(0.095, 18, 12), M.dark);
      g.knee.position.z = leg.z;
      root.add(g.knee);
      g.foot = part(new THREE.SphereGeometry(0.085, 18, 12), M.rubber);
      g.foot.position.z = leg.z;
      root.add(g.foot);
      return g;
    });
    const lastFoot = LEGS.map(() => new THREE.Vector3());

    /* ---------- 지면 ---------- */
    const groundGroup = new THREE.Group();
    root.add(groundGroup);
    groundGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-9, 0, 0), new THREE.Vector3(9, 0, 0)]), lineMat));
    const tickPts = [];
    for (let x = -8.25; x <= 8.25; x += 0.55) {
      tickPts.push(new THREE.Vector3(x, 0, -0.75), new THREE.Vector3(x, 0, 0.75));
    }
    const ticks = new THREE.Group();
    ticks.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), lineMat));
    groundGroup.add(ticks);

    /* ---------- 발끝 궤적 표시 ---------- */
    const trajGroup = new THREE.Group();
    trajGroup.position.set(0.95, HIP_Y, 0.85);
    root.add(trajGroup);
    const trajPts = [];
    for (let k = 0; k <= 64; k++) {
      const f = footRel((k / 64) * 360);
      trajPts.push(new THREE.Vector3(f.x, f.h - HIP_Y, 0));
    }
    trajGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(trajPts),
      new THREE.LineBasicMaterial({ color: 0xe5482f })));

    function pose(theta, dt, s) {
      const bob = bobOf(s.phi[0]);
      body.position.y = bob;
      ticks.position.x = -mod(STRIDE * (theta / 360), 0.55);
      for (let i = 0; i < 4; i++) {
        const leg = LEGS[i], g = legs[i];
        const { hip, knee, foot } = solveLeg(leg, s.phi[i], bob);
        g.motor.position.y = hip.y;
        placeSeg(g.thigh, hip.x, hip.y, knee.x, knee.y);
        placeSeg(g.shin, knee.x, knee.y, foot.x, foot.y);
        g.knee.position.set(knee.x, knee.y, leg.z);
        g.foot.position.set(foot.x, foot.y, leg.z);
        lastFoot[i].set(foot.x, foot.y, leg.z);
      }
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'ground') groundGroup.visible = on;
        if (key === 'traj') trajGroup.visible = on;
      },
      tagAnchor(i, v, where) {
        if (where === 'below') return v.set(lastFoot[i].x, -0.35, lastFoot[i].z);
        if (where === 'above') return v.set(LEGS[i].x, HIP_Y + 0.8, LEGS[i].z);
        return v.copy(lastFoot[i]);
      },
      callouts: [
        { n: 1, name: '몸통', at: (v) => bodyBox.localToWorld(v.set(-0.3, 0.28, 0)) },
        { n: 2, name: '머리 센서', at: (v) => lidar.localToWorld(v.set(0, 0.06, 0)) },
        { n: 3, name: '고관절 모터', at: (v) => legs[0].motor.getWorldPosition(v) },
        { n: 4, name: '허벅지', at: (v) => legs[0].thigh.localToWorld(v.set(0, 0.5, 0)) },
        { n: 5, name: '무릎 관절', at: (v) => legs[0].knee.getWorldPosition(v) },
        { n: 6, name: '정강이', at: (v) => legs[0].shin.localToWorld(v.set(0, 0.5, 0)) },
        { n: 7, name: '발', at: (v) => legs[0].foot.getWorldPosition(v) },
        { n: 8, name: '지면', at: (v) => v.set(-2.4, 0, 0.9) },
      ],
      readouts: [
        { label: '다리', value: ({ i }) => LEGS[i].name },
        { label: '상태', value: ({ phi }) => (phi < 180 ? { text: '디딤 (지면 접촉)', cls: 'on' } : '들림 (공중)') },
        { label: '발끝 높이', value: ({ phi }) => `${footRel(phi).h.toFixed(2)}` },
        { label: '접촉한 다리', value: ({ s }) => `${s.phi.filter((p) => p < 180).length} / 4개` },
      ],
    };
  },
};
