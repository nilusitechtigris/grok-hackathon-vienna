// Narration for the film: each beat's clip from /voice/<beat>.mp3 starts with the beat,
// and the director waits for it before the next beat speaks. A missing file is skipped.
const FILES = { title: [], close: ['close-you.m4a'] };

export function createVoice(base = '/voice/') {
  const playing = new Map();
  let current = Promise.resolve();
  let run = 0;
  let now = null; // the clip that is playing
  const warm = [];

  const playOne = (file) =>
    new Promise((resolve) => {
      const audio = new Audio(base + file);
      now = audio;
      let watchdog;
      const done = () => {
        clearTimeout(watchdog);
        playing.delete(audio);
        if (now === audio) now = null;
        resolve();
      };
      audio.addEventListener('ended', done, { once: true });
      audio.addEventListener('error', done, { once: true });
      // 'ended' sometimes never fires, and every later clip waits behind this one, so give up shortly after it should have finished.
      audio.addEventListener('loadedmetadata', () => {
        watchdog = setTimeout(done, (Number.isFinite(audio.duration) ? audio.duration : 15) * 1000 + 2000);
      }, { once: true });
      playing.set(audio, done);
      audio.play().catch(done);
    });

  return {
    // Milliseconds into the clip that is playing, or -1 when none is: captions and cards follow this, not a timer.
    clock() {
      return now && !now.paused ? now.currentTime * 1000 : -1;
    },
    // Fetches the clips before they are needed, so a line starts with its beat.
    preload(beatIds) {
      for (const id of beatIds) for (const file of FILES[id] ?? [`${id}.mp3`]) {
        const a = new Audio();
        a.preload = 'auto';
        a.src = base + file;
        warm.push(a);
      }
    },
    say(beatId) {
      const mine = run;
      const files = FILES[beatId] ?? [`${beatId}.mp3`];
      current = files.reduce((chain, file) => chain.then(() => (mine === run ? playOne(file) : undefined)), current);
      return current;
    },
    wait(maxMs = 15000) {
      return Promise.race([current, new Promise((resolve) => setTimeout(resolve, maxMs))]);
    },
    pause() {
      for (const audio of playing.keys()) audio.pause();
    },
    resume() {
      for (const audio of playing.keys()) audio.play().catch(() => {});
    },
    stop() {
      run++;
      for (const [audio, done] of [...playing]) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        done();
      }
      current = Promise.resolve();
    },
  };
}
