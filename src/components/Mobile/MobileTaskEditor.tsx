import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Flag, Plus, Trash2, X } from 'lucide-react';
import DatePicker from '../Common/DatePicker';
import { useCreateSubtaskSimple, useCreateTaskExtended, useDeleteTask, useSubtasks, useTask, useToggleTask, useUpdateTask } from '../../hooks/useTasks';
import { useLists } from '../../hooks/useLists';
import { List, Priority, Task } from '../../types';
import { formatTaskDateTime } from '../../utils/date';
import { repeatLabel } from '../../utils/recurrence';

type Fields = Pick<Task, 'title' | 'description' | 'list_id' | 'priority' | 'due_date' | 'repeat_rule'>;
type Schedule = Pick<Fields, 'due_date' | 'repeat_rule'>;
const priorities = ['无优先级', '低优先级', '中优先级', '高优先级'];

function SchedulePicker({ schedule, onChange }: { schedule: Schedule; onChange: (value: Schedule) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => { event.preventDefault(); setOpen(false); };
    window.addEventListener('dida-android-back', close);
    return () => window.removeEventListener('dida-android-back', close);
  }, [open]);
  return (
    <div>
      <button type="button" className="mobile-chip" onClick={() => setOpen(!open)} aria-expanded={open}>
        <CalendarDays size={16} />
        {schedule.due_date ? formatTaskDateTime(schedule.due_date) : '设日期'}
        {schedule.repeat_rule && ` · ${repeatLabel(schedule.repeat_rule, schedule.due_date ?? undefined)}`}
      </button>
      {open && (
        <div className="mobile-date-panel">
          <DatePicker
            selectedDate={schedule.due_date ?? undefined}
            repeat_rule={schedule.repeat_rule}
            showReminder={false}
            onCancel={() => setOpen(false)}
            onSelect={(date, _reminder, repeat) => {
              onChange({ due_date: date ?? null, repeat_rule: repeat ?? null });
              setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

function TaskFields({ fields, lists, onChange }: {
  fields: Fields;
  lists: List[];
  onChange: (patch: Partial<Fields>) => void;
}) {
  return (
    <div className="mobile-fields">
      <SchedulePicker schedule={fields} onChange={onChange} />
      <label className="mobile-chip">
        <Flag size={16} />
        <select aria-label="优先级" value={fields.priority} onChange={event => onChange({ priority: Number(event.target.value) })}>
          {priorities.map((label, value) => <option key={label} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="mobile-chip">
        <select aria-label="归属清单" value={fields.list_id} onChange={event => onChange({ list_id: event.target.value })}>
          {lists.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select>
      </label>
    </div>
  );
}

export function QuickAdd({ listId, dueDate, close }: { listId: string; dueDate: number | null; close: () => void }) {
  const { data: lists = [] } = useLists();
  const [fields, setFields] = useState<Fields>({
    title: '', description: '', list_id: listId, due_date: dueDate, repeat_rule: null, priority: Priority.None,
  });
  const titleInput = useRef<HTMLInputElement>(null);
  const create = useCreateTaskExtended();
  const change = (patch: Partial<Fields>) => setFields(previous => ({ ...previous, ...patch }));
  useEffect(() => { titleInput.current?.focus(); }, []);

  return (
    <form onSubmit={event => {
      event.preventDefault();
      const title = fields.title.trim();
      if (!title || create.isPending) return;
      create.mutate({
        title, listId: fields.list_id, dueDate: fields.due_date ?? undefined,
        repeat_rule: fields.repeat_rule ?? undefined, priority: fields.priority,
      }, { onSuccess: close });
    }}>
      <input ref={titleInput} className="mobile-input" aria-label="新任务标题" placeholder="准备做什么？"
        enterKeyHint="done" value={fields.title} onChange={event => change({ title: event.target.value })} required />
      <TaskFields fields={fields} lists={lists.filter(list => !list.is_smart || list.id === 'smart_inbox')} onChange={change} />
      <button className="mobile-primary w-full" disabled={!fields.title.trim() || create.isPending}>添加任务</button>
    </form>
  );
}

function Subtasks({ task, openTask }: { task: Task; openTask: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const { data: children = [] } = useSubtasks(task.id);
  const add = useCreateSubtaskSimple();
  const toggle = useToggleTask();
  return (
    <section className="mobile-subtasks">
      <h3>子任务</h3>
      {children.map(child => (
        <div className="mobile-child" key={child.id}>
          <button type="button" className="mobile-check" aria-label={child.completed ? '恢复子任务' : '完成子任务'}
            aria-pressed={child.completed} disabled={toggle.isPending} onClick={() => toggle.mutate(child.id)}>
            {child.completed && <Check size={16} />}
          </button>
          <button type="button" className={child.completed ? 'line-through' : ''} onClick={() => openTask(child.id)}>{child.title}</button>
        </div>
      ))}
      <form className="mobile-subtask-add" onSubmit={event => {
        event.preventDefault();
        if (!title.trim() || add.isPending) return;
        add.mutate({ title: title.trim(), parentId: task.id, listId: task.list_id }, { onSuccess: () => setTitle('') });
      }}>
        <input className="mobile-input" aria-label="新子任务标题" placeholder="添加子任务" value={title}
          onChange={event => setTitle(event.target.value)} />
        <button className="mobile-icon" aria-label="添加子任务" disabled={!title.trim() || add.isPending}><Plus size={20} /></button>
      </form>
    </section>
  );
}

export function TaskEditor({ id, close, openTask }: { id: string; close: () => void; openTask: (id: string) => void }) {
  const { data: task, isError } = useTask(id);
  const { data: lists = [] } = useLists();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const [patch, setPatch] = useState<Partial<Fields>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (isError || task?.is_deleted) return <p>这条任务已移除。</p>;
  if (!task) return <p>正在载入任务…</p>;
  const fields = { ...task, ...patch };
  const change = (edit: Partial<Fields>) => setPatch(previous => ({ ...previous, ...edit }));

  return (
    <>
      <form onSubmit={event => {
        event.preventDefault();
        if (!fields.title.trim() || update.isPending) return;
        update.mutate({ ...fields, title: fields.title.trim() }, { onSuccess: () => setPatch({}) });
      }}>
        <input className="mobile-input mobile-title-input" aria-label="任务标题" value={fields.title}
          onChange={event => change({ title: event.target.value })} required />
        <textarea className="mobile-input" aria-label="任务描述" placeholder="添加描述" rows={3} value={fields.description}
          onChange={event => change({ description: event.target.value })} />
        <TaskFields fields={fields} lists={lists.filter(list => !list.is_smart || list.id === 'smart_inbox')} onChange={change} />
        <button className="mobile-primary" disabled={!Object.keys(patch).length || !fields.title.trim() || update.isPending}>保存任务</button>
      </form>
      <Subtasks task={task} openTask={openTask} />
      <div className="mobile-delete">
        {confirmDelete ? <>
          <span>删除这条任务？</span>
          <button type="button" onClick={() => setConfirmDelete(false)} aria-label="取消删除"><X size={18} /></button>
          <button type="button" className="mobile-danger" disabled={remove.isPending}
            onClick={() => remove.mutate(task.id, { onSuccess: close })}>确认删除</button>
        </> : <button type="button" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> 删除任务</button>}
      </div>
    </>
  );
}
