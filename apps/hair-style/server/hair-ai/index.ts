// Máy chủ mẫu cho chế độ Ảnh AI của Tóc Hợp (Supabase Edge Function / Deno). CHƯA TRIỂN KHAI.
//
// Nhận { image: base64 JPEG 1024 px quanh mặt, style, color } từ Cổng AI chung, gọi dịch vụ tạo ảnh, trả { image }.
// Trước khi bật:
// - Chọn dịch vụ tạo ảnh và đặt khoá ở biến môi trường máy chủ (HAIR_AI_KEY). App không bao giờ chứa khoá này.
// - Kiểm tra hạn mức theo người dùng ở đây (máy chủ mới là chỗ chặn thật; app chỉ đếm cho biết).
// - Không ghi ảnh xuống đĩa hay log; xoá khỏi bộ nhớ ngay sau khi trả. Câu chữ ở màn ai-consent phải khớp việc này.
// - Xem quy định về gửi ảnh khuôn mặt (dữ liệu sinh trắc) ra nước ngoài trước khi chọn dịch vụ đặt ngoài Việt Nam.

type Req = {
  image: string;
  style: { id: string; name: string; gender: 'm' | 'f'; length: string } | null;
  color: { name: string; hex: string; strength: number } | null;
};

function prompt(r: Req): string {
  const parts = ['Keep the same person, face, expression, skin, background and lighting.'];
  if (r.style) parts.push(`Change only the hairstyle to: ${r.style.name} (${r.style.gender === 'm' ? 'men' : 'women'}).`);
  if (r.color) parts.push(`Hair color ${r.color.name} (${r.color.hex}), intensity ${Math.round(r.color.strength * 100)}%.`);
  parts.push('Photorealistic, natural hairline.');
  return parts.join(' ');
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const body = (await req.json()) as Req;
  if (!body?.image || body.image.length > 3_000_000) return new Response('bad image', { status: 400 });
  const key = Deno.env.get('HAIR_AI_KEY');
  if (!key) return new Response('not configured', { status: 503 });
  // TODO: gọi dịch vụ tạo ảnh đã chọn với prompt(body) và body.image, trả ảnh kết quả base64.
  void prompt(body);
  return new Response('not implemented', { status: 501 });
});
