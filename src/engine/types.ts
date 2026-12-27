export type Place = 'here' | 'router' | 'mobile';
export type Connection = 'wifi' | 'cellular' | 'none' | 'other';

/** Timings for one well-known server, in milliseconds. A failed try is null. */
export interface Probe {
  name: string;
  timesMs: (number | null)[];
}

/** One test run: where it was done, how the phone was connected, and what it measured. */
export interface Run {
  place: Place;
  connection: Connection;
  probes: Probe[];
  /** Download speed in megabits per second, or null if the download failed. */
  downMbps: number | null;
}

/** A check of one website the person is having trouble with. */
export interface SiteCheck {
  host: string;
  timesMs: (number | null)[];
}

export type Quality = 'good' | 'slow' | 'unstable' | 'down' | 'offline';

export interface RunSummary {
  place: Place;
  connection: Connection;
  quality: Quality;
  /** Middle response time across all servers. */
  latencyMs: number | null;
  /** How much response times jump around. */
  jitterMs: number | null;
  /** Share of tries that failed, 0 to 1. */
  loss: number;
  downMbps: number | null;
}

export interface Verdict {
  /** Who or what is most likely at fault. */
  culprit: 'nothing' | 'wifi-reach' | 'wifi' | 'provider' | 'website' | 'phone-or-site' | 'not-connected' | 'unknown';
  headline: string;
  /** Why we think so, in one or two plain sentences. */
  because: string;
  /** What to try, in order. */
  steps: string[];
  /** A further test that would make the answer surer, if any. */
  nextTest: Place | null;
}
