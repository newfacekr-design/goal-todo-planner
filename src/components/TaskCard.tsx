'use client';

import { useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { chainOf } from '../domain/planner';
import { DAY_LABEL, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../domain/types';
import type { Status, Task } from '../domain/types';
import { usePlanner } from '../store/usePlanner';
import { TaskForm } from './TaskForm';

interface Props {
  task: Task;
  draggable?: boolean;
}

export function TaskCard({ task, draggable = true }: Props) {
  const state = usePlanner();
  const [editing, setEditing] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled: !draggable,
  });
  const { weekGoal, yearGoal, threeYearGoal } = chainOf(state, task);
  const weekGoals = state.weekGoals.filter((g) => g.weekStart === task.weekStart);

  if (editing) {
    return (
      <li className="task-card editing">
        <TaskForm
          weekGoals={weekGoals}
          initial={task}
          submitLabel="저장"
          onCancel={() => setEditing(false)}
          onSubmit={(v) => {
            const err = state.updateTask(task.id, v);
            if (!err) setEditing(false);
            return err;
          }}
        />
      </li>
    );
  }

  return (
    <li
      ref={setNodeRef}
      className={`task-card status-${task.status}${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform) }}
      data-testid="task-card"
      aria-label={task.title}
    >
      <div className="task-top">
        {draggable && (
          <button
            ref={setActivatorNodeRef}
            className="handle"
            aria-label={`${task.title} 끌어서 옮기기`}
            {...attributes}
            {...listeners}
          >
            ⠿
          </button>
        )}
        <span className="task-title">{task.title}</span>
        {task.recurrenceId && <span className="badge recurring">반복</span>}
        {task.priority && <span className={`badge priority-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>}
      </div>
      <div className="task-meta">
        {task.day !== null && <span>{DAY_LABEL[task.day]}요일</span>}
        {task.dueDate && <span>마감 {task.dueDate}</span>}
      </div>
      {weekGoal && (
        <div className="chain" title="할 일 → 주간 목표 → 1년 목표 → 3년 목표">
          {weekGoal.title}
          {yearGoal && <> › {yearGoal.title}</>}
          {threeYearGoal && <> › {threeYearGoal.title}</>}
        </div>
      )}
      <div className="task-actions">
        <select
          aria-label={`${task.title} 상태`}
          value={task.status}
          onChange={(e) => state.moveTask(task.id, e.target.value as Status)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button className="quiet" onClick={() => setEditing(true)}>
          수정
        </button>
        <button
          className="quiet danger"
          onClick={() => {
            if (window.confirm(`"${task.title}"을(를) 삭제할까요?`)) state.deleteTask(task.id);
          }}
        >
          삭제
        </button>
      </div>
    </li>
  );
}
