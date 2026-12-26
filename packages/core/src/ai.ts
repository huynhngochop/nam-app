import { getConfig } from './config';
import { uid } from './id';

/**
 * Client của "Cổng AI" dùng chung (Chuẩn spec › 13). App KHÔNG chứa khóa API của nhà cung cấp.
 * Khi chưa cấu hình EXPO_PUBLIC_AI_GATEWAY_URL, mọi lời gọi ném AiUnavailableError để màn dùng phương án không AI.
 */
export class AiUnavailableError extends Error {
  /** Mã HTTP khi máy chủ trả lỗi 4xx (ví dụ 404 tính năng chưa mở, 422 model không trả kết quả); 0 khi mất mạng. */
  status: number;
  constructor(msg = 'AI chưa sẵn sàng', status = 0) {
    super(msg);
    this.status = status;
  }
}
export class AiQuotaError extends Error {
  constructor() {
    super('Hết lượt hôm nay');
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function callAi<T>(
  feature: string,
  payload: unknown,
  /** retries: số lần gọi lại khi lỗi mạng hoặc 5xx (mặc định 2). Việc tốn tiền theo lần gọi (tạo ảnh) nên đặt 0. */
  opts: { timeoutMs?: number; userId?: string; retries?: number } = {},
): Promise<T> {
  const base = getConfig().aiGatewayUrl;
  if (!base) throw new AiUnavailableError();
  const key = uid();
  const delays = [0, 1000, 4000].slice(0, 1 + Math.max(0, Math.min(2, opts.retries ?? 2)));
  let lastErr: unknown;
  for (const data of delays) {
    if (data) await sleep(data + Math.random() * 300);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
    try {
      const res = await fetch(`${base}/${feature}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': key,
          ...(opts.userId ? { 'x-user': opts.userId } : {}),
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (res.status === 429) throw new AiQuotaError();
      if (res.status >= 500) {
        lastErr = new Error(`AI ${res.status}`);
        continue;
      }
      if (!res.ok) throw new AiUnavailableError(`AI ${res.status}`, res.status);
      return (await res.json()) as T;
    } catch (error) {
      if (error instanceof AiQuotaError || error instanceof AiUnavailableError) throw error;
      lastErr = error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr instanceof Error ? new AiUnavailableError(lastErr.message) : new AiUnavailableError();
}
