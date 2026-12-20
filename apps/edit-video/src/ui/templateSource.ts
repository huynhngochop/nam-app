/**
 * Lớp nối giữa các màn Mẫu và kho template (phần C: `src/templates`). Màn hình chỉ gọi các hàm ở đây.
 *
 * Mở app không tốn gì: mẫu tay đọc khi gọi lần đầu, mẫu sinh tính theo mã. Chỉ mục tìm kiếm dựng sau khi màn đầu đã
 * hiện (`warmTemplatesLater`). Phông chữ của mẫu chỉ copy ra máy khi áp mẫu (`src/templates-fonts.ts`).
 */
import { InteractionManager } from 'react-native';
import {
  applyTemplate,
  getTemplate,
  handTemplates,
  listTemplates,
  MOODS,
  templateCard,
  templateCount,
  THEMES,
  trendingIds,
  trendingThemes,
  warmTemplateIndex,
  weekIndex,
  type MediaRef,
  type TemplateCard,
  type TemplateDef,
  type TemplatePage,
  type TemplateQuery,
} from '../templates';
import { engineAvailable, probe } from '../engine';
import { metaOf, type Project } from '../editor/model';
import { setMusic, type MediaInput } from '../editor/ops';
import { musicForMood, musicUri } from '../resources/music';
import { prepareFonts } from '../templates-fonts';

export type { TemplateCard, TemplateDef, TemplateQuery };

/** Số mã mỗi trang lưới. */
export const PAGE_SIZE = 40;

export const THEME_CHOICES = THEMES.map(({ id, name }) => ({ id, name }));
export const MOOD_CHOICES = MOODS.map(({ id, name }) => ({ id, name }));

/** Mẫu nổi bật cho màn chính: mẫu thiết kế tay, không cần dựng chỉ mục. */
export function featuredCards(n = 10): TemplateCard[] {
  const out: TemplateCard[] = [];
  for (const t of handTemplates()) {
    if (out.length >= n) break;
    const card = templateCard(t.id);
    if (card) out.push(card);
  }
  return out;
}

/** Mẫu "Xu hướng" của tuần này (xoay vòng theo tuần, không cần mạng). */
export function trendingCards(n = 6, now = new Date()): TemplateCard[] {
  return cardsOf(trendingIds(weekIndex(now), n));
}

/** Chủ đề nổi của tuần cho hàng chip ở trang chủ. */
export function trendingThemeChips(n = 6, now = new Date()): { id: string; name: string }[] {
  return trendingThemes(weekIndex(now), n);
}

/** Thẻ của nhiều mã (bỏ mã không còn, ví dụ mẫu yêu thích của phiên bản bộ sinh cũ). */
export function cardsOf(ids: readonly string[]): TemplateCard[] {
  const out: TemplateCard[] = [];
  for (const id of ids) {
    const c = templateCard(id);
    if (c) out.push(c);
  }
  return out;
}

export function cardOf(id: string): TemplateCard | null {
  return templateCard(id);
}

export function templateById(id: string): TemplateDef | null {
  return getTemplate(id);
}

/** Tổng số mẫu có trong app (mẫu tay + mẫu sinh). */
export function totalTemplates(): number {
  return templateCount().total;
}

export function searchPage(q: TemplateQuery, offset: number): Promise<TemplatePage> {
  return listTemplates(q, offset, PAGE_SIZE);
}

let warming = false;
/** Dựng chỉ mục tìm kiếm sau khi màn đầu xong, chia nhỏ để không giật. Gọi nhiều lần cũng chỉ chạy một lần. */
export function warmTemplatesLater() {
  if (warming) return;
  warming = true;
  InteractionManager.runAfterInteractions(() => {
    warmTemplateIndex().catch(() => {
      warming = false;
    });
  });
}

/** Video thiếu độ dài (một số máy không trả) thì hỏi bộ máy; vẫn không biết thì bỏ video đó. */
async function withDurations(media: MediaInput[]): Promise<MediaRef[]> {
  const out: MediaRef[] = [];
  for (const m of media) {
    let durationMs = m.durationMs ?? undefined;
    if (m.kind === 'video' && !(durationMs && durationMs > 0) && engineAvailable) {
      try {
        durationMs = (await probe(m.uri)).durationMs;
      } catch {
        durationMs = undefined;
      }
    }
    if (m.kind === 'video' && !(durationMs && durationMs > 0)) continue;
    out.push({ uri: m.uri, kind: m.kind, durationMs });
  }
  return out;
}

/** Áp mẫu lên ảnh/video người dùng chọn. Ném `TemplateApplyError` khi không dùng được file nào. */
export async function projectFromTemplate(
  tpl: TemplateDef,
  media: MediaInput[],
  opts: { projectId: string; name: string; now: number; texts?: string[] },
): Promise<Project> {
  const refs = await withDurations(media);
  const resolveFont = await prepareFonts(tpl.texts.map((x) => x.font));
  // Dải ô ở màn Dùng mẫu chọn đúng số file: không nối thêm ô. Video hỏng bị bỏ thì ô đó lặp file khác.
  const p = applyTemplate(tpl, refs, { ...opts, resolveFont, extend: false }) as Project;
  // Giữ độ dài file gốc để giới hạn khi kéo cắt trên timeline.
  const sources: Record<string, number> = { ...metaOf(p).sources };
  for (const r of refs) if (r.kind === 'video' && r.durationMs) sources[r.uri] = r.durationMs;
  let out: Project = { ...p, meta: { ...p.meta, templateId: tpl.id, sources } };
  // Nhạc nền đóng sẵn hợp tâm trạng của mẫu (như CapCut: mẫu luôn có nhạc). Người dùng đổi hay bỏ ở mục Âm thanh.
  try {
    const track = musicForMood(tpl.mood);
    const uri = await musicUri(track);
    out = setMusic(
      out,
      { id: `${opts.projectId}-music`, uri, title: track.name, durationMs: track.durationMs },
      opts.now,
    );
  } catch {
    // Không có nhạc thì video vẫn dựng được.
  }
  return out;
}
