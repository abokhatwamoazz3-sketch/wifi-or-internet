/**
 * Wi-Fi or Internet? engine: turns timings into a plain answer about where a
 * slow connection comes from. Pure functions; the measuring is in src/net.
 *
 * The idea: one test alone cannot tell Wi-Fi from the provider. Comparing
 * tests can. Fast next to the router but slow here means Wi-Fi reach. Slow on
 * Wi-Fi but fine on mobile data means the home connection. Fine everywhere
 * except one website means that website.
 */
import type { Place, Quality, Run, RunSummary, SiteCheck, Verdict } from './types.ts';

export type * from './types.ts';

export const LIMITS = {
  /** Middle response time above this feels slow when browsing. */
  slowLatencyMs: 150,
  /** Times jumping more than this make video calls and games stutter. */
  unstableJitterMs: 60,
  /** More than this share of failed tries is unstable. */
  unstableLoss: 0.1,
  /** Below this download speed, video and big pages struggle. */
  slowDownMbps: 5,
};

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Average jump between one try and the next, per server: a simple, robust jitter. */
export function jitter(probes: { timesMs: (number | null)[] }[]): number | null {
  const jumps: number[] = [];
  for (const p of probes) {
    const ok = p.timesMs.filter((t): t is number => t !== null);
    for (let i = 1; i < ok.length; i++) jumps.push(Math.abs(ok[i] - ok[i - 1]));
  }
  return jumps.length ? jumps.reduce((a, b) => a + b, 0) / jumps.length : null;
}

export function summarize(run: Run): RunSummary {
  const all = run.probes.flatMap((p) => p.timesMs);
  const ok = all.filter((t): t is number => t !== null);
  const loss = all.length ? (all.length - ok.length) / all.length : 1;
  const latencyMs = median(ok);
  const jitterMs = jitter(run.probes);
  let quality: Quality;
  if (run.connection === 'none') quality = 'offline';
  else if (ok.length === 0) quality = 'down';
  else if (loss > LIMITS.unstableLoss || (jitterMs ?? 0) > LIMITS.unstableJitterMs) quality = 'unstable';
  else if ((latencyMs ?? 0) > LIMITS.slowLatencyMs || (run.downMbps !== null && run.downMbps < LIMITS.slowDownMbps)) quality = 'slow';
  else quality = 'good';
  return { place: run.place, connection: run.connection, quality, latencyMs, jitterMs, loss, downMbps: run.downMbps };
}

const bad = (q: Quality | undefined) => q === 'slow' || q === 'unstable' || q === 'down';
const fine = (q: Quality | undefined) => q === 'good';

export function siteQuality(site: SiteCheck): Quality {
  const ok = site.timesMs.filter((t): t is number => t !== null);
  if (ok.length === 0) return 'down';
  const m = median(ok) ?? 0;
  if (ok.length < site.timesMs.length) return 'unstable';
  return m > LIMITS.slowLatencyMs * 3 ? 'slow' : 'good';
}

export function diagnose(runs: Run[], site?: SiteCheck): Verdict {
  const by = (p: Place) => {
    const r = runs.filter((x) => x.place === p).at(-1);
    return r ? summarize(r) : undefined;
  };
  const here = by('here');
  const router = by('router');
  const mobile = by('mobile');
  const first = here ?? router ?? mobile;

  if (!first) {
    return { culprit: 'unknown', headline: 'Run a test first', because: 'There is nothing to compare yet.', steps: [], nextTest: 'here' };
  }

  if (first.quality === 'offline') {
    return {
      culprit: 'not-connected',
      headline: 'Your phone is not connected',
      because: 'The phone has no Wi-Fi or mobile data connection right now.',
      steps: ['Check that Wi-Fi or mobile data is turned on and airplane mode is off.', 'Pick your Wi-Fi network again in Settings.'],
      nextTest: null,
    };
  }

  // A website problem: everything else works.
  if (site) {
    const sq = siteQuality(site);
    if (bad(sq) && fine(first.quality)) {
      return {
        culprit: 'website',
        headline: `The problem is ${site.host}, not your connection`,
        because: `Other big websites answer quickly, but ${site.host} is ${sq === 'down' ? 'not answering' : 'slow or patchy'}.`,
        steps: [`Wait a while and try ${site.host} again; it may be down for everyone.`, 'Check the website\'s or app\'s status page or social media for outage news.'],
        nextTest: null,
      };
    }
  }

  // Phones sometimes report an unknown connection type; a test here or at the router is treated as Wi-Fi unless it was on mobile data.
  const onWifi = (r?: RunSummary) => !!r && r.connection !== 'cellular';
  const wifiRun = [here, router].find(onWifi);

  if (wifiRun?.quality === 'down') {
    const mobileOk = fine(mobile?.quality) || mobile?.quality === 'slow';
    return {
      culprit: 'provider',
      headline: 'Wi-Fi is connected, but the internet is not reaching it',
      because: mobileOk
        ? 'No server answered over Wi-Fi, but mobile data works, so the phone is fine and the problem is the router or the internet line.'
        : 'Your phone is on Wi-Fi, but no server on the internet answered.',
      steps: [
        'Restart the router: unplug it for 30 seconds, plug it back in, and wait 2 minutes.',
        'If the router\'s internet light is red or off, call your internet provider; there may be an outage.',
      ],
      nextTest: mobile ? null : 'mobile',
    };
  }

  if (here && router && onWifi(here) && onWifi(router)) {
    if (bad(here.quality) && fine(router.quality)) {
      return {
        culprit: 'wifi-reach',
        headline: 'Your Wi-Fi does not reach this spot well',
        because: `Next to the router it is fast${router.latencyMs ? ` (${Math.round(router.latencyMs)} ms)` : ''}, but here it is ${describe(here)}. The internet line is fine; the signal is weak here.`,
        steps: [
          'Move the router higher and more central, away from walls, mirrors and the microwave.',
          'If your router has a 5 GHz and a 2.4 GHz network, use 2.4 GHz far from the router; it reaches further.',
          'A mesh system or Wi-Fi extender can cover far rooms.',
        ],
        nextTest: null,
      };
    }
    if (bad(here.quality) && bad(router.quality)) {
      return {
        culprit: 'provider',
        headline: 'Your internet connection is slow, even next to the router',
        because: `It is ${describe(router)} even right next to the router, so the Wi-Fi signal is not the reason.`,
        steps: [
          'Restart the router, then test again.',
          'Pause big downloads, updates and video streams on other devices in the home.',
          'If it stays slow, call your provider with these numbers, or ask about a faster plan.',
        ],
        nextTest: mobile ? null : 'mobile',
      };
    }
  }

  if (wifiRun && mobile && mobile.connection === 'cellular') {
    if (bad(wifiRun.quality) && fine(mobile.quality)) {
      return {
        culprit: 'wifi',
        headline: 'The problem is your home Wi-Fi or internet line',
        because: `On mobile data the phone is fast, but on Wi-Fi it is ${describe(wifiRun)}. Your phone is fine.`,
        steps: [
          'Restart the router.',
          'Test again next to the router to see if it is the Wi-Fi signal or the line itself.',
        ],
        nextTest: router ? null : 'router',
      };
    }
    if (bad(wifiRun.quality) && bad(mobile.quality)) {
      return {
        culprit: 'phone-or-site',
        headline: 'It is slow on Wi-Fi and mobile data alike',
        because: 'When both connections are slow, the cause is more often the phone or the service you are using than the network.',
        steps: ['Restart your phone.', 'Close apps that might be downloading in the background, like backups or app updates.', 'Check that your phone has free storage.'],
        nextTest: null,
      };
    }
  }

  if (fine(first.quality)) {
    return {
      culprit: 'nothing',
      headline: 'Your connection looks fine right now',
      because: `Servers answer in about ${Math.round(first.latencyMs ?? 0)} ms${first.downMbps !== null ? ` and downloads run at about ${Math.round(first.downMbps)} Mbps` : ''}.`,
      steps: ['If one app or website is slow, type its address in "Check a website" to test it.', 'If it was slow earlier, test again when it happens.'],
      nextTest: null,
    };
  }

  return {
    culprit: 'unknown',
    headline: `Your connection is ${first.quality === 'unstable' ? 'unstable' : 'slow'} here`,
    because: `It is ${describe(first)}. One more test will show whether it is the Wi-Fi signal or the internet line.`,
    steps: onWifi(first)
      ? ['Stand next to your router and run "Test next to the router".', 'Or turn Wi-Fi off and run "Test on mobile data".']
      : ['Connect to Wi-Fi and test again to compare.'],
    nextTest: onWifi(first) ? 'router' : null,
  };
}

/** "slow (420 ms, 3 Mbps)" */
export function describe(s: RunSummary): string {
  const parts: string[] = [];
  if (s.latencyMs !== null) parts.push(`${Math.round(s.latencyMs)} ms`);
  if (s.downMbps !== null) parts.push(`${s.downMbps < 10 ? s.downMbps.toFixed(1) : Math.round(s.downMbps)} Mbps`);
  if (s.loss > 0) parts.push(`${Math.round(s.loss * 100)}% failed tries`);
  const word = s.quality === 'unstable' ? 'unstable' : s.quality === 'down' ? 'not reaching the internet' : s.quality === 'slow' ? 'slow' : 'fast';
  return parts.length ? `${word} (${parts.join(', ')})` : word;
}
