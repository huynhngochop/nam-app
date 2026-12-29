import React, { useEffect, useState } from 'react';
import { Chip, Chips, T } from '@nam/ui';
import { getCredential } from '../secure';
import { useMN } from '../store';
import type { BrandId, Credential } from '../types';

/**
 * Nhà lắp nhiều camera cùng hãng thường đặt chung một mật khẩu (thợ lắp đặt một lần cho cả bộ).
 * Gợi ý dùng lại mật khẩu của camera cùng hãng đã thêm, một chạm, mật khẩu không hiện ra màn hình.
 */
export function ReusePassword({ brand, onPick }: { brand: BrandId; onPick: (c: Credential) => void }) {
  const cams = useMN((s) => s.cameras);
  const [options, setOptions] = useState<{ id: string; name: string; cred: Credential }[]>([]);

  useEffect(() => {
    let alive = true;
    const same = cams
      .filter((c) => c.brand === brand && (c.connector === 'onvif' || c.connector === 'rtsp'))
      .sort((a, b) => b.createdAt - a.createdAt);
    void (async () => {
      const seen = new Set<string>();
      const out: { id: string; name: string; cred: Credential }[] = [];
      for (const c of same) {
        const cred = await getCredential(c.id).catch(() => null);
        if (!cred?.pass) continue;
        const k = `${cred.user}\u0000${cred.pass}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ id: c.id, name: c.name, cred });
        if (out.length >= 3) break;
      }
      if (alive) setOptions(out);
    })();
    return () => {
      alive = false;
    };
  }, [cams, brand]);

  if (!options.length) return null;
  return (
    <>
      <T v="caption" muted>
        Dùng chung mật khẩu với camera đã thêm:
      </T>
      <Chips scroll>
        {options.map((o) => (
          <Chip key={o.id} label={o.name} onPress={() => onPick(o.cred)} />
        ))}
      </Chips>
    </>
  );
}
