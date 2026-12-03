import React from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, ListItem, T } from '@nam/ui';
import { StudyScreen, useT } from '../src/ui';

const SOURCES = [
  {
    name: 'Tatoeba',
    what: 'Câu ví dụ Nhật–Anh · Japanese–English example sentences',
    license: 'CC BY 2.0 FR',
    url: 'https://tatoeba.org/downloads',
  },
  {
    name: 'JMdict (EDRDG)',
    what: 'Từ điển Nhật đa ngữ · Japanese multilingual dictionary',
    license: 'CC BY-SA',
    url: 'https://www.edrdg.org/edrdg/licence.html',
  },
  {
    name: 'KANJIDIC2 (EDRDG)',
    what: 'Dữ liệu Kanji · Kanji data',
    license: 'CC BY-SA',
    url: 'https://www.edrdg.org/edrdg/licence.html',
  },
  {
    name: 'Google Cloud Text-to-Speech',
    what: 'Giọng đọc mẫu Chirp 3: HD · Model voices',
    license: 'Google Cloud',
    url: 'https://cloud.google.com/text-to-speech',
  },
];

/** Giới thiệu và ghi nguồn dữ liệu theo giấy phép (CC BY / CC BY-SA bắt buộc ghi nguồn). */
export default function Credits() {
  const { L } = useT();
  return (
    <StudyScreen>
      <AppBar title={L('credits')} onBack={() => router.back()} />
      <Card>
        <T v="headline">Bundoori</T>
        <T v="body">
          Học tiếng Nhật qua câu mẫu, miễn phí, có quảng cáo. Câu Nhập môn và N5, nghĩa tiếng Việt, giải thích ngữ pháp
          và văn mẫu do Bundoori biên soạn.
        </T>
        <T v="caption" muted>
          Learn Japanese through sentences. Free, ad-supported.
        </T>
      </Card>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {SOURCES.map((s, i) => (
          <ListItem
            key={s.name}
            title={`${s.name} · ${s.license}`}
            subtitle={s.what}
            onPress={() => void Linking.openURL(s.url)}
            chevron
            divider={i < SOURCES.length - 1}
          />
        ))}
      </Card>
    </StudyScreen>
  );
}
