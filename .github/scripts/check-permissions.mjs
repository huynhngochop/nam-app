#!/usr/bin/env node
// Kiểm quyền Android trong manifest đã gộp của bản release theo .github/permission-policy.json.
// Dùng: node .github/scripts/check-permissions.mjs <app> [manifest]
// Không đưa đường dẫn manifest thì tìm trong apps/<app>/android/app/build/intermediates (merged_manifests/release).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Danh sách quyền trong manifest: [{ name, maxSdk }]. Bỏ các dòng tools:node="remove". */
export function permissionsOf(xml) {
  const out = [];
  for (const m of xml.matchAll(/<uses-permission(?:-sdk-23)?\b([^>]*?)\/?>/g)) {
    const attrs = m[1];
    const name = /android:name="([^"]+)"/.exec(attrs)?.[1];
    if (!name || /tools:node="remove"/.test(attrs)) continue;
    const max = /android:maxSdkVersion="(\d+)"/.exec(attrs)?.[1];
    out.push({ name, maxSdk: max ? Number(max) : undefined });
  }
  return out;
}

/** Lỗi vi phạm chính sách (rỗng = đạt). */
export function violations(xml, app, policy) {
  const perms = permissionsOf(xml);
  const rules = policy.apps?.[app] ?? {};
  const deny = new Set([...(policy.deny ?? []), ...(rules.deny ?? [])]);
  const errors = [];
  for (const p of perms) {
    if (deny.has(p.name)) errors.push(`${p.name} bị cấm`);
    const limit = rules.maxSdk?.[p.name];
    if (limit !== undefined && (p.maxSdk === undefined || p.maxSdk > limit))
      errors.push(`${p.name} phải có maxSdkVersion ≤ ${limit} (đang: ${p.maxSdk ?? 'mọi bản Android'})`);
  }
  return errors;
}

function findManifest(dir) {
  const hits = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f === 'AndroidManifest.xml' && /merged_manifests[\\/]release/.test(p)) hits.push(p);
    }
  };
  walk(dir);
  return hits[0];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = process.argv[2];
  const manifest = process.argv[3] ?? findManifest(`apps/${app}/android/app/build/intermediates`);
  if (!manifest) {
    console.log(`::error title=Quyền ${app}::không thấy manifest đã gộp của bản release`);
    process.exit(1);
  }
  const policy = JSON.parse(readFileSync('.github/permission-policy.json', 'utf8'));
  const xml = readFileSync(manifest, 'utf8');
  const errors = violations(xml, app, policy);
  const list = permissionsOf(xml)
    .map((p) => p.name.replace('android.permission.', '') + (p.maxSdk ? `≤${p.maxSdk}` : ''))
    .join(', ');
  if (errors.length) {
    console.log(`::error title=Quyền ${app}::${errors.join('; ')}. Quyền trong APK: ${list}`);
    process.exit(1);
  }
  console.log(`::notice title=Quyền ${app}::${list || 'không có'}`);
}
