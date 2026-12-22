import { z } from 'zod';
import { MAX_NOTE } from '../domain/types';

/** API 요청 본문 검증. 형식만 여기서 보고, 업무 규칙은 domain/planner.ts 가 본다. */

/** YYYY-MM-DD 이면서 실제로 있는 날짜 (2026-02-31 같은 값은 거부) */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, '날짜 형식은 YYYY-MM-DD 입니다.')
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, '없는 날짜입니다.');
const id = z.string().min(1).max(64);
const title = z.string().max(200);

export const weekStartParam = isoDate.refine((s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1;
}, '주 시작일은 월요일이어야 합니다.');

// PATCH 스키마에는 .default() 를 쓰지 않는다: Zod 4 는 partial 안의 기본값도 채워서,
// 제목만 보낸 PATCH 가 설명을 '' 로 지워 버린다.
const descriptionText = z.string().max(5000);
const description = descriptionText.default('');
const year = z.number().int().min(2000).max(2100);

export const threeYearGoalCreate = z.object({ id, title, description, startYear: year });
export const threeYearGoalPatch = z
  .object({ title, description: descriptionText, startYear: year })
  .partial()
  .strict();

export const yearGoalCreate = z.object({
  id,
  title,
  description,
  year,
  threeYearGoalId: id.nullable().optional(),
});
export const yearGoalPatch = z
  .object({ title, description: descriptionText, year, threeYearGoalId: id.nullable() })
  .partial()
  .strict();

export const weekGoalCreate = z.object({
  id,
  weekStart: weekStartParam,
  title,
  yearGoalId: id.nullable(),
});
export const weekGoalPatch = z.object({ title, yearGoalId: id.nullable() }).partial().strict();

export const weekNotePatch = z
  .object({ memo: z.string().max(MAX_NOTE), retrospective: z.string().max(MAX_NOTE) })
  .partial()
  .strict();

const status = z.enum(['todo', 'doing', 'done']);
const priority = z.enum(['high', 'medium', 'low']).nullable();
const day = z.literal([0, 1, 2, 3, 4, 5, 6]).nullable();

export const taskCreate = z.object({
  id,
  title,
  weekStart: weekStartParam,
  status: status.optional(),
  day: day.optional(),
  weekGoalId: id.nullable().optional(),
  priority: priority.optional(),
  dueDate: isoDate.nullable().optional(),
});
export const taskPatch = z
  .object({ title, status, day, weekGoalId: id.nullable(), priority, dueDate: isoDate.nullable(), weekStart: weekStartParam })
  .partial()
  .strict();

export const recurrenceCreate = z.object({
  id,
  title,
  days: z.array(z.number()).min(1).max(7),
  priority: z.enum(['high', 'medium', 'low']).nullable().default(null),
  startWeek: weekStartParam,
});

export const materializeBody = z.object({ weekStart: weekStartParam }).strict();

export const carryOverBody = z.object({ from: weekStartParam, to: weekStartParam }).strict();
