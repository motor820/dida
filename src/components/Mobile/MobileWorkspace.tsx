import { useEffect, useState, useSyncExternalStore } from 'react';
import { CalendarDays, Check, CheckCircle2, ChevronRight, Folder, ListTodo, Menu, Plus, RefreshCw, Settings, X } from 'lucide-react';
import { useCreateList, useLists, useUpdateList } from '../../hooks/useLists';
import { useLocalDay } from '../../hooks/useLocalDay';
import { useTasks, useToggleTask } from '../../hooks/useTasks';
import { offline } from '../../sync/store';
import { loadAndroidListSelection, saveAndroidListSelection } from '../../sync/android';
import { useAlertStore } from '../../store/useAlertStore';
import { List, SmartListType, Task } from '../../types';
import { formatTaskDate, isOverdue } from '../../utils/date';
import { groupTasks, getSortedGroupNames } from '../../utils/taskGrouping';
import { sortTasksByDate } from '../../utils/taskOrder';
import { QuickAdd, TaskEditor } from './MobileTaskEditor';
import './mobile.css';

type Panel = { type: 'quick' | 'settings' | 'navigation' } | { type: 'task'; id: string } | { type: 'list'; list?: List };
const mainLists = new Set<string>([SmartListType.Today, SmartListType.Inbox, SmartListType.Week, SmartListType.All]);
const listIcons = { [SmartListType.Today]: CalendarDays, [SmartListType.Week]: CalendarDays, [SmartListType.All]: ListTodo };
const colors = ['#4468EC', '#07836B', '#AF5628', '#9E467A', '#6554AD', '#57677A'];

function ListEditor({ list, close }: { list?: List; close: () => void }) {
  const { data: lists = [] } = useLists();
  const [name, setName] = useState(list?.name ?? '');
  const [color, setColor] = useState(list?.color ?? colors[0]);
  const create = useCreateList();
  const update = useUpdateList();
  const busy = create.isPending || update.isPending;
  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (!name.trim() || busy) return;
      if (list) update.mutate({ ...list, name: name.trim(), color }, { onSuccess: close });
      else create.mutate({
        id: crypto.randomUUID(), name: name.trim(), color, icon: '📋', is_smart: false,
        order: Math.max(0, ...lists.map(item => item.order)) + 10, created_at: Math.floor(Date.now() / 1000),
      }, { onSuccess: close });
    }}>
      <input autoFocus className="mobile-input" placeholder="清单名称" aria-label="清单名称"
        value={name} onChange={event => setName(event.target.value)} required />
      <fieldset className="mobile-colors">
        <legend>清单颜色</legend>
        {colors.map((value, index) => <button type="button" key={value} aria-label={`颜色 ${index + 1}`}
          aria-pressed={value === color} style={{ backgroundColor: value }} onClick={() => setColor(value)}>
          {value === color && <Check size={18} />}
        </button>)}
      </fieldset>
      <button className="mobile-primary" disabled={busy || !name.trim()}>保存清单</button>
    </form>
  );
}

function MobileSettings() {
  const status = useSyncExternalStore(offline.subscribe, offline.getStatus);
  const [username, setUsername] = useState(status.username);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [logoutPrompt, setLogoutPrompt] = useState(false);
  const action = async (run: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await run(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };

  return (
    <div className="mobile-settings">
      <p>上次同步 {status.lastSync ? new Date(status.lastSync).toLocaleString() : '尚未同步'}</p>
      <p>待上传 {status.pending} 项</p>
      {status.error && <p role="status" className="mobile-offline">{status.error}</p>}
      <button type="button" className="mobile-primary" disabled={!status.username || status.syncing || busy} onClick={() => void offline.sync()}>
        {status.syncing ? '正在同步' : '立即同步'}
      </button>
      <form onSubmit={event => {
        event.preventDefault();
        void action(async () => { await offline.login(username, password); setPassword(''); });
      }}>
        <h3>{status.username ? '重新登录' : '登录同步'}</h3>
        <input className="mobile-input" aria-label="同步账号" placeholder="账号" autoComplete="username"
          value={username} onChange={event => setUsername(event.target.value)} required />
        <input className="mobile-input" type="password" aria-label="同步密码" placeholder="密码" autoComplete="current-password"
          value={password} onChange={event => setPassword(event.target.value)} required />
        <button className="mobile-primary" disabled={busy}>登录</button>
      </form>
      {status.username && (
        logoutPrompt
          ? <div className="mobile-delete">
            <span>退出将清除本机缓存。</span>
            <button type="button" onClick={() => setLogoutPrompt(false)}>取消</button>
            <button type="button" className="mobile-danger" disabled={busy || status.syncing || status.pending > 0}
              onClick={() => void action(() => offline.logout())}>确认退出</button>
          </div>
          : <button type="button" className="mobile-danger" disabled={status.pending > 0 || status.syncing}
            onClick={() => setLogoutPrompt(true)}>退出登录</button>
      )}
      {error && <p role="alert" className="mobile-offline">{error}</p>}
    </div>
  );
}

function sectionsFor(tasks: Task[], listId: string) {
  const roots = sortTasksByDate(tasks.filter(task => !task.parent_id));
  if (listId !== SmartListType.Today && listId !== SmartListType.Week) {
    return [
      { name: '', tasks: roots.filter(task => !task.completed) },
      { name: '已完成', tasks: roots.filter(task => task.completed) },
    ];
  }
  const groups = groupTasks(roots, listId === SmartListType.Today ? 'today' : 'week');
  return getSortedGroupNames(groups).map(name => ({ name, tasks: groups[name] }));
}

export default function MobileWorkspace() {
  useLocalDay();
  const [selection, setSelection] = useState<string | undefined>();
  const listId = selection ?? SmartListType.Today;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [taskStack, setTaskStack] = useState<string[]>([]);
  const { data: lists = [] } = useLists();
  const list = lists.find(item => item.id === listId);
  const { data: tasks = [], isPending } = useTasks(listId);
  const toggle = useToggleTask();
  const status = useSyncExternalStore(offline.subscribe, offline.getStatus);
  const listTitle = list?.name ?? '今天';
  const sections = sectionsFor(tasks, listId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  useEffect(() => {
    let active = true;
    void loadAndroidListSelection()
      .catch(() => null)
      .then(saved => { if (active) setSelection(saved ?? SmartListType.Today); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (selection && lists.length > 0 && !lists.some(item => item.id === selection)) {
      setSelection(SmartListType.Today);
      void saveAndroidListSelection(SmartListType.Today).catch(() => {});
    }
  }, [selection, lists]);

  const close = () => { setPanel(null); setTaskStack([]); };
  useEffect(() => {
    if (!panel) return;
    const back = (event: Event) => {
      if (event.defaultPrevented || document.querySelector('.mobile-date-panel')) return;
      event.preventDefault();
      const parentId = taskStack[taskStack.length - 1];
      if (parentId) {
        setPanel({ type: 'task', id: parentId });
        setTaskStack(taskStack.slice(0, -1));
      } else {
        close();
      }
    };
    window.addEventListener('dida-android-back', back);
    return () => window.removeEventListener('dida-android-back', back);
  }, [panel, taskStack]);

  const selectList = (id: string) => {
    setSelection(id);
    close();
    void saveAndroidListSelection(id).catch(cause => {
      useAlertStore.getState().showAlert({ title: '无法记住清单', message: String(cause), type: 'error' });
    });
  };
  const title = panel?.type === 'quick' ? '新任务'
    : panel?.type === 'task' ? '任务详情'
      : panel?.type === 'settings' ? '账号与同步'
        : panel?.type === 'list' ? panel.list ? '编辑清单' : '新建清单' : '清单';
  if (!selection) return <div className="mobile-app"><p className="mobile-empty">正在载入清单…</p></div>;
  return (
    <div className="mobile-app">
      <div className="mobile-home" inert={panel !== null}>
        <header className="mobile-header">
          <button type="button" className="mobile-icon" aria-label="打开清单" onClick={() => setPanel({ type: 'navigation' })}><Menu size={23} /></button>
          <h1>{listTitle}</h1>
          {list && !list.is_smart && <button className="mobile-icon" type="button" aria-label="编辑当前清单"
            onClick={() => setPanel({ type: 'list', list })}><Folder size={20} /></button>}
          <button type="button" className="mobile-icon" aria-label="账号与同步" onClick={() => setPanel({ type: 'settings' })}><Settings size={22} /></button>
        </header>
        {(status.error || status.pending > 0 || !status.username) && <button type="button" className="mobile-sync" onClick={() => setPanel({ type: 'settings' })}>
          <RefreshCw size={15} />
          {!status.username ? '离线使用' : status.error ? '同步暂不可用' : '等待同步'}
          {status.pending > 0 && ` · ${status.pending} 项待上传`}
        </button>}
        <main className="mobile-tasks" aria-label="任务列表">
          {sections.filter(section => section.tasks.length).map(section => (
            <section key={section.name} className="mobile-section">
              {section.name && <h2>{section.name}<span>{section.tasks.length}</span></h2>}
              {section.tasks.map(task => (
                <div className="mobile-row" key={task.id}>
                  <button type="button" className="mobile-check" aria-label={`${task.completed ? '恢复' : '完成'} ${task.title}`}
                    aria-pressed={task.completed} disabled={toggle.isPending} onClick={() => toggle.mutate(task.id)}>
                    {task.completed && <Check size={16} />}
                  </button>
                  <button type="button" className="mobile-row-content" onClick={() => setPanel({ type: 'task', id: task.id })}>
                    <span className={task.completed ? 'mobile-completed' : ''}>{task.title}</span>
                    {task.due_date && <small className={!task.completed && isOverdue(task.due_date) ? 'mobile-danger' : ''}>{formatTaskDate(task.due_date)}</small>}
                  </button>
                  {task.priority > 0 && <span role="img" aria-label={['', '低优先级', '中优先级', '高优先级'][task.priority]}
                    className={`mobile-priority priority-${task.priority}`} />}
                </div>
              ))}
            </section>
          ))}
          {!sections.some(section => section.tasks.length) && <div className="mobile-empty">
            <CheckCircle2 size={34} />
            <p>{isPending ? '正在载入任务…' : '这个清单还没有任务'}</p>
          </div>}
        </main>
        <button type="button" className="mobile-add" aria-label="快速添加任务" onClick={() => setPanel({ type: 'quick' })}><Plus size={28} /></button>
      </div>

      {panel && <div className={`mobile-overlay ${panel.type === 'navigation' ? 'mobile-overlay-side' : ''}`} onClick={close}>
        <section className="mobile-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={event => event.stopPropagation()}>
          <header className="mobile-sheet-header">
            <h2>{title}</h2>
            <button type="button" className="mobile-icon" aria-label="关闭面板" onClick={close}><X size={22} /></button>
          </header>
          {panel.type === 'navigation' && <nav className="mobile-nav" aria-label="任务清单">
            {lists.filter(item => !item.is_smart || mainLists.has(item.id)).map(item => {
              const Icon = listIcons[item.id as keyof typeof listIcons] || Folder;
              return <button key={item.id} type="button" aria-current={item.id === listId ? 'page' : undefined} onClick={() => selectList(item.id)}>
                <Icon size={19} style={item.is_smart ? undefined : { color: item.color }} />
                <span>{item.name}</span><ChevronRight size={16} />
              </button>;
            })}
            <button type="button" className="mobile-new-list" onClick={() => setPanel({ type: 'list' })}><Plus size={19} /><span>新建清单</span></button>
          </nav>}
          {panel.type === 'quick' && <QuickAdd listId={list && !list.is_smart ? list.id : SmartListType.Inbox}
            dueDate={listId === SmartListType.Today ? Math.floor(today.getTime() / 1000) : null} close={close} />}
          {panel.type === 'task' && <TaskEditor key={panel.id} id={panel.id} close={close} openTask={id => {
            setTaskStack(previous => [...previous, panel.id]);
            setPanel({ type: 'task', id });
          }} />}
          {panel.type === 'list' && <ListEditor list={panel.list} close={close} />}
          {panel.type === 'settings' && <MobileSettings />}
        </section>
      </div>}
    </div>
  );
}
