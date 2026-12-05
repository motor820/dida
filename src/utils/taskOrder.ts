import type { Task } from '../types/task.ts';

/** Pending tasks sort by due date and completed tasks sort by most recent completion. */
export function sortTasksByDate(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.completed) return (b.completed_at ?? b.updated_at) - (a.completed_at ?? a.updated_at);
    const firstDate = a.due_date ?? -Infinity;
    const secondDate = b.due_date ?? -Infinity;
    if (firstDate !== secondDate) return firstDate < secondDate ? -1 : 1;
    return a.order - b.order || a.created_at - b.created_at || a.id.localeCompare(b.id);
  });
}
