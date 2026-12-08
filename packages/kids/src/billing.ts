/**
 * Gói Pro theo năm (đăng ký tự gia hạn) qua Google Play Billing (thư viện expo-iap), nối vào lớp mua hàng chung
 * của @nam/core.
 *
 * expo-iap đổi tên hàm và tên trường giữa các bản (requestProducts → fetchProducts, subscriptionOfferDetails →
 * subscriptionOfferDetailsAndroid), nên lớp này dò hàm và trường có thật lúc chạy. Không có cửa hàng (bản thử trên
 * máy ảo) thì @nam/core tự giả lập hoặc báo chưa sẵn sàng.
 */
import * as IAP from 'expo-iap';
import { setPurchaseProvider, type PurchaseResult } from '@nam/core';

type Fn = (...args: unknown[]) => Promise<unknown>;
type Sub = { remove: () => void };
type Purchase = { productId?: string; id?: string; purchaseToken?: string };
type Offer = {
  offerToken?: string;
  pricingPhases?: { pricingPhaseList?: { formattedPrice?: string }[] };
};
type Product = {
  id?: string;
  productId?: string;
  displayPrice?: string;
  localizedPrice?: string;
  subscriptionOfferDetailsAndroid?: Offer[];
  subscriptionOfferDetails?: Offer[];
};

const api = IAP as unknown as Record<string, unknown>;
const fn = (name: string): Fn | null => (typeof api[name] === 'function' ? (api[name] as Fn) : null);
const listen = (name: string, cb: (x: unknown) => void): Sub | null => {
  const f = api[name];
  return typeof f === 'function' ? ((f as (c: (x: unknown) => void) => Sub)(cb) ?? null) : null;
};

const isTestBuild = () => {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT ?? '';
  return __DEV__ || variant === 'preview' || variant === 'development';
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
    ['fetchProducts', { skus: [id], type: 'subs' }],
    ['requestProducts', { skus: [id], type: 'subs' }],
    ['getSubscriptions', [id]],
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
const offersOf = (p?: Product) => p?.subscriptionOfferDetailsAndroid ?? p?.subscriptionOfferDetails ?? [];

function isCancel(e: unknown): boolean {
  const code = String((e as { code?: string })?.code ?? '').toLowerCase();
  return code.includes('cancel');
}

async function buy(id: string): Promise<PurchaseResult> {
  if (!(await connect())) return { status: 'unavailable', code: 'IAP_CONNECT' };
  // Play cần tải gói trước khi mua, và gói đăng ký cần mã ưu đãi (offerToken) của gói cơ bản theo năm.
  const product = (await products(id)).find((p) => idOf(p) === id);
  const offerToken = offersOf(product)[0]?.offerToken;
  if (!product || !offerToken) return { status: 'unavailable', code: 'IAP_NO_SUBSCRIPTION' };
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
        // Xác nhận giao dịch, nếu không Play tự hoàn tiền sau 3 ngày. Gói đăng ký không "tiêu" được.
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
    const request = { android: { skus: [id], subscriptionOffers: [{ sku: id, offerToken }] }, ios: { sku: id } };
    req({ request, type: 'subs' }).catch((e) => finish({ status: isCancel(e) ? 'cancelled' : 'failed' }));
  });
}

/** Danh sách gói còn hiệu lực. Ném lỗi khi không hỏi được Play, để phân biệt với "không có gói". */
async function owned(): Promise<string[]> {
  if (!(await connect())) throw new Error('IAP_CONNECT');
  const get = fn('getAvailablePurchases');
  if (!get) throw new Error('IAP_NO_RESTORE');
  const r = await get();
  return Array.isArray(r) ? (r as Purchase[]).map(idOf).filter(Boolean) : [];
}

async function restore(): Promise<string[]> {
  try {
    return await owned();
  } catch {
    return [];
  }
}

async function priceOf(id: string): Promise<string | null> {
  if (!(await connect())) return null;
  const p = (await products(id)).find((x) => idOf(x) === id);
  const phases = offersOf(p)[0]?.pricingPhases?.pricingPhaseList ?? [];
  const phase = phases[phases.length - 1]?.formattedPrice;
  return phase ?? p?.displayPrice ?? p?.localizedPrice ?? null;
}

/**
 * Hỏi Google Play gói Pro còn không: 'active' / 'none' (Play trả lời chắc chắn không có) / 'unknown' (không hỏi được,
 * hoặc bản thử không có cửa hàng). Luật giữ Pro khi offline nằm ở logic/rules.ts › nextProState.
 */
export async function checkPro(productId: string): Promise<'active' | 'none' | 'unknown'> {
  if (isTestBuild()) return 'unknown';
  try {
    return (await owned()).includes(productId) ? 'active' : 'none';
  } catch {
    return 'unknown';
  }
}

/** Trang quản lý gói đăng ký của Google Play (bố mẹ huỷ hoặc đổi thẻ ở đây; app không tự huỷ được). */
export function manageUrl(productId: string, androidPackage: string): string {
  return `https://play.google.com/store/account/subscriptions?sku=${productId}&package=${androidPackage}`;
}

/** Gọi một lần khi app mở (sau màn đầu). Bản thử không có cửa hàng thì giữ chế độ giả lập của @nam/core. */
export function installBilling() {
  if (isTestBuild()) return;
  setPurchaseProvider({ buy, restore, priceOf });
}
