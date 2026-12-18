/**
 * Phân tích một ảnh: native trả số liệu thô, TS phân loại dáng mặt và màu da (kiểm thử được), rồi lưu vào store.
 */
import { track } from '@nam/core';
import { analyzePhoto, type AnalyzeRaw } from './vision';
import { classifyFace, toPoints, type Pt } from './lib/face';
import { classifySkin, trimmedMean } from './lib/skin';
import { faceAnchors } from './lib/transform';
import { hairLevelFromLum } from './lib/color';
import { keep, pruneDir, remove } from './files';
import { useHair, type FaceInfo, type Portrait, type SkinInfo } from './store';

export type AnalysisStep = 'face' | 'hair' | 'shape' | 'skin';
export const STEP_NAMES: Record<AnalysisStep, string> = {
  face: 'Tìm khuôn mặt',
  hair: 'Tách vùng tóc',
  shape: 'Đo tỉ lệ khuôn mặt',
  skin: 'Đo tông da',
};

export type AnalysisOutcome =
  | { ok: true; portrait: Portrait; face: FaceInfo | null; skin: SkinInfo | null; warnings: string[] }
  | { ok: false; reason: 'no-face' | 'many-faces'; message: string };

const pt = (p: [number, number] | null): Pt | null => (p ? { x: p[0], y: p[1] } : null);

/** Phần thuần TS: từ số liệu thô ra dáng mặt, da, điểm neo. Tách riêng để kiểm thử. */
export function interpret(raw: AnalyzeRaw) {
  const warnings: string[] = [];
  if (!raw.face) return { face: null, skin: null, anchors: null, eyes: null, skinRgb: null, warnings };
  const contour = toPoints(raw.face.contour);
  const opts = { leftEye: pt(raw.face.leftEye), rightEye: pt(raw.face.rightEye), hairlineY: raw.hairlineY };
  const shape = classifyFace(contour, opts);
  const tone = classifySkin(raw.skin, raw.imageMean);
  if (Math.abs(raw.face.yaw) > 15) warnings.push('Mặt hơi nghiêng, kết quả dáng mặt có thể lệch. Nên chụp nhìn thẳng.');
  if (raw.hairlineY == null)
    warnings.push('Không thấy chân tóc (tóc mái che trán hoặc tóc rất ngắn), chiều dài mặt là ước lượng.');
  const face: FaceInfo | null = shape
    ? { shape: shape.shape, second: shape.second, confidence: shape.confidence, manual: false }
    : null;
  const skin: SkinInfo | null = tone
    ? { depth: tone.depth, undertone: tone.undertone, confidence: tone.confidence, manual: false }
    : null;
  const eyes: [Pt, Pt] | null = opts.leftEye && opts.rightEye ? [opts.leftEye, opts.rightEye] : null;
  const skinRgb = trimmedMean(raw.skin)?.rgb ?? null;
  return { face, skin, anchors: faceAnchors(contour, opts), eyes, skinRgb, warnings };
}

export async function runAnalysis(uri: string): Promise<AnalysisOutcome> {
  const raw = await analyzePhoto(uri, 1280);
  if (raw.faces === 0 || !raw.face) {
    remove(raw.photo);
    remove(raw.mask);
    return {
      ok: false,
      reason: 'no-face',
      message: 'Không thấy khuôn mặt. Chụp chính diện, đủ sáng, mặt chiếm khoảng một nửa khung.',
    };
  }
  const { face, skin, anchors, eyes, skinRgb, warnings } = interpret(raw);
  if (raw.faces > 1) warnings.push('Ảnh có nhiều người, app dùng khuôn mặt lớn nhất.');
  const prev = useHair.getState().portrait;
  const photo = keep(raw.photo, 'portrait', 'jpg');
  const mask = keep(raw.mask, 'portrait', 'png');
  remove(raw.photo);
  remove(raw.mask);
  pruneDir('portrait', [photo, mask]);
  if (prev) {
    remove(prev.photo);
    remove(prev.mask);
  }
  const portrait: Portrait = {
    photo,
    mask,
    w: raw.width,
    h: raw.height,
    contour: raw.face.contour,
    anchors,
    eyes,
    skinRgb,
    box: raw.face.box,
    hairLum: raw.hair.lum ?? 0.12,
    hairRgb: raw.hair.rgb,
    hairLevel: raw.hair.lum != null ? hairLevelFromLum(raw.hair.lum) : null,
    hairArea: raw.hair.area,
    yaw: raw.face.yaw,
    at: Date.now(),
  };
  useHair.getState().setAnalysis(portrait, face, skin);
  track('analyze', { shape: face?.shape ?? 'none', conf: face?.confidence ?? 0 });
  return { ok: true, portrait, face, skin, warnings };
}
