/**
 * Turns the page from what's on screen to what `update` shows: a cosmetic view transition, styled
 * in `styles.scss`. Escape or a tap skips it. Reduced motion, or a browser without view
 * transitions, cuts straight across.
 */
export async function turnPage(update: () => Promise<unknown>): Promise<void> {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (still || !document.startViewTransition) {
    await update();
    return;
  }
  const root = document.documentElement;
  root.classList.add('embarking');
  const turn = document.startViewTransition(async () => {
    await update();
  });
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  const skip = () => turn.skipTransition();
  document.addEventListener('pointerdown', skip, options);
  document.addEventListener('keydown', (e) => e.key === 'Escape' && skip(), options);
  const done = () => {
    listening.abort();
    root.classList.remove('embarking');
  };
  // A skipped transition rejects `ready`; that isn't an error.
  turn.ready.catch(() => {});
  void turn.finished.then(done, done);
  await turn.updateCallbackDone;
}
