/**
 * Theo dõi sự kiện của mọi camera:
 * - ONVIF: kênh PullPoint, mỗi lần chờ tối đa 10 giây (camera đẩy sự kiện về ngay khi có).
 * - Cloud hãng: hỏi danh sách cảnh báo mỗi phút.
 * Chạy khi app đang mở, hoặc liên tục khi máy này là Hub (service nền giữ tiến trình sống).
 * Có sự kiện: chụp ảnh qua HTTP (nếu camera có), lưu, báo theo chế độ an ninh, gửi lên máy chủ khi là Hub.
 */
import { AppState } from 'react-native';
import { callAi } from '@nam/core';
import { DRIVERS, downloadImage, httpSnapshot, pruneMedia } from './connectors';
import { KEEP_DAYS, useEvents } from './events';
import { base64 } from './lib/hash';
import { applyAiLabel, parseAiLabel, type AiLabel } from './lib/label';
import { classify, createPullPoint, pullMessages, renewPullPoint, unsubscribe } from './onvif/client';
import { alertEvent, shouldAlert } from './notify';
import { getCloudSecret, getCredential } from './secure';
import { useMN } from './store';
import { pullSharedEvents, pushHubEvent } from './sync';
import type { Camera, CamEvent } from './types';
import { File } from 'expo-file-system';

type Stopper = () => void;
const running = new Map<string, Stopper>();
let started = false;

const sleep = (ms: number, alive: () => boolean) =>
  new Promise<void>((resolve) => {
    const step = Math.min(ms, 1000);
    let left = ms;
    const t = setInterval(() => {
      left -= step;
      if (left <= 0 || !alive()) {
        clearInterval(t);
        resolve();
      }
    }, step);
  });

/** Xử lý sự kiện mới: ảnh, nhãn AI, thông báo, Hub. */
export async function handleNew(ev: CamEvent) {
  const s = useMN.getState();
  const cam = s.cameras.find((c) => c.id === ev.camId);
  if (!cam) return;
  let thumb = ev.thumb;
  if (
    !thumb &&
    cam.caps.snapshot &&
    cam.connector !== 'ezviz' &&
    cam.connector !== 'imou' &&
    cam.connector !== 'tuya'
  ) {
    thumb = (await httpSnapshot(cam).catch(() => null)) ?? undefined;
  }
  if (thumb) {
    useEvents.setState((st) => ({ events: st.events.map((e) => (e.id === ev.id ? { ...e, thumb } : e)) }));
    useEvents.getState().setSnap(cam.id, thumb);
  }
  let final: CamEvent = { ...ev, thumb };
  let falseAlarm = false;
  if (thumb && s.aiLabels && s.pro && (ev.kind === 'person' || ev.kind === 'motion' || ev.kind === 'vehicle')) {
    const ai = await aiLabel(thumb).catch(() => null);
    const r = applyAiLabel(final, ai);
    final = r.event;
    falseAlarm = r.falseAlarm;
    if (ai) {
      useEvents.setState((st) => ({
        events: st.events.map((e) => (e.id === ev.id ? { ...e, kind: final.kind, label: final.label } : e)),
      }));
    }
  }
  if (!falseAlarm && shouldAlert(final, cam)) await alertEvent(final, cam).catch(() => undefined);
  if (s.hubOn) await pushHubEvent(final, cam).catch(() => undefined);
}

/** Gắn nhãn ảnh sự kiện bằng Cổng AI (chỉ khi người dùng bật, gói Pro). Ảnh chỉ đi qua máy chủ, không lưu. */
async function aiLabel(uri: string): Promise<AiLabel | null> {
  const f = new File(uri);
  // Cổng AI nhận ảnh tới ~320 KB; ảnh lớn hơn (luồng chính 4K) thì bỏ qua.
  if (!f.exists || (f.size ?? 0) > 320_000) return null;
  const img = base64(await f.bytes());
  return parseAiLabel(await callAi<unknown>('mn-label', { image: img }, { timeoutMs: 15000 }));
}

function addEvents(list: Omit<CamEvent, 'id'>[]) {
  const added = useEvents.getState().addMany(list);
  for (const e of added) void handleNew(e);
}

function watchOnvif(cam: Camera): Stopper {
  let alive = true;
  const isAlive = () => alive;
  (async () => {
    let fails = 0;
    let wasOffline = false;
    while (alive) {
      const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
      let sub: string | null = null;
      try {
        sub = await createPullPoint(cam.onvif!.events!, cred);
        if (wasOffline) {
          addEvents([{ camId: cam.id, at: Date.now(), kind: 'online', source: 'app' }]);
          wasOffline = false;
        }
        fails = 0;
        let renewAt = Date.now() + 60_000;
        while (alive) {
          const raw = await pullMessages(sub, cred, 10);
          const evs = raw
            .map((r) => ({ r, kind: classify(r) }))
            .filter((x) => x.kind)
            .map((x) => ({ camId: cam.id, at: x.r.at, kind: x.kind!, source: 'camera' as const }));
          if (evs.length) addEvents(evs);
          if (Date.now() > renewAt) {
            await renewPullPoint(sub, cred).catch(() => undefined);
            renewAt = Date.now() + 60_000;
          }
        }
      } catch (e) {
        fails++;
        const code = (e as { code?: string })?.code;
        if (code === 'NETWORK' && fails === 3 && !wasOffline) {
          wasOffline = true;
          addEvents([{ camId: cam.id, at: Date.now(), kind: 'offline', source: 'app' }]);
        }
        // Camera không hỗ trợ PullPoint hoặc sai mật khẩu: thử lại thưa dần (tối đa 5 phút).
        await sleep(Math.min(300_000, 5000 * 2 ** Math.min(fails, 6)), isAlive);
      } finally {
        if (sub) await unsubscribe(sub, cred);
      }
    }
  })();
  return () => {
    alive = false;
  };
}

function watchCloud(accountId: string): Stopper {
  let alive = true;
  const isAlive = () => alive;
  (async () => {
    let since = Date.now() - 10 * 60_000;
    while (alive) {
      const s = useMN.getState();
      const a = s.accounts.find((x) => x.id === accountId);
      const drv = a && DRIVERS[a.brand];
      const secret = a ? await getCloudSecret(a.id) : null;
      if (!a || !drv?.alarms || !secret) return;
      try {
        const list = await drv.alarms(a, secret, since);
        const cams = s.cameras.filter((c) => c.cloud?.account === a.id);
        const evs: Omit<CamEvent, 'id'>[] = [];
        for (const x of list) {
          const cam = cams.find((c) => c.cloud!.deviceId === x.deviceId && c.cloud!.channel === x.channel);
          if (!cam || x.at <= since) continue;
          const thumb = x.picUrl ? ((await downloadImage(x.picUrl, `${cam.id}-${x.at}.jpg`)) ?? undefined) : undefined;
          evs.push({ camId: cam.id, at: x.at, kind: x.kind, source: 'cloud', thumb });
        }
        if (evs.length) addEvents(evs);
        since = Math.max(since, ...list.map((x) => x.at));
      } catch {
        // mất mạng / hết hạn token: thử lại lần sau
      }
      await sleep(60_000, isAlive);
    }
  })();
  return () => {
    alive = false;
  };
}

/**
 * Máy người nhà hỏi máy chủ 5 phút một lần (trước đây 1 phút): máy treo tường mở app cả ngày
 * từng tốn 1.440 lượt/ngày băng thông Supabase. Mốc `since` giữ ngoài vòng lặp nên khởi động lại
 * (sửa camera, mở lại app) không tải lại 30 phút sự kiện cũ.
 */
export const SHARED_POLL_MS = 5 * 60_000;
const sharedSince = new Map<string, number>();

/** Máy người nhà: lấy sự kiện do Hub của chủ nhà gửi lên. */
function watchShared(siteId: string): Stopper {
  let alive = true;
  const isAlive = () => alive;
  (async () => {
    let since = sharedSince.get(siteId) ?? Date.now() - 30 * 60_000;
    while (alive) {
      try {
        const list = await pullSharedEvents(siteId, since);
        const ids = new Set(useMN.getState().cameras.map((c) => c.id));
        const evs = list
          .filter((x) => ids.has(x.cam))
          .map((x) => ({
            camId: x.cam,
            at: Date.parse(x.at),
            kind: x.kind,
            source: 'hub' as const,
            label: x.label ?? undefined,
          }));
        if (evs.length) addEvents(evs);
        if (list.length) since = Math.max(since, ...list.map((x) => Date.parse(x.at)));
        sharedSince.set(siteId, since);
      } catch {
        // thử lại lần sau
      }
      await sleep(SHARED_POLL_MS, isAlive);
    }
  })();
  return () => {
    alive = false;
  };
}

/** Đồng bộ danh sách việc theo dõi với danh sách camera hiện tại. */
function reconcile() {
  const s = useMN.getState();
  const want = new Map<string, () => Stopper>();
  for (const c of s.cameras) {
    if (c.connector === 'onvif' && c.caps.events === 'onvif' && c.onvif?.events)
      want.set(`onvif:${c.id}`, () => watchOnvif(c));
  }
  for (const a of s.accounts) {
    if (s.cameras.some((c) => c.cloud?.account === a.id)) want.set(`cloud:${a.id}`, () => watchCloud(a.id));
  }
  // Địa điểm người khác chia sẻ cho mình: nhận sự kiện từ Hub nhà họ (máy mình không theo dõi trực tiếp).
  for (const site of s.sites) if (site.ownerName) want.set(`shared:${site.id}`, () => watchShared(site.id));
  for (const [k, stop] of running) {
    if (!want.has(k)) {
      stop();
      running.delete(k);
    }
  }
  for (const [k, start] of want) if (!running.has(k)) running.set(k, start());
}

function stopAll() {
  for (const stop of running.values()) stop();
  running.clear();
}

/** Bật theo dõi theo trạng thái app: mở app hoặc chế độ Hub. Gọi một lần ở gốc app. */
export function startWatching() {
  if (started) return;
  started = true;
  // Ảnh sự kiện đi theo sự kiện: quá số ngày giữ thì xoá, không để đầy bộ nhớ máy.
  pruneMedia(KEEP_DAYS);
  let lastCams = useMN.getState().cameras;
  let lastAccounts = useMN.getState().accounts;
  const shouldRun = () => AppState.currentState === 'active' || useMN.getState().hubOn;
  const update = () => (shouldRun() ? reconcile() : stopAll());
  AppState.addEventListener('change', update);
  useMN.subscribe((s) => {
    if (s.cameras !== lastCams || s.accounts !== lastAccounts) {
      lastCams = s.cameras;
      lastAccounts = s.accounts;
      // Cấu hình camera đổi (mật khẩu, địa chỉ): khởi động lại cho chắc.
      stopAll();
    }
    update();
  });
  update();
}
