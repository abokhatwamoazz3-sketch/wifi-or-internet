import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, diagnose, jitter, median, siteQuality, summarize, type Place, type Run, type Connection } from '../src/engine/diagnose.ts';
import { hostFrom } from '../src/engine/host.ts';

/** A run where every server answers in about `ms`, with `fails` failed tries per server. */
function run(place: Place, ms: number | null, opts: { conn?: Connection; down?: number | null; fails?: number; wobble?: number } = {}): Run {
  const tries = 5;
  const probes = ['Google', 'Cloudflare', 'Apple'].map((name) => ({
    name,
    timesMs: Array.from({ length: tries }, (_, i) =>
      ms === null || i < (opts.fails ?? 0) ? null : ms + (i % 2 ? (opts.wobble ?? 0) : 0),
    ),
  }));
  return { place, connection: opts.conn ?? (place === 'mobile' ? 'cellular' : 'wifi'), probes, downMbps: opts.down === undefined ? 50 : opts.down };
}

test('median and jitter', () => {
  assert.equal(median([]), null);
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 10]), 2.5);
  assert.equal(jitter([{ timesMs: [10, 30, 10, null, 30] }]), 20);
  assert.equal(jitter([{ timesMs: [null, null] }]), null);
});

test('a run is good, slow, unstable, down or offline', () => {
  assert.equal(summarize(run('here', 40)).quality, 'good');
  assert.equal(summarize(run('here', 400)).quality, 'slow');
  assert.equal(summarize(run('here', 40, { down: 2 })).quality, 'slow');
  assert.equal(summarize(run('here', 40, { wobble: 200 })).quality, 'unstable');
  assert.equal(summarize(run('here', 40, { fails: 1 })).quality, 'unstable');
  assert.equal(summarize(run('here', null)).quality, 'down');
  assert.equal(summarize({ place: 'here', connection: 'none', probes: [], downMbps: null }).quality, 'offline');
});

test('nothing to compare yet', () => {
  assert.equal(diagnose([]).culprit, 'unknown');
  assert.equal(diagnose([]).nextTest, 'here');
});

test('not connected at all', () => {
  const v = diagnose([{ place: 'here', connection: 'none', probes: [], downMbps: null }]);
  assert.equal(v.culprit, 'not-connected');
});

test('one good test: nothing wrong right now', () => {
  const v = diagnose([run('here', 35, { down: 80 })]);
  assert.equal(v.culprit, 'nothing');
  assert.match(v.because, /35 ms/);
  assert.match(v.because, /80 Mbps/);
});

test('one slow test on Wi-Fi: asks for a test next to the router', () => {
  const v = diagnose([run('here', 500, { down: 2 })]);
  assert.equal(v.culprit, 'unknown');
  assert.equal(v.nextTest, 'router');
});

test('slow here, fast next to the router: the Wi-Fi does not reach', () => {
  const v = diagnose([run('here', 450, { down: 3 }), run('router', 30, { down: 90 })]);
  assert.equal(v.culprit, 'wifi-reach');
  assert.ok(v.steps.some((s) => s.includes('2.4 GHz')));
});

test('slow even next to the router: the internet line', () => {
  const v = diagnose([run('here', 450, { down: 3 }), run('router', 420, { down: 3 })]);
  assert.equal(v.culprit, 'provider');
  assert.equal(v.nextTest, 'mobile');
});

test('slow on Wi-Fi, fine on mobile data: the home connection, not the phone', () => {
  const v = diagnose([run('here', 500, { down: 2 }), run('mobile', 60, { down: 30 })]);
  assert.equal(v.culprit, 'wifi');
  assert.equal(v.nextTest, 'router');
});

test('slow on both Wi-Fi and mobile data: the phone or the service', () => {
  const v = diagnose([run('here', 500, { down: 2 }), run('mobile', 600, { down: 1 })]);
  assert.equal(v.culprit, 'phone-or-site');
});

test('Wi-Fi connected but no server answers: router or provider', () => {
  const v = diagnose([run('here', null, { down: null })]);
  assert.equal(v.culprit, 'provider');
  assert.ok(v.steps[0].startsWith('Restart the router'));
  const withMobile = diagnose([run('here', null, { down: null }), run('mobile', 70)]);
  assert.match(withMobile.because, /mobile data works/);
});

test('one website down while everything else is fine: the website', () => {
  const v = diagnose([run('here', 40)], { host: 'example.com', timesMs: [null, null, null] });
  assert.equal(v.culprit, 'website');
  assert.match(v.headline, /example\.com/);
});

test('a website that answers fine does not take the blame', () => {
  const v = diagnose([run('here', 40)], { host: 'example.com', timesMs: [120, 140, 130] });
  assert.equal(v.culprit, 'nothing');
});

test('site quality', () => {
  assert.equal(siteQuality({ host: 'a.com', timesMs: [100, 120, 110] }), 'good');
  assert.equal(siteQuality({ host: 'a.com', timesMs: [900, 1000, 950] }), 'slow');
  assert.equal(siteQuality({ host: 'a.com', timesMs: [100, null, 110] }), 'unstable');
  assert.equal(siteQuality({ host: 'a.com', timesMs: [null, null, null] }), 'down');
});

test('the latest run in each place counts', () => {
  const v = diagnose([run('here', 500, { down: 2 }), run('here', 30), ]);
  assert.equal(v.culprit, 'nothing');
});

test('describe gives plain numbers', () => {
  assert.equal(describe(summarize(run('here', 420, { down: 3.24 }))), 'slow (420 ms, 3.2 Mbps)');
  assert.equal(describe(summarize(run('here', 40, { down: 85.6, fails: 1 }))), 'unstable (40 ms, 86 Mbps, 20% failed tries)');
});

test('reads a website from what people type', () => {
  assert.equal(hostFrom('netflix.com'), 'netflix.com');
  assert.equal(hostFrom(' https://www.YouTube.com/watch?v=1 '), 'www.youtube.com');
  assert.equal(hostFrom('not a site'), null);
  assert.equal(hostFrom(''), null);
});

test('the engine never uses the network', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../src/engine/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/fetch\(|from ['"](expo|react-native)/.test(src), `${f} must stay pure`);
  }
});

test('an unknown connection type is compared like Wi-Fi, unless it is mobile data', () => {
  const v = diagnose([run('here', 450, { conn: 'other', down: 3 }), run('router', 30, { conn: 'other', down: 90 })]);
  assert.equal(v.culprit, 'wifi-reach');
  assert.equal(diagnose([run('here', 450, { conn: 'other', down: 3 })]).nextTest, 'router');
  assert.equal(diagnose([run('here', 450, { conn: 'cellular', down: 3 })]).nextTest, null);
});
