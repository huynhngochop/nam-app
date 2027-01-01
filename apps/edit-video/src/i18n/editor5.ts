/** Chữ giao diện đợt 5: sao chép / dán, keyframe, file gốc bị xoá, chụm phóng timeline. */
export const editor5 = {
  clipboard: {
    copy: 'Sao chép',
    paste: 'Dán',
    pasteWhat: (what: string) => `Dán ${what}`,
    pasteStyle: 'Dán kiểu',
    copied: (what: string) => `Đã chép ${what}. Bấm Dán ở chỗ khác, kể cả dự án khác.`,
    pasted: (what: string) => `Đã dán ${what}`,
    styled: 'Đã dán kiểu',
    emptyVideo: 'Thêm video hoặc ảnh trước rồi mới dán chữ, nhãn dán hay lớp',
  },
  keyframe: {
    title: 'Keyframe',
    hint: 'Đặt đầu phát ở chỗ cần, bấm Thêm điểm rồi đổi phóng, vị trí, góc xoay. Giữa hai điểm, đoạn tự chuyển mượt.',
    add: 'Thêm điểm',
    remove: 'Xoá điểm này',
    clear: 'Xoá hết điểm',
    toggleOn: 'Thêm keyframe ở đầu phát',
    toggleOff: 'Xoá keyframe ở đầu phát',
    count: (n: number) => (n ? `${n} điểm` : 'Chưa có điểm nào'),
    at: (sec: string) => `Điểm ${sec} giây`,
    zoom: 'Phóng',
    x: 'Ngang',
    y: 'Dọc',
    rotate: 'Xoay',
    added: 'Đã thêm keyframe',
    removed: 'Đã xoá keyframe',
  },
  missing: {
    banner: (n: number) =>
      n === 1 ? 'Một file gốc đã bị xoá hoặc chuyển đi' : `${n} file gốc đã bị xoá hoặc chuyển đi`,
    replace: 'Thay file',
    dropLayers: 'Bỏ lớp mất file',
    exportBlocked: 'Còn đoạn mất file gốc. Thay file trước khi xuất.',
    clipMissing: 'Đoạn này mất file gốc',
  },
};
