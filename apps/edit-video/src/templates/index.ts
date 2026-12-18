/**
 * Kho template của app edit video (phần C). Giao diện chỉ import từ file này.
 *
 * Mở app không tốn gì: dữ liệu mẫu tay chỉ đọc khi gọi lần đầu, mẫu sinh tính ra theo mã. Gọi warmTemplateIndex()
 * sau khi màn đầu hiện (InteractionManager.runAfterInteractions) để tìm kiếm và lọc nhanh. Xem CONTRACT-templates.md.
 */
export type { TemplateCard, TemplateDef, TemplateSlot, TemplateText } from './types';
export type { Aspect } from './library';
export { ASPECTS, ASPECT_NAMES, FONTS } from './library';
export { MOODS, THEMES } from './styles';
export { getTemplate, handTemplates, templateCard, templateCount } from './catalog';
export { GEN_COUNT, GEN_VERSION, generatorStats } from './generator';
export {
  isTemplateIndexReady,
  listTemplates,
  parseQuery,
  suggestForMedia,
  themeCounts,
  warmTemplateIndex,
  type TemplatePage,
  type TemplateQuery,
} from './search';
export {
  applyTemplate,
  clipLengthMs,
  restyleProject,
  TemplateApplyError,
  type ApplyOptions,
  type MediaRef,
} from './apply';
export { MUSIC, type MusicTrack } from './library';
export {
  previewSpec,
  previewEnterOf,
  PREVIEW_MAX_SCENES,
  type PreviewEnter,
  type PreviewScene,
  type PreviewSpec,
  type PreviewTextAnim,
} from './preview';
export { trendingIds, trendingThemes, weekIndex } from './trending';
