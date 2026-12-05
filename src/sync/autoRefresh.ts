export const localDay = () => new Date().toDateString();

export function startAutoRefresh(native: boolean, sync: () => void, onDayChange: (day: string) => void) {
  let day = localDay();
  let suspended = false;
  const refreshDay = () => {
    const currentDay = localDay();
    if (currentDay !== day) {
      day = currentDay;
      onDayChange(day);
    }
  };
  const poll = () => {
    if (suspended) return;
    refreshDay();
    if (native || document.visibilityState === 'visible') sync();
  };
  const resume = () => {
    if (suspended) return;
    refreshDay();
    sync();
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') resume();
  };
  const onAndroidPause = () => { suspended = true; };
  const onAndroidResume = () => { suspended = false; resume(); };
  const timer = window.setInterval(poll, 15000);
  window.addEventListener('focus', resume);
  window.addEventListener('online', resume);
  window.addEventListener('dida-android-pause', onAndroidPause);
  window.addEventListener('dida-android-resume', onAndroidResume);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', resume);
    window.removeEventListener('online', resume);
    window.removeEventListener('dida-android-pause', onAndroidPause);
    window.removeEventListener('dida-android-resume', onAndroidResume);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
