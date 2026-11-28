import type { ErrorResponse, FlairResponse, InitResponse, ShotResponse } from '../../shared/api';

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as Partial<ErrorResponse>).message ?? `Request failed (${res.status})`;
    throw Object.assign(new Error(msg), { status: res.status });
  }
  return data as T;
}

export const loadInit = () => call<InitResponse>('/api/init');
export const fireShot = (angle: number) => call<ShotResponse>('/api/shot', { angle });
export const wearFlair = () => call<FlairResponse>('/api/flair', {});
