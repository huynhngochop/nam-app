import { useMemo } from 'react';
import { dateKey } from '@nam/core';
import { router } from 'expo-router';
import { conditionById, DEFAULT_CONDITION } from './data/conditions';
import { programOf } from './lib/program';
import { HIGH_PAIN, safetyFresh, useKL } from './store';

/** Bệnh đang theo, lộ trình và giai đoạn hiện tại. */
export function useCurrent() {
  const id = useKL((s) => s.conditionId);
  const stage = useKL((s) => s.stage);
  return useMemo(() => {
    const condition = conditionById(id) ?? conditionById(DEFAULT_CONDITION)!;
    const program = programOf(condition);
    const st = Math.min(stage, program.length - 1);
    return { condition, program, stageIndex: st, stage: program[st] };
  }, [id, stage]);
}

/** Số bài đã xong hôm nay cho bệnh đang theo. */
export function useDoneToday(conditionId: string) {
  return useKL((s) => {
    const day = dateKey(new Date());
    return s.sessions
      .filter((x) => x.day === day && x.conditionId === conditionId)
      .reduce((m, x) => Math.max(m, x.done), 0);
  });
}

/**
 * Vào tập một bệnh: chưa qua kiểm tra an toàn (hoặc đã quá 7 ngày) thì sang màn an toàn trước.
 * Bệnh cần bác sĩ đồng ý: màn an toàn hỏi thêm xác nhận.
 */
export function startTraining(conditionId: string) {
  const s = useKL.getState();
  s.choose(conditionId);
  if (!safetyFresh(s.safetyOk[conditionId])) router.push({ pathname: '/safety/[id]', params: { id: conditionId } });
  else router.push({ pathname: '/session/[id]', params: { id: conditionId } });
}

/** Hôm nay đau nhiều (≥ 7): buổi tập chỉ dùng bài nhẹ của giai đoạn 1. */
export function useHighPainToday() {
  return useKL((s) => (s.painLogs.find((p) => p.day === dateKey(new Date()))?.level ?? 0) >= HIGH_PAIN);
}
