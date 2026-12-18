/**
 * API JavaScript của giọng nói. Màn hình chỉ gọi qua file này.
 *
 * Android: module native `modules/speech` (whisper.cpp nhận giọng ra phụ đề từng chữ, mô hình ~57 MB tải khi dùng lần
 * đầu; TextToSpeech của máy đọc chữ ra .m4a). iOS, web, Expo Go: `speechAvailable = false`, hàm cần native ném
 * SpeechError mã 'UNAVAILABLE'. `buildCaptionOverlays` và CAPTION_STYLES chạy ở mọi nơi.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { createSpeechApi, type NativeSpeech } from './api';

export * from './types';
export { CAPTION_MODEL, formatMb } from './model';
export {
  CAPTION_ID_PREFIX,
  CAPTION_STYLES,
  DEFAULT_CAPTION_STYLE_ID,
  buildCaptionOverlays,
  captionPosition,
  findCaptionStyle,
  isCaptionOverlay,
  type BuildCaptionOptions,
  type CaptionStyle,
} from './styles';
export { maxCharsFor, splitLines } from './lines';
export { hasVietnameseVoice } from './voices';

const api = createSpeechApi(requireOptionalNativeModule<NativeSpeech>('Speech'));

export const speechAvailable = api.speechAvailable;
export const captionModelStatus = api.captionModelStatus;
export const downloadCaptionModel = api.downloadCaptionModel;
export const deleteCaptionModel = api.deleteCaptionModel;
export const transcribe = api.transcribe;
export const cancelSpeech = api.cancelSpeech;
export const ttsVoices = api.ttsVoices;
export const synthesize = api.synthesize;
