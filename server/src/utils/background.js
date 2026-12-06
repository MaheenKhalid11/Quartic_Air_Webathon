import { waitUntil } from '@vercel/functions';

// Run work after the response is sent. On Vercel, waitUntil keeps the function alive until it finishes.
export function background(task) {
  const p = Promise.resolve().then(task).catch((err) => console.error('Background task failed:', err));
  if (process.env.VERCEL) waitUntil(p);
  return p;
}
