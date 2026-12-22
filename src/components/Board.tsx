'use client';

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import type { Task } from '../domain/types';
import { TaskCard } from './TaskCard';

export interface Column {
  id: string;
  label: string;
}

interface Props {
  columns: Column[];
  tasks: Task[];
  columnOf: (t: Task) => string;
  onMove: (taskId: string, columnId: string) => void;
  /** 접근성 안내용 이름 (예: "상태", "요일") */
  name: string;
  /** 열의 최소 너비(px). 요일 보기처럼 열이 많으면 작게. */
  minColumnWidth?: number;
}

/**
 * 방향키 한 번에 옆 칸(열)으로 이동한다. 기본값은 25px 씩 움직여서 열을 건너가기 어렵다.
 * 좌우는 옆 열, 위아래는 같은 열 안에서 조금씩.
 */
const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const { collisionRect, droppableContainers } = context;
  if (!collisionRect) return undefined;
  if (event.code !== 'ArrowRight' && event.code !== 'ArrowLeft') {
    const dy = { ArrowDown: 25, ArrowUp: -25 }[event.code];
    return dy === undefined ? undefined : { ...currentCoordinates, y: currentCoordinates.y + dy };
  }
  event.preventDefault();
  const centerX = collisionRect.left + collisionRect.width / 2;
  const columns = droppableContainers
    .getEnabled()
    .map((c) => c.rect.current)
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.left - b.left);
  const target =
    event.code === 'ArrowRight'
      ? columns.find((r) => r.left > centerX)
      : [...columns].reverse().find((r) => r.left + r.width < centerX);
  if (!target) return undefined;
  return {
    x: target.left + target.width / 2 - collisionRect.width / 2,
    y: target.top + 48,
  };
};

function ColumnView({ column, tasks }: { column: Column; tasks: Task[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section
      ref={setNodeRef}
      className={`column${isOver ? ' over' : ''}`}
      aria-label={column.label}
      data-testid={`column-${column.id}`}
    >
      <h3>
        {column.label} <span className="count">{tasks.length}</span>
      </h3>
      <ul>
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} />
        ))}
        {tasks.length === 0 && <li className="empty">비어 있음</li>}
      </ul>
    </section>
  );
}

export function Board({ columns, tasks, columnOf, onMove, name, minColumnWidth = 200 }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );
  const labelOf = (id: unknown) => columns.find((c) => c.id === id)?.label ?? '';
  const titleOf = (id: unknown) => tasks.find((t) => t.id === id)?.title ?? '';

  function onDragEnd(e: DragEndEvent) {
    if (!e.over) return;
    const task = tasks.find((t) => t.id === e.active.id);
    const target = String(e.over.id);
    if (task && columnOf(task) !== target) onMove(task.id, target);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: {
          draggable: `스페이스로 집고, 방향키로 ${name}을(를) 고른 뒤 스페이스로 내려놓습니다. Esc 로 취소합니다.`,
        },
        announcements: {
          onDragStart: ({ active }) => `${titleOf(active.id)}을(를) 집었습니다.`,
          onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)}: ${labelOf(over.id)} 위` : ''),
          onDragEnd: ({ active, over }) =>
            over ? `${titleOf(active.id)}을(를) ${labelOf(over.id)}에 놓았습니다.` : '옮기지 않았습니다.',
          onDragCancel: ({ active }) => `${titleOf(active.id)} 이동을 취소했습니다.`,
        },
      }}
    >
      <div className="board" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(${minColumnWidth}px, 1fr))` }}>
        {columns.map((c) => (
          <ColumnView key={c.id} column={c} tasks={tasks.filter((t) => columnOf(t) === c.id)} />
        ))}
      </div>
    </DndContext>
  );
}
