const parentPid = Number(process.env.TISUKA_PARENT_PID || 0);

if (parentPid > 0 && parentPid !== process.pid) {
  const timer = setInterval(() => {
    try {
      process.kill(parentPid, 0);
    } catch (err) {
      if (err && err.code === 'ESRCH') {
        process.exit(0);
      }
    }
  }, 2500);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
