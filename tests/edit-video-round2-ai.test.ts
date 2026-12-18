import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COSTUME_SCENES, findScene, resolveSkin, shade } from '../apps/edit-video/src/ai/scenes';
import {
  applyMatrix,
  buildSwapMesh,
  cross,
  delaunay,
  faceSlotMatrix,
  matchLandmarks,
  pickFace,
  similarity,
  applySimilarity,
  type XY,
} from '../apps/edit-video/src/ai/mesh';
import {
  AI_LABEL_TEXT,
  addCutoutSticker,
  aiMetaOf,
  aspectForImage,
  buildCostumeProject,
  buildImageProject,
  buildPhoto3dProject,
  canRemoveOverlay,
  isLockedOverlay,
  projectUris,
  syncAiLabel,
  guardAiLabel,
} from '../apps/edit-video/src/ai/projects';
import { canAccept, isFaceTool, needsConsent, safeNext, CONSENT_VERSION } from '../apps/edit-video/src/ai/consent';
import { makeReport, NOTE_MAX, REPORT_REASONS } from '../apps/edit-video/src/ai/report';
import { SCENE_HEIGHT, SCENE_WIDTH, type DetectedFace, type SceneFill } from '../apps/edit-video/src/ai/types';
import { projectDurationMs, validateProject } from '../apps/edit-video/src/engine/timeline';
import type { Project } from '../apps/edit-video/src/editor/model';

// ------------------------------------------------------------------------------------------------ khung hoá thân

const PATH_RE = /^M[\d\s.,MLCQZ-]*$/;
const ARGS: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4 };

/** Đọc đường vẽ giống bộ đọc native: trả số lệnh, ném lỗi khi thiếu số. */
function parsePath(d: string): number {
  const tokens = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let i = 0;
  let cmds = 0;
  while (i < tokens.length) {
    const cmd = tokens[i++];
    assert.ok(/^[MLCQZ]$/.test(cmd), `lệnh lạ "${cmd}"`);
    cmds++;
    if (cmd === 'Z') continue;
    const n = ARGS[cmd];
    // Cho phép lặp tham số (M x y x y … như L), giống SVG.
    let got = 0;
    while (i < tokens.length && !/^[MLCQZ]$/.test(tokens[i])) {
      assert.ok(Number.isFinite(Number(tokens[i])), `số lạ "${tokens[i]}"`);
      got++;
      i++;
    }
    assert.ok(got > 0 && got % n === 0, `lệnh ${cmd} có ${got} số, cần bội của ${n}`);
  }
  return cmds;
}

const COLOR_RE = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i;
function checkFill(f: SceneFill | undefined, where: string) {
  if (f === undefined) return;
  if (typeof f === 'string') {
    assert.ok(f === 'skin' || COLOR_RE.test(f), `${where}: màu lạ ${f}`);
    return;
  }
  assert.ok(f.colors.length >= 2, `${where}: dải màu cần ≥ 2 màu`);
  for (const c of f.colors) assert.ok(COLOR_RE.test(c), `${where}: màu lạ ${c}`);
  if (f.stops) assert.equal(f.stops.length, f.colors.length, `${where}: stops lệch số màu`);
}

test('có ít nhất 16 khung hoá thân, mã không trùng', () => {
  assert.ok(COSTUME_SCENES.length >= 16, `chỉ có ${COSTUME_SCENES.length} khung`);
  const ids = new Set(COSTUME_SCENES.map((s) => s.id));
  assert.equal(ids.size, COSTUME_SCENES.length);
  for (const s of COSTUME_SCENES) {
    assert.ok(s.name.trim() && s.title.trim(), `${s.id}: thiếu tên hoặc tiêu đề`);
    assert.ok(COLOR_RE.test(s.accent), `${s.id}: accent lạ`);
    assert.equal(findScene(s.id), s);
  }
});

test('mọi đường vẽ chỉ dùng M/L/C/Q/Z tuyệt đối và đọc được', () => {
  for (const s of COSTUME_SCENES) {
    checkFill(s.background, `${s.id}.background`);
    assert.ok(typeof s.background !== 'string' || s.background !== 'skin', `${s.id}: nền không được là màu da`);
    const all = [...s.back, ...s.front];
    assert.ok(all.length >= 3, `${s.id}: quá ít hình`);
    all.forEach((sh, i) => {
      const where = `${s.id}[${i}]`;
      assert.match(sh.d, PATH_RE, `${where}: đường vẽ có lệnh không hỗ trợ`);
      assert.ok(parsePath(sh.d) >= 2, `${where}: đường vẽ rỗng`);
      assert.ok(sh.fill !== undefined || sh.stroke !== undefined, `${where}: không tô cũng không viền`);
      checkFill(sh.fill, where);
      if (sh.stroke) assert.ok(COLOR_RE.test(sh.stroke), `${where}: màu viền lạ`);
      if (sh.opacity !== undefined) assert.ok(sh.opacity > 0 && sh.opacity <= 1, `${where}: opacity ngoài 0..1`);
    });
  }
});

test('ô mặt nằm trong khung 1080×1920 và đủ lớn', () => {
  for (const s of COSTUME_SCENES) {
    const f = s.face;
    // Hình chữ nhật bao của elip đã xoay.
    const r = (f.rotation * Math.PI) / 180;
    const hw = Math.abs((f.w / 2) * Math.cos(r)) + Math.abs((f.h / 2) * Math.sin(r));
    const hh = Math.abs((f.w / 2) * Math.sin(r)) + Math.abs((f.h / 2) * Math.cos(r));
    assert.ok(f.cx - hw >= 0 && f.cx + hw <= SCENE_WIDTH, `${s.id}: ô mặt lệch ngang`);
    assert.ok(f.cy - hh >= 0 && f.cy + hh <= SCENE_HEIGHT, `${s.id}: ô mặt lệch dọc`);
    assert.ok(f.w >= 200 && f.h >= 260, `${s.id}: ô mặt quá nhỏ`);
    assert.ok(Math.abs(f.rotation) <= 20, `${s.id}: ô mặt xoay quá nhiều`);
  }
});

test('resolveSkin thay mọi màu "skin", giữ nguyên phần còn lại', () => {
  const withSkin = COSTUME_SCENES.filter((s) => [...s.back, ...s.front].some((sh) => sh.fill === 'skin'));
  assert.ok(withSkin.length > 0);
  for (const s of withSkin) {
    const r = resolveSkin(s, '#c68e6a');
    for (const sh of [...r.back, ...r.front]) assert.notEqual(sh.fill, 'skin');
    assert.equal(r.back.length, s.back.length);
    assert.equal(r.front.length, s.front.length);
    assert.equal(r.face, s.face);
  }
  // Màu da lạ → màu mặc định, không ném lỗi.
  const bad = resolveSkin(withSkin[0], 'xanh');
  assert.ok([...bad.back, ...bad.front].every((sh) => sh.fill !== 'skin'));
  assert.equal(shade('#808080', 0.5), '#404040');
  assert.equal(shade('#ffffff', 2), '#ffffff');
});

// ------------------------------------------------------------------------------------------------ lưới thay mặt

/** Mặt giả có đủ đường viền như ML Kit (36 điểm viền, mắt 16 điểm…), đặt theo tâm, cỡ và góc. */
function fakeFace(cx: number, cy: number, size: number, deg = 0, squash = 1): DetectedFace {
  const r = (deg * Math.PI) / 180;
  const put = (x: number, y: number): [number, number] => {
    const u = x * size * squash;
    const v = y * size;
    return [cx + u * Math.cos(r) - v * Math.sin(r), cy + u * Math.sin(r) + v * Math.cos(r)];
  };
  const ring = (n: number, ox: number, oy: number, rx: number, ry: number) =>
    Array.from({ length: n }, (_, i) =>
      put(ox + rx * Math.sin((2 * Math.PI * i) / n), oy - ry * Math.cos((2 * Math.PI * i) / n)),
    ).flat();
  const line = (n: number, x0: number, y0: number, x1: number, y1: number, bend = 0) =>
    Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0 : i / (n - 1);
      return put(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - bend * Math.sin(Math.PI * t));
    }).flat();
  return {
    box: [cx - size * 0.5, cy - size * 0.6, size, size * 1.2],
    yaw: 0,
    roll: deg,
    pitch: 0,
    contours: {
      face: ring(36, 0, 0, 0.5, 0.62),
      leftEyebrowTop: line(5, -0.36, -0.22, -0.08, -0.24, 0.04),
      rightEyebrowTop: line(5, 0.08, -0.24, 0.36, -0.22, 0.04),
      leftEye: ring(16, -0.2, -0.1, 0.09, 0.04),
      rightEye: ring(16, 0.2, -0.1, 0.09, 0.04),
      noseBridge: line(2, 0, -0.1, 0, 0.1),
      noseBottom: line(3, -0.08, 0.14, 0.08, 0.14),
      upperLipTop: line(11, -0.18, 0.28, 0.18, 0.28, 0.03),
      lowerLipBottom: line(9, 0.16, 0.36, -0.16, 0.36, -0.04),
    },
  };
}

function hullArea(pts: XY[]): number {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: XY[]) => {
    const h: XY[] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    return h;
  };
  const lower = half(p);
  const upper = half([...p].reverse());
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  let a = 0;
  for (let i = 0; i < hull.length; i++) {
    const [x1, y1] = hull[i];
    const [x2, y2] = hull[(i + 1) % hull.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

test('Delaunay phủ kín bao lồi, tam giác cùng chiều, không trùng', () => {
  const pts: XY[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 500;
  for (let i = 0; i < 60; i++) pts.push([rnd(), rnd()]);
  const tris = delaunay(pts);
  let area = 0;
  const seen = new Set<string>();
  for (const [i, j, k] of tris) {
    const c = cross(pts[i], pts[j], pts[k]);
    assert.ok(c > 0, 'tam giác ngược chiều hoặc suy biến');
    area += c / 2;
    const key = [i, j, k].sort((a, b) => a - b).join(',');
    assert.ok(!seen.has(key), 'tam giác trùng');
    seen.add(key);
  }
  assert.ok(Math.abs(area - hullArea(pts)) < 1e-6 * hullArea(pts) + 1e-6);
  assert.equal(tris.length, delaunay(pts).length);
  assert.deepEqual(
    delaunay([
      [0, 0],
      [1, 1],
    ]),
    [],
  );
});

test('similarity tìm lại đúng phép xoay, co giãn, dời', () => {
  const src: XY[] = [
    [0, 0],
    [10, 0],
    [0, 10],
    [7, 3],
  ];
  const ang = 0.4;
  const s = 1.7;
  const dst = src.map(([x, y]): XY => [
    s * (x * Math.cos(ang) - y * Math.sin(ang)) + 5,
    s * (x * Math.sin(ang) + y * Math.cos(ang)) - 3,
  ]);
  const t = similarity(src, dst);
  src.forEach((p, i) => {
    const q = applySimilarity(t, p);
    assert.ok(Math.hypot(q[0] - dst[i][0], q[1] - dst[i][1]) < 1e-6);
  });
});

test('lưới thay mặt dùng chung chỉ số, tam giác không suy biến ở cả hai ảnh', () => {
  const srcFace = fakeFace(400, 500, 300, -8);
  const dstFace = fakeFace(900, 700, 220, 12, 0.92);
  const src = { width: 800, height: 1000, faces: [srcFace] };
  const dst = { width: 1600, height: 1400, faces: [fakeFace(300, 600, 120), dstFace] };
  assert.equal(pickFace(dst), dstFace);
  assert.equal(pickFace(dst, 0), dst.faces[0]);
  const m = matchLandmarks(srcFace, dstFace);
  assert.ok(m);
  assert.equal(m.oval, 36);
  const mesh = buildSwapMesh({ det: src, face: srcFace }, { det: dst, face: dstFace });
  assert.ok(mesh);
  assert.equal(mesh.src.length, mesh.dst.length);
  assert.equal(mesh.triangles.length % 3, 0);
  assert.ok(mesh.triangles.length / 3 >= 40);
  const n = mesh.src.length / 2;
  const P = (arr: number[], i: number): XY => [arr[2 * i], arr[2 * i + 1]];
  for (let t = 0; t < mesh.triangles.length; t += 3) {
    const [i, j, k] = mesh.triangles.slice(t, t + 3);
    assert.ok(i < n && j < n && k < n);
    assert.ok(Math.abs(cross(P(mesh.src, i), P(mesh.src, j), P(mesh.src, k))) > 0.5);
    assert.ok(Math.abs(cross(P(mesh.dst, i), P(mesh.dst, j), P(mesh.dst, k))) > 0.5);
  }
  assert.deepEqual(mesh.dstSize, [1600, 1400]);
  // Thiếu viền mặt → không dựng được.
  const broken = { ...dstFace, contours: { ...dstFace.contours, face: undefined } };
  assert.equal(matchLandmarks(srcFace, broken), null);
  assert.equal(pickFace({ width: 1, height: 1, faces: [] }), null);
});

test('faceSlotMatrix đặt tâm viền mặt vào tâm ô, đúng diện tích', () => {
  const cut = { oval: { x: 40, y: 60, w: 200, h: 260 }, roll: 10 };
  for (const s of COSTUME_SCENES) {
    const m = faceSlotMatrix(cut, s.face);
    const c = applyMatrix(m, [140, 190]);
    assert.ok(Math.abs(c[0] - s.face.cx) < 1e-6 && Math.abs(c[1] - s.face.cy) < 1e-6, `${s.id}: lệch tâm`);
    const det = m[0] * m[4] - m[1] * m[3];
    assert.ok(Math.abs(det - (s.face.w * s.face.h) / (200 * 260)) < 1e-6, `${s.id}: sai tỉ lệ`);
  }
  // Mặt nghiêng mạnh: chỉ xoay tối đa 25°.
  const m = faceSlotMatrix(
    { oval: { x: 0, y: 0, w: 100, h: 100 }, roll: 80 },
    { cx: 0, cy: 0, w: 100, h: 100, rotation: 0 },
  );
  assert.ok(Math.abs(Math.atan2(m[3], m[0]) - (25 * Math.PI) / 180) < 1e-9);
});

// ------------------------------------------------------------------------------------------------ dự án

function valid(p: Project) {
  assert.deepEqual(validateProject(p), []);
}
const labels = (p: Project) => (p.overlays ?? []).filter((o) => o.type === 'text' && o.text === AI_LABEL_TEXT);

test('aspectForImage chọn khung gần nhất', () => {
  assert.equal(aspectForImage(1920, 1080), '16:9');
  assert.equal(aspectForImage(1080, 1920), '9:16');
  assert.equal(aspectForImage(1080, 1350), '4:5');
  assert.equal(aspectForImage(1000, 1000), '1:1');
});

test('ảnh thay mặt thành video có nhãn AI bị khoá', () => {
  const p = buildImageProject({
    id: 'p1',
    name: 'Thay mặt',
    now: 1000,
    image: { uri: 'file:///cache/ai/a.jpg', width: 1080, height: 1350 },
    kind: 'face-swap',
  });
  valid(p);
  assert.equal(p.canvas.aspect, '4:5');
  assert.equal(projectDurationMs(p), 5000);
  const l = labels(p);
  assert.equal(l.length, 1);
  assert.equal(l[0].startMs, 0);
  assert.equal(l[0].endMs, 5000);
  const meta = aiMetaOf(p);
  assert.equal(meta.aiLabel, true);
  assert.equal(meta.aiLocked, true);
  assert.equal(meta.aiKind, 'face-swap');
  assert.equal(canRemoveOverlay(p, l[0].id), false);
  assert.equal(isLockedOverlay(p, l[0].id), true);
  assert.deepEqual(projectUris(p), ['file:///cache/ai/a.jpg']);
});

test('ảnh hoạt hình: nhãn AI gỡ được; syncAiLabel kéo nhãn theo độ dài mới', () => {
  const p = buildImageProject({
    id: 'p2',
    name: 'Tranh',
    now: 1,
    image: { uri: 'file:///x.jpg', width: 1000, height: 1000 },
    kind: 'cartoon',
    durationMs: 4000,
  });
  valid(p);
  const id = labels(p)[0].id;
  assert.ok(!aiMetaOf(p).aiLocked);
  assert.equal(canRemoveOverlay(p, id), true);
  const longer = { ...p, main: p.main.map((c) => ({ ...c, durationMs: 9000 })) } as Project;
  const synced = syncAiLabel(longer);
  assert.equal(labels(synced)[0].endMs, 9000);
  valid(synced);
});

test('nhãn khoá bị xoá vẫn được syncAiLabel thêm lại', () => {
  const p = buildImageProject({
    id: 'p3',
    name: 'x',
    now: 1,
    image: { uri: 'file:///y.jpg', width: 1080, height: 1920 },
    kind: 'face-swap',
  });
  const stripped = { ...p, overlays: [] } as Project;
  const again = syncAiLabel(stripped);
  assert.equal(labels(again).length, 1);
  valid(again);
});

test('ảnh động 3D: nền phóng chậm, người tách nền phủ khớp, có chuyển động', () => {
  const p = buildPhoto3dProject({
    id: 'p4',
    name: '3D',
    now: 1,
    photo: { width: 1200, height: 1600 },
    plateUri: 'file:///plate.jpg',
    cutoutUri: 'file:///cut.png',
    durationMs: 20000,
    direction: 'right',
  });
  valid(p);
  assert.equal(projectDurationMs(p), 8000);
  const st = (p.overlays ?? []).find((o) => o.type === 'sticker');
  assert.ok(st && st.type === 'sticker');
  assert.equal(st.uri, 'file:///cut.png');
  assert.ok(st.width >= 1);
  assert.ok(st.motion && st.motion.keyframes.length >= 2);
  assert.equal(labels(p).length, 1);
  assert.deepEqual(projectUris(p).sort(), ['file:///cut.png', 'file:///plate.jpg']);
  const short = buildPhoto3dProject({
    id: 'p5',
    name: '3D',
    now: 1,
    photo: { width: 1600, height: 900 },
    plateUri: 'a',
    cutoutUri: 'b',
    durationMs: 100,
  });
  assert.equal(projectDurationMs(short), 5000);
});

test('video hoá thân 9:16, mỗi khung có tiêu đề', () => {
  const p = buildCostumeProject({
    id: 'p6',
    name: 'Hoá thân',
    now: 1,
    images: COSTUME_SCENES.slice(0, 3).map((s, i) => ({ uri: `file:///c${i}.jpg`, title: s.title, accent: s.accent })),
  });
  valid(p);
  assert.equal(p.canvas.aspect, '9:16');
  assert.equal(p.main.length, 3);
  const titles = (p.overlays ?? []).filter((o) => o.type === 'text' && o.text !== AI_LABEL_TEXT);
  assert.equal(titles.length, 3);
  assert.equal(labels(p).length, 1);
  assert.equal(labels(p)[0].endMs, projectDurationMs(p));
  assert.ok(!aiMetaOf(p).aiLocked);
});

test('thêm người tách nền vào dự án đang có', () => {
  const base = buildImageProject({
    id: 'p7',
    name: 'x',
    now: 1,
    image: { uri: 'file:///base.jpg', width: 1080, height: 1920 },
    kind: 'cartoon',
  });
  const p = addCutoutSticker(base, { uri: 'file:///subject.png', width: 400, height: 900 }, 2);
  valid(p);
  const st = (p.overlays ?? []).filter((o) => o.type === 'sticker');
  assert.equal(st.length, 1);
  assert.ok(projectUris(p).includes('file:///subject.png'));
  assert.ok(labels(p).length >= 1);
});

// ------------------------------------------------------------------------------------------------ đồng ý, báo cáo

test('chỉ công cụ dùng khuôn mặt cần đồng ý, và phải đủ cả ba ý', () => {
  assert.equal(isFaceTool('face-swap'), true);
  assert.equal(isFaceTool('costume'), true);
  assert.equal(isFaceTool('remove-bg'), false);
  assert.equal(needsConsent('face-swap', null), true);
  assert.equal(needsConsent('costume', { version: CONSENT_VERSION, at: 1 }), false);
  assert.equal(needsConsent('costume', { version: CONSENT_VERSION - 1, at: 1 }), true);
  assert.equal(needsConsent('cartoon', null), false);
  assert.equal(canAccept([true, true, true], 3), true);
  assert.equal(canAccept([true, false, true], 3), false);
  assert.equal(canAccept([true, true], 3), false);
});

test('safeNext chỉ cho quay lại công cụ AI dùng khuôn mặt', () => {
  assert.equal(safeNext('/ai/face-swap'), '/ai/face-swap');
  assert.equal(safeNext('/ai/costume?x=1'), '/ai/costume?x=1');
  assert.equal(safeNext('https://evil.example'), '/ai');
  assert.equal(safeNext('/editor/123'), '/ai');
  assert.equal(safeNext('//ai/face-swap'), '/ai');
  assert.equal(safeNext(undefined), '/ai');
});

test('báo cáo: kiểm lý do, cắt ghi chú, không có ảnh', () => {
  assert.equal(makeReport('face-swap', 'nope', '', 1), null);
  assert.equal(makeReport('face-swap', undefined, '', 1), null);
  const r = makeReport('costume', 'impersonation', `  ${'a'.repeat(NOTE_MAX + 50)}  `, 5);
  assert.ok(r);
  assert.equal(r.tool, 'costume');
  assert.equal(r.note.length, NOTE_MAX);
  assert.equal(r.at, 5);
  assert.deepEqual(Object.keys(r).sort(), ['at', 'note', 'reason', 'tool']);
  assert.equal(makeReport('lạ', 'other', 'x', 1)?.tool, 'unknown');
  assert.ok(REPORT_REASONS.includes('not-consented'));
});

test('guardAiLabel: nhãn khoá của ảnh thay mặt không xoá, không đổi chữ được và luôn phủ hết video', () => {
  const p = buildImageProject({
    id: 'p9',
    name: 'Thay mặt',
    now: 1000,
    image: { uri: 'file:///cache/ai/a.jpg', width: 1080, height: 1350 },
    kind: 'face-swap',
  });
  const id = aiMetaOf(p).aiLabelId!;
  const removed: Project = { ...p, overlays: (p.overlays ?? []).filter((o) => o.id !== id) };
  const back = guardAiLabel(p, removed);
  assert.ok((back.overlays ?? []).some((o) => o.id === id));
  const edited: Project = {
    ...p,
    overlays: (p.overlays ?? []).map((o) => (o.id === id && o.type === 'text' ? { ...o, text: 'xoá nhãn' } : o)),
  };
  const kept = guardAiLabel(p, edited).overlays!.find((o) => o.id === id);
  assert.ok(kept && kept.type === 'text' && kept.text === AI_LABEL_TEXT);
  assert.equal(guardAiLabel(p, p), p);
});
