/* =========================================================================
   기구(시스템 로직 예시): 라운드로빈 스케줄러
   구동 변수 theta = 스케줄 한 라운드(360도). 워커 4개가 90도씩 어긋나
   순서 토큰을 주고받으며, 대기열 맨 앞의 작업을 하나씩 맡아 처리한다.
   워커 하나의 주기: 배정(0-30) -> 처리(30-80) -> 완료(80-90) -> 대기(90-360).
   모든 자세는 theta의 닫힌 형태 함수.
   ========================================================================= */
import { HUES, mod, clamp01, smooth } from '../kit.js';

const WX = [-1.95, -0.65, 0.65, 1.95];          // 워커 x 위치
const QUEUE_X = -3.1, TRAY_X = 3.1;
const SLOT_Y = [0.37, 0.74, 1.11, 1.48];        // 큐 슬롯 중심 높이
const CRADLE_Y = 0.89;                          // 작업이 놓이는 높이
const TASK_PALETTE = ['copper', 'ceramic', 'valve', 'steel'];

const phaseOf = (phi) => (phi < 30 ? 0 : phi < 80 ? 1 : phi < 90 ? 2 : 3);
const progressOf = (phi) => (phi < 30 ? 0 : phi < 80 ? (phi - 30) / 50 : phi < 90 ? 1 : 0);
const lerp = (a, b, t) => a + (b - a) * t;

export default {
  id: 'scheduler',
  meta: {
    pageTitle: '라운드로빈 스케줄러의 원리',
    fig: 'Fig. 06',
    caption: '라운드로빈 스케줄러 · 워커 4개 · 타임 슬라이스',
    title: '<span style="white-space:nowrap">작업은</span> <em style="white-space:nowrap">번갈아</em> <span style="white-space:nowrap">돌아간다</span>',
    lede: '네 대의 워커가 순서 토큰을 주고받으며 대기열의 작업을 하나씩 처리합니다. 한 워커가 일하는 동안 나머지는 자기 차례를 기다립니다.',
    titleBlock: { title: '라운드로빈 스케줄러', dwg: 'SYS-RR-006' },
    alt: '라운드로빈 방식으로 작업을 나눠 맡는 워커 4대의 인터랙티브 모델',
    layout: 'sheet',
  },
  cycle: 360,
  start: 45,
  phases: [
    { name: '배정', nick: '차례', list: '배정', short: '배정', key: '작업 건네기', color: HUES.blue,
      text: '순서 토큰이 이 워커에게 왔습니다. 대기열 맨 앞의 작업을 꺼내 워커에게 건넵니다. 라운드로빈에서는 도착한 순서대로, 한 번에 하나씩만 배정합니다.' },
    { name: '처리', nick: '실행', list: '처리', short: '처리', key: '타임 슬라이스', color: HUES.red,
      text: '워커가 맡은 작업을 처리합니다. 정해진 시간 조각(타임 슬라이스) 안에서 일하는 것이 원칙이라, 한 작업이 워커를 독점하지 못합니다. 시간 안에 못 끝낸 작업은 중단되어 대기열 뒤로 돌아갑니다. 긴 작업 넣기 버튼을 누르면 그 장면을 볼 수 있습니다.' },
    { name: '인계', nick: '넘기기', list: '인계', short: '인계', key: '토큰 넘기기', color: HUES.ochre,
      text: '시간 조각이 끝났습니다. 작업을 마쳤으면 결과는 완료 트레이로 보내고, 아직 남은 작업은 대기열 뒤로 돌려보냅니다. 어느 쪽이든 순서 토큰은 다음 워커에게 넘어갑니다. 이 인계가 끊기지 않고 이어지는 것이 라운드로빈의 리듬입니다.' },
    { name: '대기', nick: '기다림', list: '대기', short: '대기', key: '차례 기다림', color: HUES.grey,
      text: '다른 워커들이 차례를 마칠 때까지 기다립니다. 네 워커가 번갈아 일하므로 한 워커는 전체 시간의 4분의 1만 일하고, 나머지는 대기합니다. 공평하지만 기다림이 생기는 구조입니다.' },
  ],
  bounds: () => [0, 30, 80, 90],
  instances: { count: 4, label: '워커', short: '워커', offset: [0, 90, 180, 270] },
  driver: {
    inputLabel: '라운드 속도',
    inputHint: '네 워커가 한 바퀴 도는 횟수입니다.',
    input: 0.3,
    target: (x) => 6 + 24 * x,
    inputFormat: (x) => `${Math.round(6 + 24 * x)}라운드/분`,
    inertia: 2,
    degPerSec: (rate) => rate * 6,
  },
  speeds: [60, 20, 1],
  speed: 20,
  gauge: { max: 120, minor: 10, major: 30, label: '처리량', unit: '건/분', tick: (v) => `${Math.round(v)}`,
    value: (s) => s.rate * 4, readout: (v) => `${Math.round(v)}` },
  plot: { label: '작업 진행도', x: (phi) => phi / 360,
    y: (phi, s) => {
      const base = progressOf(phi);
      if (s && s.mech && s.mech.long && s.focus === 0) {
        return (Math.floor(s.theta / 360) % 2 === 0 ? base * 0.5 : 0.5 + base * 0.5) * 100;
      }
      return base * 100;
    },
    yUnit: '%', xTicks: ['0°', '워커 주기', '360°'], yMin: 100 },
  actions: [
    { label: '긴 작업 넣기', run(state) { state.mech.long = !state.mech.long; } },
  ],
  chart: { label: '스케줄 차트', note: '네 워커의 처리 구간이 겹치지 않고 번갈아 이어지는 것을 보세요.', markers: [] },
  layers: [
    { key: 'queue', label: '작업 큐', on: true },
    { key: 'token', label: '순서 토큰', on: true },
  ],
  view: { target: [0, 0.85, 0], dir: [2.4, 1.5, 5.4], radius: 4.6, radiusFigure: 4.6, radiusCompact: 5.6,
    minDist: 4, maxDist: 24, box: [[-4.3, -0.2, -1.7], [4.3, 2.9, 1.7]] },
  compactCallouts: [1, 3, 4, 7],

  build(kit, { state }) {
    const { THREE, part, M, lineMat, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);
    const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
    state.mech = state.mech || {};
    if (state.mech.long === undefined) state.mech.long = false;
    const longFirst = (i, cyc) => state.mech.long && i === 0 && cyc % 2 === 0;
    const longSecond = (i, cyc) => state.mech.long && i === 0 && cyc % 2 === 1;
    const progressAdj = (i, phi, cyc) => {
      const base = progressOf(phi);
      if (state.mech.long && i === 0) return cyc % 2 === 0 ? base * 0.5 : 0.5 + base * 0.5;
      return base;
    };

    /* ---------- 바닥 보드와 스케줄러 본체 ---------- */
    const board = part(new THREE.BoxGeometry(8.4, 0.1, 2.4), M.dark, { outline: false });
    board.position.set(0, 0.05, 0);
    root.add(board);
    const hub = part(new THREE.BoxGeometry(1.4, 0.7, 0.5), M.dark);
    hub.position.set(0, 0.45, -1.35);
    root.add(hub);
    const hubLamp = part(new THREE.SphereGeometry(0.06, 14, 10), M.copper, { outline: false });
    hubLamp.position.set(0, 0.86, -1.35);
    root.add(hubLamp);

    /* ---------- 워커 스테이션 ---------- */
    const lampMats = [HUES.blue, HUES.red, HUES.ochre, HUES.grey].map(
      (c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c) }));
    const taskMats = TASK_PALETTE.map((k) => M[k]);
    const stations = WX.map((wx) => {
      const g = {};
      g.base = part(new THREE.BoxGeometry(0.92, 0.6, 0.92), M.alloy);
      g.base.position.set(wx, 0.42, 0);
      root.add(g.base);
      const pole = part(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), M.steel, { outline: false });
      pole.position.set(wx + 0.32, 1.0, -0.32);
      root.add(pole);
      g.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), lampMats[3]);
      g.lamp.position.set(wx + 0.32, 1.3, -0.32);
      root.add(g.lamp);
      g.task = part(new THREE.BoxGeometry(0.52, 0.34, 0.52), M.copper);
      root.add(g.task);
      const fillGeo = new THREE.BoxGeometry(0.46, 0.1, 0.54).translate(0.23, 0, 0);
      g.fill = part(fillGeo, M.dark, { outline: false, edges: false });
      root.add(g.fill);
      return g;
    });

    /* ---------- 작업 큐 ---------- */
    const queueGroup = new THREE.Group();
    root.add(queueGroup);
    const qStand = part(new THREE.BoxGeometry(0.8, 0.16, 0.8), M.steel);
    qStand.position.set(QUEUE_X, 0.18, 0);
    queueGroup.add(qStand);
    const qBlocks = [];
    for (let k = 0; k < 5; k++) {
      const b = part(new THREE.BoxGeometry(0.52, 0.34, 0.52), taskMats[k % 4]);
      queueGroup.add(b);
      qBlocks.push(b);
    }

    /* ---------- 완료 트레이 ---------- */
    const trayStand = part(new THREE.BoxGeometry(0.7, 0.55, 0.7), M.steel);
    trayStand.position.set(TRAY_X, 0.32, 0);
    root.add(trayStand);
    const tray = part(new THREE.BoxGeometry(0.95, 0.12, 0.95), M.dark);
    tray.position.set(TRAY_X, 0.66, 0);
    root.add(tray);
    const done1 = part(new THREE.BoxGeometry(0.52, 0.34, 0.52), M.steel, { outline: false });
    done1.position.set(TRAY_X - 0.1, 0.89, 0.1);
    done1.rotation.y = 0.4;
    root.add(done1);
    const done2 = part(new THREE.BoxGeometry(0.52, 0.34, 0.52), M.alloy, { outline: false });
    done2.position.set(TRAY_X + 0.08, 1.23, -0.05);
    done2.rotation.y = -0.3;
    root.add(done2);

    /* ---------- 순서 토큰 ---------- */
    const token = part(new THREE.TorusGeometry(0.52, 0.032, 10, 44).rotateX(Math.PI / 2), M.copper);
    token.position.set(WX[0], 1.85, 0);
    root.add(token);

    const taskPos = WX.map(() => new THREE.Vector3());

    function pose(theta, dt, s) {
      const w = mod(theta, 90);
      const turn = Math.floor(mod(theta, 360) / 90);
      const cyc = Math.floor(theta / 360);

      /* 워커별 작업 블록, 램프, 진행 표시 */
      for (let i = 0; i < 4; i++) {
        const g = stations[i], phi = s.phi[i], ph = phaseOf(phi);
        g.lamp.material = lampMats[ph];
        const seq = cyc * 4 + i;
        g.task.children[0].material = (state.mech.long && i === 0) ? taskMats[2] : taskMats[mod(seq, 4)];
        if (phi < 30) {
          const t = ease(phi / 30);
          const fromY = longSecond(i, cyc) ? SLOT_Y[0] : SLOT_Y[3];
          g.task.visible = true;
          g.task.position.set(lerp(QUEUE_X, WX[i], t), lerp(fromY, CRADLE_Y, t) + Math.sin(t * Math.PI) * 0.35, 0);
        } else if (phi < 80) {
          g.task.visible = true;
          g.task.position.set(WX[i], CRADLE_Y, 0);
        } else if (phi < 90) {
          const t = ease((phi - 80) / 10);
          const preempt = longFirst(i, cyc);
          const toX = preempt ? QUEUE_X : TRAY_X, toY = preempt ? SLOT_Y[0] : 0.95;
          g.task.visible = true;
          g.task.position.set(lerp(WX[i], toX, t), lerp(CRADLE_Y, toY, t) + Math.sin(t * Math.PI) * 0.3, 0);
        } else {
          g.task.visible = false;
          g.task.position.set(WX[i], CRADLE_Y, 0);
        }
        taskPos[i].copy(g.task.position);
        const pr = progressAdj(i, phi, cyc);
        g.fill.visible = phi >= 30 && phi < 90;
        g.fill.position.set(WX[i] - 0.23, CRADLE_Y - 0.02, 0);
        g.fill.scale.set(Math.max(pr, 0.02), 1, 1);
      }

      /* 큐: 평소 3개 + 이동 중 1개, 인계 구간에 아래에서 보충.
         긴 작업이 중단되는 구간에는 중단된 작업이 그 자리를 차지한다 */
      qBlocks[0].children[0].material = state.mech.long ? taskMats[2] : taskMats[0];
      const preemptNow = state.mech.long && turn === 0 && cyc % 2 === 0;
      for (let k = 0; k < 5; k++) {
        const b = qBlocks[k];
        if (w < 80) {
          if (k < 3) { b.visible = true; b.position.set(QUEUE_X, SLOT_Y[k], 0); }
          else b.visible = false;
        } else {
          const t = ease((w - 80) / 10);
          if (k === 0) {
            if (preemptNow) b.visible = false;
            else { b.visible = true; b.position.set(lerp(QUEUE_X - 0.85, QUEUE_X, t), SLOT_Y[0], 0); }
          }
          else if (k < 4) { b.visible = true; b.position.set(QUEUE_X, lerp(SLOT_Y[k - 1], SLOT_Y[k], t), 0); }
          else b.visible = false;
        }
      }

      /* 토큰: 현재 워커 위에, 인계 구간에 다음 워커로 이동.
         마지막 워커에서 첫 워커로는 뒤쪽으로 돌아서 이동 */
      let tx = WX[turn], tz = 0, ty = 1.85;
      if (w >= 80) {
        const t = ease((w - 80) / 10);
        tx = lerp(WX[turn], WX[(turn + 1) % 4], t);
        if (turn === 3) { tz = -Math.sin(t * Math.PI) * 1.0; ty = 1.85 + Math.sin(t * Math.PI) * 0.45; }
      }
      token.position.set(tx, ty, tz);
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'queue') queueGroup.visible = on;
        if (key === 'token') token.visible = on;
      },
      tagAnchor(i, v, where) {
        if (where === 'below') return v.set(WX[i], -0.35, 0);
        if (where === 'above') return v.set(WX[i], 2.35, 0);
        return v.copy(taskPos[i]);
      },
      callouts: [
        { n: 1, name: '작업 큐', at: (v) => v.set(QUEUE_X, 1.85, 0) },
        { n: 2, name: '대기 작업', at: (v) => v.set(QUEUE_X, SLOT_Y[1], 0) },
        { n: 3, name: '순서 토큰', at: (v) => token.getWorldPosition(v) },
        { n: 4, name: '워커', at: (v, s) => stations[s.focus].base.getWorldPosition(v) },
        { n: 5, name: '작업 블록', at: (v, s) => v.copy(taskPos[s.focus]) },
        { n: 6, name: '진행 표시', at: (v, s) => stations[s.focus].fill.getWorldPosition(v) },
        { n: 7, name: '완료 트레이', at: (v) => v.set(TRAY_X, 1.0, 0) },
        { n: 8, name: '스케줄러', at: (v) => hub.getWorldPosition(v) },
      ],
      readouts: [
        { label: '현재 턴', value: ({ s }) => `워커 ${Math.floor(mod(s.theta, 360) / 90) + 1}` },
        { label: '대기열', value: ({ s }) => (mod(s.theta, 90) < 80 ? '작업 3개' : '작업 4개 (보충됨)') },
        { label: '선택 워커 상태', value: ({ phi, i, s }) => {
          if (phaseOf(phi) === 2 && s.mech && s.mech.long && i === 0 && Math.floor(s.theta / 360) % 2 === 0) {
            return { text: '중단, 재대기 중', cls: 'hot' };
          }
          return ['배정 중', '처리 중', '인계 중', '대기 중'][phaseOf(phi)];
        } },
        { label: '작업 진행도', value: ({ phi, i, s }) => {
          const cyc = Math.floor(s.theta / 360);
          const base = progressOf(phi);
          const adj = s.mech && s.mech.long && i === 0 ? (cyc % 2 === 0 ? base * 0.5 : 0.5 + base * 0.5) : base;
          return `${Math.round(adj * 100)}%`;
        } },
        { label: '긴 작업', value: ({ s }) => (s.mech && s.mech.long ? { text: '켜짐 (워커 1 담당)', cls: 'hot' } : '꺼짐') },
      ],
    };
  },
};
