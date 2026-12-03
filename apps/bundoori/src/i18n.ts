/**
 * Ngôn ngữ giao diện: Tiếng Việt, English hoặc Song ngữ (đặc tả mục Ngôn ngữ giao diện).
 *
 * Song ngữ:
 * - chỗ hẹp (tab, chip, nhãn nhỏ) → tiếng Anh, chạm để xem tiếng Việt (`label`);
 * - nút và link → đủ cả hai "Bắt đầu học · Start learning" (`action`);
 * - tiêu đề, đoạn chữ → tiếng Anh, dòng tiếng Việt nhỏ bên dưới (`text` trả về cả hai);
 * - nghĩa của câu và từ → tiếng Việt trước, tiếng Anh sau (`meaning`).
 */
export type Lang = 'vi' | 'en' | 'bi';
export type Pair = { vi: string; en: string };

export const STR = {
  // tab
  tabToday: { vi: 'Hôm nay', en: 'Today' },
  tabLearn: { vi: 'Học', en: 'Learn' },
  tabReview: { vi: 'Ôn tập', en: 'Review' },
  tabPhrases: { vi: 'Văn mẫu', en: 'Phrases' },
  tabMe: { vi: 'Tôi', en: 'Me' },
  // hôm nay
  greetMorning: { vi: 'Chào buổi sáng!', en: 'Good morning!' },
  greetDay: { vi: 'Chào bạn!', en: 'Hello!' },
  greetEvening: { vi: 'Chào buổi tối!', en: 'Good evening!' },
  days: { vi: 'ngày', en: 'days' },
  streakHint: { vi: 'ngày học liên tiếp', en: 'day streak' },
  sentenceOfDay: { vi: 'Câu hôm nay', en: 'Sentence of the day' },
  learnThis: { vi: 'Học câu này', en: 'Learn this sentence' },
  todayPlan: { vi: 'Kế hoạch hôm nay', en: "Today's plan" },
  newSentences: { vi: 'câu mẫu mới', en: 'new sentences' },
  dueReviews: { vi: 'câu đến hạn ôn', en: 'reviews due' },
  readAloud: { vi: 'Đọc to 3 phút', en: 'Read aloud · 3 min' },
  readAloudSub: { vi: 'Đọc lại các câu đã học', en: 'Re-read sentences you learned' },
  start: { vi: 'Bắt đầu', en: 'Start' },
  done: { vi: 'Xong', en: 'Done' },
  pausedNew: {
    vi: 'Nhiều câu đến hạn: hôm nay ôn trước, chưa thêm câu mới.',
    en: 'Many reviews due: review first, no new sentences today.',
  },
  allDone: { vi: 'Hôm nay đã xong. Hẹn mai nhé!', en: 'All done for today. See you tomorrow!' },
  // học
  levelLocked: { vi: 'Mở khi thuộc 70% câu cấp trước', en: 'Unlocks at 70% of the previous level' },
  comingSoon: { vi: 'Đang soạn nội dung', en: 'Content in progress' },
  alphabet: { vi: 'Chữ cái', en: 'Kana' },
  vocab: { vi: 'Từ vựng', en: 'Vocabulary' },
  grammar: { vi: 'Ngữ pháp', en: 'Grammar' },
  lessons: { vi: 'Bài học theo câu mẫu', en: 'Sentence lessons' },
  lesson: { vi: 'Bài', en: 'Unit' },
  learned: { vi: 'đã thuộc', en: 'learned' },
  sentencesWord: { vi: 'câu', en: 'sentences' },
  // câu mẫu
  furigana: { vi: 'Furigana', en: 'Furigana' },
  romaji: { vi: 'Romaji', en: 'Romaji' },
  meaningToggle: { vi: 'Nghĩa', en: 'Meaning' },
  listen: { vi: 'Nghe', en: 'Listen' },
  slow: { vi: 'Chậm', en: 'Slow' },
  readAlong: { vi: 'Đọc theo', en: 'Read along' },
  next: { vi: 'Tiếp', en: 'Next' },
  wordsInSentence: { vi: 'Từ trong câu', en: 'Words in this sentence' },
  seeGrammar: { vi: 'Xem ngữ pháp', en: 'See grammar' },
  noAudio: {
    vi: 'Giọng đọc mẫu đang được chuẩn bị cho câu này.',
    en: 'The model voice for this sentence is being prepared.',
  },
  // luyện nhớ 4 bước
  recallTitle: { vi: 'Luyện nhớ câu', en: 'Sentence recall' },
  step1: { vi: 'Đọc theo', en: 'Read along' },
  step2: { vi: 'Điền câu', en: 'Fill in' },
  step3: { vi: 'Nói lại', en: 'Say it' },
  step4: { vi: 'Chấm điểm', en: 'Score' },
  guide1: { vi: 'Nghe 3 lần, đọc to theo giọng mẫu', en: 'Listen 3 times and read aloud along' },
  guide2: { vi: 'Một phần câu đã ẩn: đọc cả câu', en: 'Part of the sentence is hidden: read it all' },
  guide3: { vi: 'Chỉ còn nghĩa: tự nói cả câu tiếng Nhật', en: 'Only the meaning is left: say the whole sentence' },
  guide4: { vi: 'Bạn nhớ câu này đến mức nào?', en: 'How well do you remember it?' },
  hidden: { vi: 'Câu tiếng Nhật đã ẩn', en: 'Japanese hidden' },
  record: { vi: 'Ghi âm', en: 'Record' },
  stop: { vi: 'Dừng', en: 'Stop' },
  playMine: { vi: 'Nghe giọng mình', en: 'Play my voice' },
  reveal: { vi: 'Xem đáp án', en: 'Show answer' },
  gradeAgain: { vi: 'Quên', en: 'Again' },
  gradeHard: { vi: 'Khó', en: 'Hard' },
  gradeGood: { vi: 'Nhớ', en: 'Good' },
  gradeEasy: { vi: 'Dễ', en: 'Easy' },
  inSession: { vi: 'trong buổi', en: 'this session' },
  dayUnit: { vi: 'ngày', en: 'd' },
  nothingDue: {
    vi: 'Chưa có câu nào cần ôn. Học câu mới ở tab Học nhé.',
    en: 'Nothing to review. Learn new sentences in Learn.',
  },
  sessionDone: { vi: 'Xong lượt ôn!', en: 'Session complete!' },
  micDenied: {
    vi: 'Chưa có quyền micro: bạn vẫn học được, chỉ không ghi âm.',
    en: 'No microphone permission: you can still learn, just without recording.',
  },
  // văn mẫu
  daily: { vi: 'Hằng ngày', en: 'Daily' },
  work: { vi: 'Công việc', en: 'Work' },
  playAll: { vi: 'Nghe cả bài', en: 'Play all' },
  practiceThis: { vi: 'Luyện đọc thuộc', en: 'Practice by heart' },
  // tôi
  settings: { vi: 'Cài đặt', en: 'Settings' },
  uiLanguage: { vi: 'Ngôn ngữ giao diện', en: 'Interface language' },
  level: { vi: 'Trình độ', en: 'Level' },
  dailyGoal: { vi: 'Mục tiêu mỗi ngày', en: 'Daily goal' },
  sentencesPerDay: { vi: 'câu/ngày', en: 'sentences/day' },
  theme: { vi: 'Giao diện sáng tối', en: 'Theme' },
  credits: { vi: 'Giới thiệu và nguồn dữ liệu', en: 'About and data sources' },
  stats: { vi: 'Thống kê', en: 'Stats' },
  // onboarding
  welcome: {
    vi: 'Học tiếng Nhật qua câu, mỗi ngày một ít',
    en: 'Learn Japanese through sentences, a little every day',
  },
  beginner: { vi: 'Mới bắt đầu', en: 'Beginner' },
  startLearning: { vi: 'Bắt đầu học', en: 'Start learning' },
  reportError: { vi: 'Báo lỗi câu này', en: 'Report a problem' },
  reported: { vi: 'Đã ghi nhận, cảm ơn bạn!', en: 'Thanks for the report!' },
  notFound: { vi: 'Không tìm thấy nội dung này.', en: "This item wasn't found." },
  back: { vi: 'Quay lại', en: 'Back' },
} satisfies Record<string, Pair>;
export type Key = keyof typeof STR;

/** Chỗ hẹp. Song ngữ → tiếng Anh (giao diện cho chạm để xem tiếng Việt). */
export const label = (lang: Lang, k: Key) => (lang === 'vi' ? STR[k].vi : STR[k].en);
/** Nút, link. Song ngữ → đủ cả hai. */
export const action = (lang: Lang, k: Key) =>
  lang === 'vi' ? STR[k].vi : lang === 'en' ? STR[k].en : `${STR[k].vi} · ${STR[k].en}`;
/** Tiêu đề, đoạn chữ: dòng chính + dòng phụ (chỉ có ở song ngữ). */
export const text = (lang: Lang, k: Key): { main: string; sub?: string } =>
  lang === 'vi' ? { main: STR[k].vi } : lang === 'en' ? { main: STR[k].en } : { main: STR[k].en, sub: STR[k].vi };
/** Nghĩa câu, từ: tiếng Việt trước. */
export const meaning = (lang: Lang, p: Pair): { main: string; sub?: string } =>
  lang === 'vi' ? { main: p.vi } : lang === 'en' ? { main: p.en } : { main: p.vi, sub: p.en };
/** Chuỗi tự do theo ngôn ngữ (cho tên bài, tên cấp…), song ngữ dùng như `label`. */
export const pick = (lang: Lang, p: Pair) => (lang === 'vi' ? p.vi : p.en);
