# Contributing to Wi-Fi or Internet?

Thanks for helping. The goal: **a plain, correct answer to "why is it slow?"**, with the numbers behind it and steps anyone can follow.

## Rules

1. `src/engine/` stays pure: no network or device calls. A test enforces this. Only `src/net/measure.ts` uses the network.
2. Every rule in `diagnose()` needs a test in `tests/diagnose.test.ts`.
3. Steps must be things a person can do at home, in plain words.
4. Never send anything about the person. Tests only time requests.

## Running things

```bash
npm install
npm test
npm run typecheck
npm start
```

Real-world cases are the most useful contribution: run the tests, note the numbers and what the real cause turned out to be, and open a "Wrong answer" issue.
