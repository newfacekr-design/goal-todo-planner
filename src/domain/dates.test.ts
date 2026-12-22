import { describe, expect, it } from 'vitest';
import { addWeeks, dateOfDay, dayOf, weekStartOf } from './dates';

describe('주 경계 (월요일 시작, 로컬 시간)', () => {
  it('일요일 23:59 는 그 주에 속한다', () => {
    expect(weekStartOf(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-21');
  });
  it('월요일 00:00 은 새 주다', () => {
    expect(weekStartOf(new Date(2026, 11, 28, 0, 0))).toBe('2026-12-28');
  });
  it('연도를 넘어가는 주', () => {
    expect(weekStartOf(new Date(2027, 0, 1))).toBe('2026-12-28');
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04');
    expect(addWeeks('2027-01-04', -1)).toBe('2026-12-28');
  });
  it('요일 번호', () => {
    expect(dayOf(new Date(2026, 11, 21))).toBe(0);
    expect(dayOf(new Date(2026, 11, 27))).toBe(6);
    expect(dateOfDay('2026-12-28', 6)).toBe('2027-01-03');
  });
});
