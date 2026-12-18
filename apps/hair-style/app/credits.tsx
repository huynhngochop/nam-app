import React, { useMemo } from 'react';
import { AppBar, Card, Screen, T } from '@nam/ui';
import { goBack } from '../src/nav';
import { creditGroups, licenseName } from '../src/credits';

/** Ghi công tác giả mẫu tóc 3D (cộng đồng MakeHuman). Giấy phép CC BY bắt buộc ghi tên tác giả. */
export default function Credits() {
  const groups = useMemo(creditGroups, []);
  return (
    <Screen scroll>
      <AppBar onBack={goBack} backIcon="x" title="Ghi công mẫu tóc 3D" />
      <T v="body" muted>
        Mẫu tóc 3D lấy từ kho tài nguyên miễn phí của cộng đồng MakeHuman (makehumancommunity.org). App đã chuyển sang
        định dạng nén, dựng lại ảnh mặt trước và nhuộm lại màu; hình dáng kiểu tóc giữ nguyên. Đầu người mẫu lấy từ
        MakeHuman, giấy phép CC0.
      </T>
      {groups.map((g) => (
        <Card key={`${g.author}|${g.license}`}>
          <T v="headline">{g.author}</T>
          <T v="caption" accent>
            {licenseName(g.license)}
          </T>
          <T v="caption" muted>
            {g.styles.join(', ')}
          </T>
        </Card>
      ))}
    </Screen>
  );
}
