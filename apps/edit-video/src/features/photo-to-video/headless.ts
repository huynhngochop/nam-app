// Phần thuần của "Video từ ảnh": không nhập React Native, chạy được trong tác vụ nền hoặc test Node.
export {
  buildPhotoVideo,
  MAX_PHOTOS,
  MAX_TOTAL_MS,
  PhotoVideoError,
  type MusicInput,
  type PhotoInput,
  type PhotoVideoOptions,
} from './buildPhotoVideo';
export { OUTPUT_SIZE, smartCrop, decodeMaxPx, type FitMode, type FocusPoint, type PhotoAspect } from './geometry';
export { MOTION_KINDS, type MotionKind, type MotionStyle } from './motion';
export { planTiming, type TimingOption } from './timing';
export { CALM_TRANSITIONS, ENERGETIC_TRANSITIONS, type TransitionMood, type TransitionStyle } from './transitions';
export { toPickedPhotos, movePhoto, sortByTaken, parseExifDate, type PickedPhoto, type PickerAsset } from './photoList';
// Kiểu dự án là của phần engine; nhập thẳng từ '../../engine/types'.
export type { Project } from '../../engine/types';
