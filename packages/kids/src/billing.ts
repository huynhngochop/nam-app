/**
 * Mua Pro một lần qua Google Play Billing (thư viện expo-iap), nối vào lớp mua hàng chung của @nam/core.
 *
 * expo-iap đổi tên hàm giữa các bản (requestProducts → fetchProducts, 'inapp' → 'in-app'), nên lớp này
 * dò hàm có thật lúc chạy. Không có cửa hàng (bản thử trên máy ảo) thì @nam/core tự giả lập hoặc báo chưa sẵn sàng.
 */
import * as IAP from 'expo-iap';
import { setPurchaseProvider, type PurchaseResult } from '@nam/core';

type Fn = (...args: unknown[]) => Promise<unknown>;
type Sub = { remove: () => void };
type Purchase = { productId?: string; id?: string; purchaseToken?: string };
type Product = {
  id?: string;
  productId?: string;
  displayPrice?: string;
  localizedPrice?: string;
  oneTimePurchaseOfferDetails?: { formattedPrice?: string };
};

const api = IAP as unknown as Record<string, unknown>;
const fn = (name: string): Fn | null => (typeof api[name] === 'function' ? (api[name] as Fn) : null);
const listen = (name: string, cb: (x: unknown) => void): Sub | null => {
  const f = api[name];
  return typeof f === 'function' ? ((f as (c: (x: unknown) => void) => Sub)(cb) ?? null) : null;
};

let connected: Promise<boolean> | null = null;
function connect(): Promise<boolean> {
  connected ??= (async () => {
    try {
      await fn('initConnection')?.();
      return true;
    } catch {
      connected = null;
      return false;
    }
  })();
  return connected;
}

async function products(id: string): Promise<Product[]> {
  const attempts: [string, unknown][] = [
    ['fetchProducts', { skus: [id], type: 'in-app' }],
    ['requestProducts', { skus: [id], type: 'inapp' }],
    ['getProducts', [id]],
  ];
  for (const [name, arg] of attempts) {
    const f = fn(name);
    if (!f) continue;
    try {
      const r = await f(arg);
      if (Array.isArray(r)) return r as Product[];
    } catch {
      /* thử cách gọi khác */
    }
  }
  return [];
}

const idOf = (p: Purchase | Product) => p.productId ?? p.id ?? '';

function isCancel(e: unknown): boolean {
  const code = String((e as { code?: string })?.code ?? '').toLowerCase();
  return code.includes('cancel');
}

async function buy(id: string): Promise<PurchaseResult> {
  if (!(await connect())) return { status: 'unavailable', code: 'IAP_CONNECT' };
  await products(id); // Play cần tải sản phẩm trước khi mua
  return new Promise<PurchaseResult>((resolve) => {
    let done = false;
    const finish = (r: PurchaseResult) => {
      if (done) return;
      done = true;
      ok?.remove();
      err?.remove();
      resolve(r);
    };
    const ok = listen('purchaseUpdatedListener', async (x) => {
      const p = x as Purchase;
      if (idOf(p) !== id) return;
      try {
        await fn('finishTransaction')?.({ purchase: p, isConsumable: false });
      } catch {
        /* Play tự xác nhận lại lần sau */
      }
      finish({ status: 'success' });
    });
    const err = listen('purchaseErrorListener', (e) => finish({ status: isCancel(e) ? 'cancelled' : 'failed' }));
    const req = fn('requestPurchase');
    if (!req) {
      finish({ status: 'unavailable', code: 'IAP_NO_REQUEST' });
      return;
    }
    const request = { android: { skus: [id] }, ios: { sku: id } };
    req({ request, type: 'in-app' })
      .catch(() => req({ request, type: 'inapp' }))
      .catch((e) => finish({ status: isCancel(e) ? 'cancelled' : 'failed' }));
  });
}

async function restore(): Promise<string[]> {
  if (!(await connect())) return [];
  try {
    const r = await fn('getAvailablePurchases')?.();
    return Array.isArray(r) ? (r as Purchase[]).map(idOf).filter(Boolean) : [];
  } catch {
    return [];
  }
}

async function priceOf(id: string): Promise<string | null> {
  if (!(await connect())) return null;
  const p = (await products(id)).find((x) => idOf(x) === id);
  return p?.displayPrice ?? p?.localizedPrice ?? p?.oneTimePurchaseOfferDetails?.formattedPrice ?? null;
}

/** Gọi một lần khi app mở (sau màn đầu). Bản thử không có cửa hàng thì giữ chế độ giả lập của @nam/core. */
export function installBilling() {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT ?? '';
  if (__DEV__ || variant === 'preview' || variant === 'development') return;
  setPurchaseProvider({ buy, restore, priceOf });
}
