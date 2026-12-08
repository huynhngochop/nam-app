// App trẻ em không có quảng cáo: không gắn phần native của thư viện quảng cáo dù nó có sẵn trong monorepo
// (các app khác dùng). Nhờ vậy APK nhẹ hơn và không có quyền AD_ID (chính sách Google Play Families).
module.exports = {
  dependencies: {
    'react-native-google-mobile-ads': { platforms: { android: null, ios: null } },
  },
};
