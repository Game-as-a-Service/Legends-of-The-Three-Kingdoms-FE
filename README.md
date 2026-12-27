# Nuxt 3 Minimal Starter

Look at the [Nuxt 3 documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install the dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm run dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm run build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm run preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Card effect tooltips

Keep the mouse stationary over a card for one second to show its Traditional
Chinese effect summary. Moving the mouse immediately dismisses it, including
movement within the same card; remaining still for another one second shows it
again. Leaving, clicking, playing/discarding, hiding a modal, or shutting down the
scene also clears the hint. Tooltips do not intercept clicks or reveal anonymous
opponent hand cards. Hand cards, equipment, judgment cards, and known cards in
selection dialogs share the same behavior.

See the [standard-edition card effect table and rule sources](docs/card-effects.md).
These summaries describe the rules; they do not change backend card resolution.

Skill buttons also show their effect after one stationary second. Hover over a
general's name on the game board to see all of that general's skills, including
passive and lord skills. Both use the same tooltip lifecycle as cards, and retain
their original click behavior. Summaries cover all 27 generals in the current
roster: the 25 standard generals and the original Wind-pack Huang Zhong / Wei Yan.
They do not grant skills, change lord-skill eligibility, or alter skill resolution.

## Game sound control

The “音效” switch at the top of the page is available in both the lobby and the
game (including demo mode). Sound starts off when no preference has been saved.
Click the switch, or focus it and press Space/Enter, to enable or disable game
sound effects. Turning sound off immediately stops any playing effects.
The selection is saved in localStorage under `three-kingdoms.audioMuted` and restored
after page mount, including after reloading. Scene replacements retain the setting.
If browser storage is unavailable, the switch still works for the current page;
storage failures are logged as warnings.

After all players choose their generals, entering the game (`InitialEndEvent`)
plays `gameStart.mp3` once if sound is enabled. Duplicate start events do not
replay it; enabling sound afterward does not replay it either.

All six “過河拆橋” cards share the existing `dismantle` sound effect.
Cards without a corresponding sound asset remain silent.

Sound assets use English camelCase filenames matching the card `audio` key:

| Card | Sound file |
| --- | --- |
| 決鬥 | `duel.mp3` |
| 雌雄雙股劍 | `yinYangSwords.mp3` |
| 青龍偃月刀 | `greenDragonCrescentBlade.mp3` |
| 樂不思蜀 | `contentment.mp3` |
| 無懈可擊 | `ward.mp3` |
| 閃電 | `lightning.mp3` |
| 順手牽羊 | `snatch.mp3` |
| 丈八蛇矛 | `serpentSpear.mp3` |
| 桃園結義 | `peachGardenOath.mp3` |
| 五穀豐登 | `bountifulHarvest.mp3` |
| 借刀殺人 | `borrowedSword.mp3` |
| 貫石斧 | `stonePiercingAxe.mp3` |
| 大宛 | `dayuan.mp3` |
| 爪黃飛電 | `yellowFlyingLightning.mp3` |
| 的盧 | `hexMark.mp3` |

All copies of these cards are mapped to their corresponding sound.

## Kong Cheng target selection

Zhuge Liang with no hand cards cannot be selected as a Kill or Duel target,
including converted Kills, equipment effects, Borrowed Sword, Ji Jiang, and Liu Li.
Target eligibility refreshes after player updates and before target clicks, so
receiving a hand card restores selection without reselecting the played card.
Already-selected targets can still be removed after Kong Cheng activates; other
selected targets and the played card are preserved. Confirmation rechecks immunity
before submitting a request.

## Qian Xun target selection

Lu Xun cannot be selected as a Snatch or Contentment target. His seat is dimmed
when selecting targets for either card, including Contentment converted through
Guo Se from hand cards or equipment. Target clicks and submission recheck Qian Xun;
other cards such as Dismantle and Duel remain unaffected.

## Pending interaction regression tests

Run the focused interaction tests with Node.js 18 or newer and the installed dependencies:

```bash
npm run test:interaction
```

These tests exercise the real `MainPlayer` and `Game` implementations with rendering
and API mocks. They cover response success/failure, retry, duplicate submissions,
WebSocket/HTTP ordering, nested selection cancellation, and event receiver routing.
They do not replace browser or multiplayer end-to-end tests.

Equipment and Jian Xiong responses retain their event context while the request is
pending and only clear it after success. Failure is logged and shown in a dialog;
returning to the original question lets the player retry or choose another option.
A newer WebSocket question takes precedence over an older HTTP response.

The six equipment/Jian Xiong response endpoints have a 15-second Axios timeout.
After HTTP success, cleanup is rechecked against the latest event batch and round
snapshot, including when WebSocket arrives before HTTP. Other pending questions,
unknown `Ask*` events, and forced discard requests still prevent cleanup.
Failures of superseded requests are logged and shown as a non-blocking notification
without replacing the newer question.

A failed request is not proof that the backend has discarded the question:
timeouts may happen after an action was applied, and 4xx responses may indicate
an invalid choice while the question is still pending. The frontend therefore
does not clear the question merely to dismiss an error. A server-provided pending
interaction identifier/resynchronization endpoint is needed for reliable recovery
when the HTTP result and WebSocket updates are both lost.

Follow-up scope: mount selection, Hu Jia responses, and handlers in
[askSkillEffectEvent.ts](./src/events/askSkillEffectEvent.ts) still use their existing
submission flows. Migrating all of those interactions to this response lifecycle
is a separate task; this patch only standardizes the six equipment/Jian Xiong
endpoints.
