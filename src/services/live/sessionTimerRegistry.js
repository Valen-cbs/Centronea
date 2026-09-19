export class SessionTimerRegistry {
  constructor(canRun = () => true) {
    this.canRun = canRun;
    this.timers = new Set();
  }

  schedule(callback, delay) {
    if (!this.canRun()) return null;
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (this.canRun()) callback();
    }, delay);
    this.timers.add(id);
    return id;
  }

  cancel(id) {
    if (id === null || id === undefined) return;
    clearTimeout(id);
    this.timers.delete(id);
  }

  clear() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
  }
}
