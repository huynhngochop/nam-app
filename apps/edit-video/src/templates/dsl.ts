/**
 * Cú pháp viết mẫu tay (data/hand-*.ts). Mỗi mẫu một khối, dòng trống ngăn cách:
 *
 *   @h-001 | Tên mẫu | chủ đề | khung | tâm trạng | bảng màu | bpm | thẻ, thẻ
 *   s <phách> <p|v|*> <chuyển động> <bộ lọc> [> <chuyển cảnh>[:ms]]
 *   t <title|cap|end> <ô>[-<ô>] <font> <hiệu ứng chữ> <bố cục> <chữ mẫu…>
 *
 * - `s`: một ô ảnh/video dài <phách> phách theo bpm (có thể lẻ: 1.5). p = hợp ảnh, v = hợp video, * = gì cũng được.
 *   `=` lặp lại giá trị của ô trước; chuyển động `~` là chuyển động ngược của ô trước (ken-in ↔ ken-out…).
 *   `> mã` là chuyển cảnh sang ô kế tiếp; không ghi ms thì tự tính theo độ dài hai ô (fitTransition).
 * - `t`: chữ hiện từ đầu ô thứ nhất đến hết ô thứ hai (đánh số từ 0). `font` là `=` thì dùng font của chữ trước.
 * - Dòng bắt đầu bằng `#` là ghi chú.
 *
 * Kiểm tra mã có tồn tại và thời lượng hợp lý ở validate.ts.
 */
import { MOTION_BY_ID, beatMs, type Aspect } from './library';
import { fitTransition } from './generator';
import type { SlotKind, TemplateDef, TemplateSlot, TemplateText, TextRole } from './types';

const KINDS: Record<string, SlotKind> = { p: 'photo', v: 'video', '*': 'any' };
const ROLES: Record<string, TextRole> = { title: 'title', cap: 'caption', end: 'ending' };

export type ParseResult = { templates: TemplateDef[]; errors: string[] };

export function parseHandTemplates(src: string): ParseResult {
  const templates: TemplateDef[] = [];
  const errors: string[] = [];
  for (const block of src.split(/\n\s*\n/)) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    if (!lines.length) continue;
    const head = lines[0];
    if (!head.startsWith('@')) {
      errors.push(`Khối không mở đầu bằng @: "${head.slice(0, 40)}"`);
      continue;
    }
    const [id, name, theme, aspect, mood, palette, bpmS, tagS = ''] = head
      .slice(1)
      .split('|')
      .map((s) => s.trim());
    const bpm = Number(bpmS);
    const where = `${id}`;
    if (!id || !name || !theme || !aspect || !mood || !palette || !(bpm > 0)) {
      errors.push(`${where}: dòng đầu thiếu trường`);
      continue;
    }
    const slots: TemplateSlot[] = [];
    const texts: TemplateText[] = [];
    const pendingTr: (string | undefined)[] = [];
    for (const line of lines.slice(1)) {
      const parts = line.split(/\s+/);
      if (parts[0] === 's') {
        const [, beatsS, kindS, motionS, filterS, arrow, trS] = parts;
        const prev = slots[slots.length - 1];
        const beats = Number(beatsS);
        const kind = KINDS[kindS];
        if (!(beats > 0) || !kind) {
          errors.push(`${where}: ô sai "${line}"`);
          continue;
        }
        let motion = motionS;
        if (motion === '=') motion = prev?.motion ?? 'none';
        else if (motion === '~') motion = MOTION_BY_ID.get(prev?.motion ?? '')?.pair ?? 'none';
        const filter = filterS === '=' ? (prev?.filter ?? 'goc') : filterS;
        if (!motion || !filter) {
          errors.push(`${where}: ô thiếu chuyển động hoặc bộ lọc "${line}"`);
          continue;
        }
        if (arrow && arrow !== '>') errors.push(`${where}: thiếu dấu > trước chuyển cảnh "${line}"`);
        slots.push({ durationMs: beatMs(bpm, beats), kind, motion, filter });
        pendingTr.push(arrow === '>' ? trS : undefined);
      } else if (parts[0] === 't') {
        const [, roleS, range, fontS, anim, layout, ...words] = parts;
        const role = ROLES[roleS];
        const [a, b = a] = (range ?? '').split('-').map(Number);
        const font = fontS === '=' ? texts[texts.length - 1]?.font : fontS;
        if (!role || !Number.isInteger(a) || !Number.isInteger(b) || !font || !anim || !layout || !words.length) {
          errors.push(`${where}: chữ sai "${line}"`);
          continue;
        }
        texts.push({ role, text: words.join(' '), fromSlot: a, toSlot: b, font, anim, layout });
      } else {
        errors.push(`${where}: dòng không hiểu "${line}"`);
      }
    }
    pendingTr.forEach((tr, i) => {
      if (!tr) return;
      if (i === slots.length - 1) {
        errors.push(`${where}: ô cuối không có chuyển cảnh`);
        return;
      }
      const [trId, msS] = tr.split(':');
      if (msS) {
        slots[i].transition = { id: trId, durationMs: Number(msS) };
      } else {
        const fit = fitTransition(trId, slots[i].durationMs, slots[i + 1].durationMs);
        if (fit) slots[i].transition = fit;
        else errors.push(`${where}: chuyển cảnh ${trId} ở ô ${i} quá ngắn hoặc sai mã`);
      }
    });
    templates.push({
      id,
      name,
      source: 'hand',
      theme,
      mood,
      aspect: aspect as Aspect,
      palette,
      bpm,
      tags: tagS
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      slots,
      texts,
      durationMs: slots.reduce((s, x) => s + x.durationMs, 0),
    });
  }
  return { templates, errors };
}
