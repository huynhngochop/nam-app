/**
 * Kho từ vựng dùng chung cho Pip English và Momo Nihongo (bản miễn phí mở hết), chia theo 4 lứa tuổi.
 * Mỗi chủ đề tối đa 30 từ để màn chủ đề vẽ nhanh. Cột màu dùng cho trò "Tìm trong tranh".
 */
import { VOCAB_A } from './vocab-a';
import { VOCAB_B } from './vocab-b';
import { VOCAB_C } from './vocab-c';
import { VOCAB_D } from './vocab-d';

export const VOCAB_TXT = [VOCAB_A, VOCAB_B, VOCAB_C, VOCAB_D].join('\n');
