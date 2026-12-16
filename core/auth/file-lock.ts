import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const STALE_MS = 3 * 60_000;

/** Playwright workers are separate processes, so an in-memory lock is not enough. mkdir is atomic. */
export async function withFileLock<T>(file: string, action: () => Promise<T>, timeoutMs = 2 * 60_000): Promise<T> {
  const lock = `${file}.lock`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const age = Date.now() - (fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      if (age > STALE_MS) {
        fs.rmSync(lock, { recursive: true, force: true }); // left behind by a killed run
        continue;
      }
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${lock}`);
      await sleep(50);
    }
  }

  try {
    return await action();
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}
