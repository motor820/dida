export const android = import.meta.env.VITE_DIDA_ANDROID === '1';

let portReady: Promise<MessagePort> | undefined;
let sequence = 0;
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

if (android) {
  portReady = new Promise<MessagePort>(resolve => {
    const connect = (event: MessageEvent) => {
      // Android sends the transferred port only to the bundled page's origin.
      if (event.data !== 'dida-android' || event.ports.length !== 1) return;
      window.removeEventListener('message', connect);
      const port = event.ports[0];
      port.onmessage = ({ data }: MessageEvent<string>) => {
        const response = JSON.parse(data) as { id: number; result?: unknown; error?: string };
        const caller = pending.get(response.id);
        if (!caller) return;
        pending.delete(response.id);
        if (response.error) caller.reject(new Error(response.error));
        else caller.resolve(response.result);
      };
      resolve(port);
    };
    window.addEventListener('message', connect);
  });
}

export async function androidCall<T>(operation: string, params?: object): Promise<T> {
  if (!portReady) throw new Error('Android 同步桥不可用');
  const port = await portReady;
  const id = sequence++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: value => resolve(value as T), reject });
    try {
      port.postMessage(JSON.stringify({ id, operation, params }));
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}

export const loadAndroidListSelection = () => androidCall<string | null>('loadListSelection');
export const saveAndroidListSelection = (listId: string) => androidCall<void>('saveListSelection', { listId });
