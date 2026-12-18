# R85 controls on R124 — isolated test branch
Base: Render's R124 commit `e653bd530c7bfae3e79855ea49748450001e7b4c`.
Design source: R85 V3 Calm, PR #17 (`51a80f14`). That PR is unchanged.

- Floating joystick starts under the finger anywhere on the left half of the gameplay canvas, outside other controls.
- A short canvas tap uses R124's existing collision-aware route, showing a small destination ring with no route line on the gameplay canvas. The full map's own controls and preview stay intact.
- Six skill slots retain R124's real skills, MP badges, cooldown and server validation. Joystick, skills and basic attack separately track their owning touches and clear input on cancellation, focus loss, page hide or back-forward cache restore.
- R124 Dash, bag, weapons, assets, server, database and deployment configuration are unchanged. This is not a wholesale merge of R85.

## Reproduce
From the repository root (Node 22.5+; tests use a disposable local SQLite file):

```sh
npm ci --prefix server
npm install --no-save --no-package-lock --prefix /tmp/hl-r85-browser playwright@1.56.1
export NODE_PATH=/tmp/hl-r85-browser/node_modules
node "$NODE_PATH/playwright/cli.js" install chromium webkit
MOBILE_BROWSER=chromium node tools/r85-r124-controls-test.js
MOBILE_BROWSER=webkit node tools/r85-r124-controls-test.js
node tools/attack-timing-test.js
node tools/mp-test.js
```

Chromium's mobile viewport exercises multi-touch via its input API; WebKit's iPhone viewport exercises taps, skill MP and tap navigation. Neither is a real device. Before any merge or deployment, verify actual Android and iPhone (including phone lock/return, simultaneous controls and two test accounts), and review separately from the live data and service. Do not deploy or point these tests at production.

## Real-device lab

See [Thai setup and acceptance checklist](R124-REAL-PHONE-LAB-TH.md). Use disposable accounts on a trusted local Wi-Fi network only.
