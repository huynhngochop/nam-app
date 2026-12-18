/**
 * Đọc XML SOAP của camera bằng biểu thức chính quy: đủ cho các phản hồi ONVIF (cấu trúc cố định),
 * không cần thư viện XML. Tên thẻ so theo tên cục bộ, bỏ tiền tố namespace (tt:, trt:, tds:…).
 */

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function openRe(name: string, flags = '') {
  return new RegExp(`<(?:[\\w-]+:)?${esc(name)}(?=[\\s/>])([^>]*?)(/?)>`, flags);
}

/** Nội dung (giữ thẻ con) của mọi thẻ `name`, kể cả thẻ lồng cùng tên được bỏ qua đúng cách. */
export function blocks(xml: string, name: string): { attrs: string; inner: string }[] {
  const out: { attrs: string; inner: string }[] = [];
  const open = openRe(name, 'g');
  let m: RegExpExecArray | null;
  while ((m = open.exec(xml))) {
    const attrs = m[1];
    if (m[2] === '/') {
      out.push({ attrs, inner: '' });
      continue;
    }
    const start = m.index + m[0].length;
    const tag = new RegExp(`<(/?)(?:[\\w-]+:)?${esc(name)}(?=[\\s/>])[^>]*?(/?)>`, 'g');
    tag.lastIndex = start;
    let depth = 1;
    let t: RegExpExecArray | null;
    let end = -1;
    while ((t = tag.exec(xml))) {
      if (t[1] === '/') depth--;
      else if (t[2] !== '/') depth++;
      if (depth === 0) {
        end = t.index;
        open.lastIndex = t.index + t[0].length;
        break;
      }
    }
    if (end < 0) break;
    out.push({ attrs, inner: xml.slice(start, end) });
  }
  return out;
}

export function block(xml: string, name: string): string | undefined {
  return blocks(xml, name)[0]?.inner;
}

/** Chữ trong thẻ đầu tiên tên `name` (đã giải mã &amp; …), hoặc undefined. */
export function text(xml: string, name: string): string | undefined {
  const b = block(xml, name);
  return b === undefined ? undefined : decode(b.replace(/<[^>]+>/g, '').trim());
}

/** Đường dẫn thẻ lồng nhau: path(xml, 'Media', 'XAddr'). */
export function path(xml: string, ...names: string[]): string | undefined {
  let cur: string | undefined = xml;
  for (let i = 0; i < names.length - 1 && cur !== undefined; i++) cur = block(cur, names[i]);
  return cur === undefined ? undefined : text(cur, names[names.length - 1]);
}

export function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)(?:[\\w-]+:)?${esc(name)}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? decode(m[2] ?? m[3] ?? '') : undefined;
}

export function decode(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Lỗi SOAP (Fault): trả mã con và lý do nếu có. */
export function fault(xml: string): { code: string; reason: string } | null {
  const f = block(xml, 'Fault');
  if (f === undefined) return null;
  const subcodes = blocks(f, 'Value').map((b) => decode(b.inner.replace(/<[^>]+>/g, '').trim()));
  const code = subcodes[subcodes.length - 1] ?? text(f, 'faultcode') ?? 'Fault';
  const reason = text(f, 'Text') ?? text(f, 'faultstring') ?? '';
  return { code: code.replace(/^[\w-]+:/, ''), reason };
}
