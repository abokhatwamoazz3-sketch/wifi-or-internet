/**
 * The only file that uses the network. It times small requests to a few
 * well-known servers and one download, then hands plain numbers to the engine.
 * Nothing about you is sent: these are the same tiny checks phones use to see
 * whether they are online.
 */
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';
import type { Connection, Place, Probe, Run, SiteCheck } from '../engine/diagnose';
export { hostFrom } from '../engine/host';

/** Servers that answer instantly with an empty reply, made for connectivity checks. */
export const SERVERS = [
  { name: 'Google', url: 'https://www.google.com/generate_204' },
  { name: 'Cloudflare', url: 'https://cp.cloudflare.com/generate_204' },
  { name: 'Apple', url: 'https://captive.apple.com/hotspot-detect.html' },
];

/** Cloudflare's public speed test file; the size is chosen by us. */
export const DOWNLOAD_URL = (bytes: number) => `https://speed.cloudflare.com/__down?bytes=${bytes}`;

const TRIES = 5;
const TIMEOUT_MS = 4000;

const now = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());

/** Time until the server starts answering, or null if it failed or took too long. */
export async function timeRequest(url: string, timeoutMs = TIMEOUT_MS): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const sep = url.includes('?') ? '&' : '?';
  const start = now();
  try {
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
    const ms = now() - start;
    return res.status < 500 ? ms : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function probe(name: string, url: string): Promise<Probe> {
  const timesMs: (number | null)[] = [];
  for (let i = 0; i < TRIES; i++) timesMs.push(await timeRequest(url));
  return { name, timesMs };
}

/** Downloads a few megabytes and returns megabits per second. */
export async function downloadMbps(bytes = 8_000_000): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const start = now();
  try {
    const res = await fetch(DOWNLOAD_URL(bytes), { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    const body = await res.arrayBuffer();
    const seconds = (now() - start) / 1000;
    return seconds > 0 ? (body.byteLength * 8) / 1_000_000 / seconds : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function connection(): Promise<Connection> {
  try {
    const s = await getNetworkStateAsync();
    if (!s.isConnected) return 'none';
    if (s.type === NetworkStateType.WIFI) return 'wifi';
    if (s.type === NetworkStateType.CELLULAR) return 'cellular';
    return 'other';
  } catch {
    return 'other';
  }
}

export async function runTest(place: Place, onStep: (step: string) => void): Promise<Run> {
  onStep('Checking the connection');
  const conn = await connection();
  if (conn === 'none') return { place, connection: conn, probes: [], downMbps: null };
  const probes: Probe[] = [];
  for (const s of SERVERS) {
    onStep(`Timing ${s.name}`);
    probes.push(await probe(s.name, s.url));
  }
  onStep('Measuring download speed');
  const downMbps = await downloadMbps();
  return { place, connection: conn, probes, downMbps };
}

export async function checkSite(host: string): Promise<SiteCheck> {
  const timesMs: (number | null)[] = [];
  for (let i = 0; i < 3; i++) timesMs.push(await timeRequest(`https://${host}/`, 8000));
  return { host, timesMs };
}
