import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { STYLES, validateStyles } from '../apps/hair-style/src/data/styles';
import { COLORS, validateColors, salonCode } from '../apps/hair-style/src/data/colors';
import { hairLevelFromLum, hexToRgb, luminance, recolorPixel, rgbToHex } from '../apps/hair-style/src/lib/color';
import { classifySkin } from '../apps/hair-style/src/lib/skin';
import { classifyFace, faceBox, manualShape, type Pt } from '../apps/hair-style/src/lib/face';
import {
  applyMatrix,
  faceAnchors,
  fitSimilarity,
  placeStyle,
  TEMPLATE_ANCHORS,
  type Matrix6,
} from '../apps/hair-style/src/lib/transform';
import { recommendColors, recommendStyles, stylesToAvoid } from '../apps/hair-style/src/lib/recommend';
import {
  controlPoints,
  hairMesh,
  lightGains,
  MESH,
  N_OVAL,
  tpsEval,
  tpsFit,
  type HairMeta,
} from '../apps/hair-style/src/lib/warp';
import { NO_ADJUST } from '../apps/hair-style/src/lib/transform';
import { templateFromFace } from '../apps/hair-style/src/lib/template';
import { stylePrompt, stylePromptIds } from '../apps/hair-style/src/data/stylePrompts';
import { aiErrorMessage } from '../apps/hair-style/src/lib/aiError';
import { AiQuotaError, AiUnavailableError } from '@nam/core';

/** Viền mặt giả: nửa bề rộng (so với gò má = 1) tại các mốc chiều cao 0..1, nối thẳng, đối xứng. */
function face(profile: [number, number][], length: number, cx = 300, cy = 400, angle = 0): Pt[] {
  const half = (t: number) => {
    for (let i = 1; i < profile.length; i++) {
      const [t0, w0] = profile[i - 1];
      const [t1, w1] = profile[i];
      if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
    }
    return profile[profile.length - 1][1];
  };
  const W = 100;
  const H = W * 2 * length;
  const right: Pt[] = [];
  const left: Pt[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const y = cy - H / 2 + t * H;
    const w = half(t) * W;
    right.push({ x: cx + w, y });
    left.push({ x: cx - w, y });
  }
  const pts = [...right, ...left.reverse()];
  if (!angle) return pts;
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return pts.map((p) => ({ x: cx + (p.x - cx) * c - (p.y - cy) * s, y: cy + (p.x - cx) * s + (p.y - cy) * c }));
}

const OVAL: [number, number][] = [
  [0, 0.45],
  [0.12, 0.85],
  [0.35, 1],
  [0.55, 1],
  [0.8, 0.78],
  [0.92, 0.45],
  [1, 0.1],
];
const ROUND: [number, number][] = [
  [0, 0.55],
  [0.12, 0.9],
  [0.4, 1],
  [0.6, 1],
  [0.8, 0.88],
  [0.9, 0.62],
  [1, 0.2],
];
const SQUARE: [number, number][] = [
  [0, 0.85],
  [0.12, 0.97],
  [0.4, 1],
  [0.6, 1],
  [0.8, 0.97],
  [0.9, 0.9],
  [1, 0.55],
];
const HEART: [number, number][] = [
  [0, 0.8],
  [0.12, 1],
  [0.4, 1],
  [0.6, 0.92],
  [0.8, 0.68],
  [0.92, 0.35],
  [1, 0.05],
];
const DIAMOND: [number, number][] = [
  [0, 0.35],
  [0.12, 0.7],
  [0.45, 1],
  [0.6, 0.95],
  [0.8, 0.7],
  [0.92, 0.4],
  [1, 0.1],
];
const TRIANGLE: [number, number][] = [
  [0, 0.55],
  [0.12, 0.8],
  [0.4, 0.92],
  [0.6, 1],
  [0.8, 1],
  [0.9, 0.92],
  [1, 0.5],
];

test('hair-style: dữ liệu kiểu tóc, màu đúng định dạng; kiểu nào cũng có mẫu 3D', () => {
  assert.deepEqual(validateStyles(), []);
  assert.deepEqual(validateColors(), []);
  assert.equal(STYLES.filter((s) => s.gender === 'm').length, 26);
  assert.equal(STYLES.filter((s) => s.gender === 'f').length, 42);
  assert.equal(COLORS.length, 40);
  assert.equal(salonCode(COLORS[0]), '1.0 · #1D1915');
  assert.deepEqual(faceBox([10, 20, 30, 5, 25, 60]), [10, 5, 30, 60]);
  assert.equal(faceBox([1, 2]), null);
});

test('hair-style: mẫu tóc 3D đủ tệp, đúng cỡ, khớp danh sách kiểu', () => {
  const r = spawnSync(process.execPath, ['apps/hair-style/tools/hair-assets/check.mjs'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, / [1-9]\d* mẫu 3D/);
});

test('hair-style: đổi màu tóc giữ sáng tối, mặt nạ 0 không đổi điểm ảnh', () => {
  const target = hexToRgb('#8a5a33');
  assert.equal(rgbToHex(target), '#8a5a33');
  const px: [number, number, number] = [40, 30, 25];
  assert.deepEqual(recolorPixel(px, target, 0, 1, 0.12), px);
  const lit = recolorPixel([90, 70, 60], target, 1, 1, 0.12);
  const dark = recolorPixel([20, 15, 12], target, 1, 1, 0.12);
  assert.ok(luminance(...lit) > luminance(...dark), 'chỗ sáng vẫn sáng hơn chỗ tối');
  const half = recolorPixel(px, target, 0.5, 1, 0.12);
  const full = recolorPixel(px, target, 1, 1, 0.12);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(half[i] - (px[i] + full[i]) / 2) <= 1);
  assert.ok(hairLevelFromLum(0.05) < 2);
  assert.ok(hairLevelFromLum(0.7) > 9);
});

test('hair-style: phân loại da theo ITA và ánh da', () => {
  const patch = (r: number, g: number, b: number) => {
    const out: number[] = [];
    for (let i = 0; i < 200; i++) out.push(r + (i % 5) - 2, g + (i % 3) - 1, b + (i % 4) - 2);
    return out;
  };
  const light = classifySkin(patch(236, 200, 178));
  const deep = classifySkin(patch(120, 80, 60));
  assert.ok(light && deep);
  assert.equal(light.depth, 'sang');
  assert.ok(['ngam', 'toi'].includes(deep.depth), deep.depth);
  assert.equal(classifySkin([1, 2, 3]), null);
});

test('hair-style: nhận dáng mặt từ viền mặt giả', () => {
  const cases: [string, [number, number][], number][] = [
    ['oval', OVAL, 1.42],
    ['tron', ROUND, 1.1],
    ['vuong', SQUARE, 1.12],
    ['dai', OVAL, 1.72],
    ['tim', HEART, 1.35],
    ['kim-cuong', DIAMOND, 1.4],
    ['tam-giac', TRIANGLE, 1.25],
  ];
  for (const [want, profile, len] of cases) {
    const r = classifyFace(face(profile, len));
    assert.ok(r, want);
    assert.equal(r.shape, want, `${want}: ra ${r.shape}/${r.second}`);
  }
  // Mặt nghiêng 15° vẫn ra cùng kết quả khi biết hai mắt.
  const tilted = face(OVAL, 1.42, 300, 400, (15 * Math.PI) / 180);
  const s = Math.sin((15 * Math.PI) / 180);
  const c = Math.cos((15 * Math.PI) / 180);
  const eye = (x: number) => ({ x: 300 + x * c - -40 * s, y: 400 + x * s + -40 * c });
  const r = classifyFace(tilted, { leftEye: eye(-45), rightEye: eye(45) });
  assert.equal(r?.shape, classifyFace(face(OVAL, 1.42))?.shape);
  assert.equal(manualShape('vuong').shape, 'vuong');
});

test('hair-style: ướm tóc khớp 6 điểm neo', () => {
  const m: Matrix6 = [1.5 * Math.cos(0.2), 1.5 * Math.sin(0.2), -1.5 * Math.sin(0.2), 1.5 * Math.cos(0.2), 40, -30];
  const moved = TEMPLATE_ANCHORS.map((p) => applyMatrix(m, p));
  const fit = fitSimilarity(TEMPLATE_ANCHORS, moved);
  for (let i = 0; i < 6; i++) assert.ok(Math.abs(fit[i] - m[i]) < 1e-6, `hệ số ${i}`);
  const anchors = faceAnchors(face(OVAL, 1.42));
  assert.ok(anchors && anchors.length === 6);
  assert.ok(anchors[0].y < anchors[1].y && anchors[1].y < anchors[3].y && anchors[3].y < anchors[5].y);
  const placed = placeStyle(TEMPLATE_ANCHORS, anchors);
  const chin = applyMatrix(placed, TEMPLATE_ANCHORS[5]);
  assert.ok(Math.hypot(chin.x - anchors[5].x, chin.y - anchors[5].y) < 40);
});

test('hair-style: gợi ý kiểu và màu', () => {
  const top = recommendStyles('tron', { gender: 'f', length: 'v', care: 1 }, 5);
  assert.equal(top.length, 5);
  assert.ok(top.every((x) => x.style.gender === 'f'));
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].score >= top[i].score);
  assert.ok(top[0].style.fit.tron >= 6 / 9, top[0].style.name);
  assert.ok(stylesToAvoid('tron', 'f').every((s) => s.fit.tron <= 3 / 9 + 1e-9));
  assert.deepEqual(stylesToAvoid(null, 'm'), []);

  const colors = recommendColors({ depth: 'ngam', undertone: 'am', hairLevel: 2 }, 8);
  assert.ok(colors[0].color.depths.includes('ngam'));
  assert.ok(colors.every((c) => !c.needsBleach || c.color.level >= 4));
  const plat = recommendColors({ depth: 'sang', undertone: 'lanh', hairLevel: 2 }, 40).find(
    (c) => c.color.id === 'c31',
  );
  assert.ok(plat?.needsBleach && !plat.safe);
  assert.ok(
    recommendColors({ depth: null, undertone: null, hairLevel: null, officeOnly: true }, 40).every(
      (c) => c.color.office,
    ),
  );
});

/** Viền mặt elip 36 điểm (đi vòng từ đỉnh trán) và hai mắt, xoay quanh tâm. */
function ellipseFace(cx: number, cy: number, rx: number, ry: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const r = (x: number, y: number): Pt => ({
    x: cx + x * Math.cos(a) - y * Math.sin(a),
    y: cy + x * Math.sin(a) + y * Math.cos(a),
  });
  const oval: Pt[] = [];
  for (let i = 0; i < 36; i++) {
    const t = -Math.PI / 2 + (2 * Math.PI * i) / 36;
    oval.push(r(rx * Math.cos(t), ry * Math.sin(t)));
  }
  const eyes: [Pt, Pt] = [r(-0.4 * rx, -0.14 * ry), r(0.4 * rx, -0.14 * ry)];
  return { oval, eyes };
}

test('hair-style: điểm khớp tóc thật (16 điểm viền theo góc, 2 vòng ngoài, 2 mắt)', () => {
  const { oval, eyes } = ellipseFace(300, 400, 100, 140, 10);
  // Mắt đúng như bản Python: (±40, -20) trên khung trước khi xoay.
  const a = (10 * Math.PI) / 180;
  const r = (x: number, y: number): Pt => ({
    x: 300 + x * Math.cos(a) - y * Math.sin(a),
    y: 400 + x * Math.sin(a) + y * Math.cos(a),
  });
  const cp = controlPoints(oval, [r(-40, -20), r(40, -20)]);
  assert.ok(cp);
  assert.equal(cp.length, N_OVAL * 3 + 2);
  const want: [number, [number, number]][] = [
    [0, [324.311, 262.127]],
    [4, [398.481, 417.365]],
    [8, [275.689, 537.873]],
    [12, [201.519, 382.635]],
    [20, [467.417, 429.52]],
    [40, [236.792, 758.47]],
  ];
  for (const [i, [x, y]] of want) {
    assert.ok(Math.abs(cp[i].x - x) < 0.01 && Math.abs(cp[i].y - y) < 0.01, `điểm ${i}: ${cp[i].x},${cp[i].y}`);
  }
  // Thứ tự hai mắt không ảnh hưởng, kể cả hai điểm mắt (luôn trái rồi phải trên ảnh).
  assert.deepEqual(controlPoints(oval, [eyes[1], eyes[0]]), controlPoints(oval, eyes));
  const cpe = controlPoints(oval, [eyes[1], eyes[0]])!;
  assert.ok(cpe[48].x < cpe[49].x);
});

test('hair-style: ML Kit trả mắt trái của người (bên phải ảnh) trước, tóc vẫn đặt y như mắt theo thứ tự ảnh', () => {
  const model = ellipseFace(240, 280, 72, 82, 0);
  const meta: HairMeta = {
    w: 480,
    h: 600,
    oval: model.oval.map((p) => [p.x, p.y]),
    eyes: model.eyes.map((p) => [p.x, p.y]),
    skin: [200, 160, 140],
    hairLum: 0.2,
  };
  const user = ellipseFace(500, 640, 110, 140, 6);
  const ordered = hairMesh(meta, user.oval, user.eyes, NO_ADJUST)!;
  const mlkit = hairMesh(meta, user.oval, [user.eyes[1], user.eyes[0]], NO_ADJUST)!;
  assert.deepEqual(mlkit.verts, ordered.verts);
  // Mẫu ghi mắt theo thứ tự nào cũng vậy.
  const flipped = hairMesh({ ...meta, eyes: [meta.eyes[1], meta.eyes[0]] }, user.oval, user.eyes, NO_ADJUST)!;
  assert.deepEqual(flipped.verts, ordered.verts);
});

test('hair-style: viền mặt mẫu theo quy ước máy dò mặt (đỉnh ở giữa trán, không phải chân tóc)', () => {
  const dir = new URL('../apps/hair-style/', import.meta.url);
  const FRONT_META = JSON.parse(readFileSync(new URL('tools/hair-assets/front_meta.json', dir), 'utf8')) as {
    oval: [number, number][];
    eyes: [number, number][];
  };
  // src/data/hair3d.ts (do pack3d.py sinh) phải mang đúng số đo này.
  const ts = readFileSync(new URL('src/data/hair3d.ts', dir), 'utf8');
  const inTs = JSON.parse(/FRONT_META[^=]*= (\{.*\});/.exec(ts)![1]) as typeof FRONT_META;
  assert.deepEqual([inTs.oval, inTs.eyes], [FRONT_META.oval, FRONT_META.eyes], 'hair3d.ts khớp front_meta.json');
  const eyeY = (FRONT_META.eyes[0][1] + FRONT_META.eyes[1][1]) / 2;
  const top = Math.min(...FRONT_META.oval.map(([, y]) => y));
  const chin = Math.max(...FRONT_META.oval.map(([, y]) => y));
  // Máy dò mặt đặt đỉnh viền ở khoảng 0,4–0,6 lần (mắt → cằm) phía trên mắt. 0,7 là chân tóc: tóc bị kéo xuống trán.
  const ratio = (eyeY - top) / (chin - eyeY);
  assert.ok(ratio > 0.35 && ratio < 0.6, `tỉ lệ trán ${ratio}`);
  assert.ok(FRONT_META.eyes[0][0] < FRONT_META.eyes[1][0], 'mắt mẫu theo thứ tự trái rồi phải trên ảnh');
});

test('hair-style: lưới uốn đưa mặt mẫu về đúng mặt người dùng, kể cả mặt hẹp và nghiêng', () => {
  const same = tpsFit(
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
      { x: 7, y: 9 },
    ],
    [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
      { x: 7, y: 9 },
    ],
  );
  assert.ok(same);
  const q = tpsEval(same, { x: 3, y: 4 });
  assert.ok(Math.abs(q.x - 3) < 1e-3 && Math.abs(q.y - 4) < 1e-3, 'trùng nhau thì không uốn');

  // Ảnh mẫu: mặt bầu, thẳng. Người dùng: mặt dài hẹp hơn, nghiêng 12°, ở chỗ khác trên ảnh.
  const model = ellipseFace(320, 300, 110, 140, 0);
  const meta: HairMeta = {
    w: 640,
    h: 640,
    oval: model.oval.map((p) => [p.x, p.y]),
    eyes: model.eyes.map((p) => [p.x, p.y]),
    skin: [200, 160, 140],
    hairLum: 0.2,
  };
  for (const [rx, ry, deg] of [
    [80, 150, 12],
    [130, 130, -8],
  ]) {
    const user = ellipseFace(500, 700, rx, ry, deg);
    const mesh = hairMesh(meta, user.oval, user.eyes, NO_ADJUST);
    assert.ok(mesh);
    assert.equal(mesh.verts.length, (MESH + 1) * (MESH + 1) * 2);
    // Dùng chính phép uốn đó: 16 điểm viền mặt mẫu phải rơi đúng viền mặt người dùng (sai < 2% bề ngang mặt).
    const src = controlPoints(model.oval, model.eyes)!;
    const dst = controlPoints(user.oval, user.eyes)!;
    const t = tpsFit(src, dst)!;
    for (let i = 0; i < N_OVAL; i++) {
      const p = tpsEval(t, src[i]);
      assert.ok(Math.hypot(p.x - dst[i].x, p.y - dst[i].y) < 2 * rx * 0.02, `điểm viền ${i}`);
    }
    // Đỉnh trán mẫu (điểm 0) phải nằm trên đỉnh trán người dùng theo hướng nghiêng.
    const top = tpsEval(t, src[0]);
    const a = (deg * Math.PI) / 180;
    assert.ok(Math.abs(top.x - (500 + ry * Math.sin(a))) < 4 && Math.abs(top.y - (700 - ry * Math.cos(a))) < 4);
  }

  // Chỉnh tay: dời sang phải 0.1 bề ngang mặt.
  const user = ellipseFace(500, 700, 100, 140, 0);
  const a0 = hairMesh(meta, user.oval, user.eyes, NO_ADJUST)!;
  const a1 = hairMesh(meta, user.oval, user.eyes, { dx: 0.1, dy: 0, scale: 1, rotate: 0 })!;
  assert.ok(Math.abs(a1.verts[0] - a0.verts[0] - 20) < 0.5 && Math.abs(a1.verts[1] - a0.verts[1]) < 1e-6);
});

test('hair-style: cân ánh sáng tóc thật theo màu da', () => {
  assert.deepEqual(lightGains(null, [200, 160, 140]), [1, 1, 1]);
  const same = lightGains([200, 160, 140], [200, 160, 140]);
  assert.ok(same.every((g) => Math.abs(g - 1) < 1e-9));
  const dark = lightGains([100, 80, 70], [200, 160, 140]);
  assert.ok(
    dark.every((g) => g > 0.45 && g < 0.6),
    'ảnh tối hơn thì tóc tối theo, có chặn',
  );
  const bright = lightGains([255, 255, 255], [40, 40, 40]);
  assert.ok(bright.every((g) => g <= 1.6 + 1e-9));
});

test('hair-style: viền mặt đầu mẫu đo bằng ML Kit trên máy chỉ dùng khi hợp lý', () => {
  const base = {
    w: 480,
    h: 600,
    oval: ellipseFace(240, 275, 72, 82, 0).oval.map((p) => [p.x, p.y] as [number, number]),
    eyes: [
      [208, 243],
      [272, 243],
    ] as [number, number][],
    skin: [190, 150, 130] as [number, number, number],
  };
  const flat = (o: [number, number][]) => o.flatMap(([x, y]) => [x, y]);
  // ML Kit: mắt trái của người (bên phải ảnh) trước; đỉnh viền cao hơn số đo sẵn 30 điểm ảnh vẫn nhận.
  const higher = base.oval.map(([x, y]) => [x, y < 275 ? y - 30 * ((275 - y) / 82) : y] as [number, number]);
  const ok = templateFromFace(
    { contour: flat(higher), leftEye: [271, 244], rightEye: [209, 242], width: 480, height: 600 },
    base,
  );
  assert.ok(ok);
  assert.deepEqual(ok.eyes, [
    [209, 242],
    [271, 244],
  ]);
  assert.equal(ok.oval.length, 36);
  // Thiếu mắt, sai cỡ ảnh, mắt lệch xa (nhận nhầm mặt) thì bỏ.
  assert.equal(templateFromFace({ contour: flat(higher), leftEye: null, rightEye: [209, 242] }, base), null);
  assert.equal(
    templateFromFace({ contour: flat(higher), leftEye: [271, 244], rightEye: [209, 242], width: 240 }, base),
    null,
  );
  assert.equal(templateFromFace({ contour: flat(higher), leftEye: [320, 300], rightEye: [209, 242] }, base), null);
  assert.equal(templateFromFace(null, base), null);
});

test('Ảnh như thật: kiểu nào cũng có mô tả tiếng Anh gọn, máy chủ nhận được', () => {
  for (const s of STYLES) {
    const d = stylePrompt(s.id);
    assert.ok(d, `${s.id}: thiếu mô tả`);
    assert.ok(d.length >= 10 && d.length <= 240, `${s.id}: mô tả dài ${d.length}`);
    // Máy chủ bỏ ký tự ngoài chữ, số và dấu câu thường: viết sẵn đúng bộ ký tự đó để mô tả không bị đổi.
    assert.match(d, /^[A-Za-z0-9 ,.'()/&-]+$/, `${s.id}: ký tự lạ`);
  }
  assert.deepEqual(
    stylePromptIds().filter((id) => !STYLES.some((s) => s.id === id)),
    [],
  );
});

test('Ảnh như thật: mã lỗi máy chủ thành câu dễ hiểu, hết lượt báo riêng', () => {
  assert.equal(aiErrorMessage(new AiQuotaError()).quota, true);
  assert.match(aiErrorMessage(new AiUnavailableError('AI 404', 404)).message, /chưa mở/);
  assert.match(aiErrorMessage(new AiUnavailableError('AI 422', 422)).message, /không tạo được/);
  assert.match(aiErrorMessage(new AiUnavailableError('AI 413', 413)).message, /không gửi được/);
  assert.match(aiErrorMessage(new AiUnavailableError('timeout')).message, /mạng/);
  assert.match(aiErrorMessage(new Error('x')).message, /không thành công/);
});
