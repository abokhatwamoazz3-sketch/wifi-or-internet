# Wi-Fi or Internet?

Is it your Wi-Fi, your internet line, your phone, or one website? Compare quick tests and get a plain answer. For Android and iPhone.

One test alone cannot tell these apart. Comparing tests can:

- **Slow here, fast next to the router:** your Wi-Fi does not reach this spot. The line is fine.
- **Slow even next to the router:** your internet line or router. Restart it, then call your provider with the numbers.
- **Slow on Wi-Fi, fast on mobile data:** your home connection, not your phone.
- **Slow on both:** more often the phone or the service you are using.
- **Everything fast except one website:** that website.
- **On Wi-Fi but nothing answers:** the router or the provider, with what to try first.

Each answer comes with the numbers behind it (response time, download speed, failed tries) and steps in order.

> Status: version 0.1. The diagnosis logic is covered by automated tests, and the app builds for Android and iOS. It has not had many runs on real phones yet. If it blamed the wrong thing, please [tell us](../../issues/new/choose).

## Try it on your phone

**Android, no computer needed:** open the [Preview build](../../releases/tag/preview) on your phone, download the `.apk` file and open it. Android asks you to allow installs from your browser or Files app the first time. The file is rebuilt by GitHub every time the code changes.

**Android or iPhone, with a computer:**


1. Install **Expo Go** from Google Play or the App Store.
2. On a computer with [Node.js](https://nodejs.org) 22.18 or newer:
   ```bash
   git clone https://github.com/abokhatwamoazz3-sketch/wifi-or-internet.git
   cd wifi-or-internet
   npm install
   npm start
   ```
3. Scan the QR code: with the Expo Go app on Android, or with the Camera app on iPhone.
4. Tap **Start** next to "Test here", then follow the suggested next test.

## What each test does

| Step | What it measures |
|---|---|
| Connection | Wi-Fi, mobile data or none, from the phone |
| Response time | 5 tries each to Google, Cloudflare and Apple's "am I online" addresses, which answer with an empty reply |
| Download speed | One 8 MB download from Cloudflare's public speed test |
| Website check | 3 tries to the website you type |

These requests reach Google, Cloudflare, Apple and the website you type. Like any website visit, they see your internet address. Nothing else is sent, and the app has no account, tracking or server.

Thresholds: response time over 150 ms is slow, jumps over 60 ms or more than 10% failed tries is unstable, download under 5 Mbps is slow. They are in `LIMITS` in [src/engine/diagnose.ts](src/engine/diagnose.ts).

## Install it as a real app

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android   # an .apk you can install directly
npx eas-cli@latest build --profile production --platform ios     # needs an Apple Developer account
```

## How it works

```
App.tsx                  app entry
src/engine/diagnose.ts   turns test results into an answer
src/engine/host.ts       reads a website from what you type
src/net/measure.ts       the only file that uses the network
src/ui/                  the screen, button and design tokens
tests/                   the tests
```

## Run the tests

```bash
npm test
npm run typecheck
npm run bundle
```

## Limits

- It cannot see your Wi-Fi signal strength (phones don't share it with apps on iPhone), so it compares places instead.
- A web browser blocks some of the tests; use the phone app.
- One test is a snapshot. If the problem comes and goes, test when it happens.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md).

## License

MIT. See [LICENSE](LICENSE).
