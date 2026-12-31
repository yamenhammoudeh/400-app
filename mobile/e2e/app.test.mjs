// End-to-end test of the web build against a local Supabase stack.
// Run with: npm run test:e2e   (builds the web app, serves it, drives Chromium)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const BASE = process.env.E2E_URL ?? 'http://localhost:8090';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';
const SHOTS = process.env.E2E_SHOTS;
const stamp = Date.now().toString(36);

let browser, host, fan, code;

async function phone() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}

const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const team = (page, n) => page.locator(`[aria-label^="Team ${n}:"]`);

async function enterRound(page, bids, made) {
  for (const bid of bids) await button(page, `Bid ${bid}`).click();
  await button(page, 'Next: results').click();
  for (let i = 0; i < 4; i++) await button(page, made[i] ? 'Made' : 'Missed').nth(i).click();
  await page.getByRole('button', { name: /^Save (round|& finish)$/ }).click();
}

async function latestCode(email) {
  for (let i = 0; i < 30; i++) {
    const { messages } = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const found = msg.Text.match(/\b(\d{6})\b/);
      if (found) return found[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No code email for ${email}`);
}

before(async () => {
  browser = await chromium.launch();
  host = await phone();
  fan = await phone();
});

after(async () => {
  for (const page of [host, fan]) assert.deepEqual(page.errors, [], 'no uncaught errors in the page');
  await browser.close();
});

test('a new visitor starts a game as a guest in a few taps', async () => {
  await host.goto(BASE);
  await button(host, 'Start a game').click();
  await host.getByPlaceholder('Your name').fill('Yamen');
  await button(host, 'Start playing').click();

  // Lands on the new game form with themselves in seat 1
  await host.getByText('Partners sit across').waitFor();
  await host.getByText('Yamen', { exact: true }).waitFor();
  await host.getByPlaceholder('Seat 2: name or @username').fill('Omar');
  await host.getByPlaceholder('Seat 3: name or @username').fill('Sara');
  await host.getByPlaceholder('Seat 4: name or @username').fill('Lina');
  await host.getByPlaceholder(/Name this game/).fill('Friday night');
  await shot(host, '01-new-game');
  await button(host, 'Start game').click();

  await host.waitForURL(/\/game\/[A-Z2-9]{6}$/);
  code = host.url().split('/').pop();
  await host.getByText('What did everyone bid?').waitFor();
  await shot(host, '02-game-empty');
});

test('entering bids and results updates the scoreboard', async () => {
  await enterRound(host, [5, 5, 5, 5], [true, true, false, false]);
  await team(host, 1).and(host.locator('[aria-label*="Yamen 5"]')).waitFor();
  assert.match(await team(host, 1).getAttribute('aria-label'), /Yamen 5, Sara -5/);
  assert.match(await team(host, 2).getAttribute('aria-label'), /Omar 5, Lina -5/);
  await host.getByText('Round 1 saved').waitFor();
});

test('anyone with the link watches live without an account', async () => {
  await fan.goto(`${BASE}/game/${code}`);
  await fan.getByText('You are watching').waitFor();
  assert.match(await team(fan, 1).getAttribute('aria-label'), /Yamen 5, Sara -5/);

  // A round saved on the host's phone shows up on the watcher's screen by itself
  await enterRound(host, [41, 2, 3, 2], [true, true, true, true]);
  await fan.locator('[aria-label^="Team 1:"][aria-label*="Yamen 46"]').waitFor({ timeout: 10_000 });
  assert.match(await team(fan, 1).getAttribute('aria-label'), /Yamen 46, Sara -2/);
  await shot(fan, '03-watcher-live');
});

test('the winning round ends the game, and undo reopens it', async () => {
  // Yamen is past 41 but Sara is negative: no winner yet
  await host.getByText('What did everyone bid?').waitFor();
  await enterRound(host, [2, 2, 3, 2], [true, false, true, false]);
  await host.getByText('Team blue wins').waitFor();
  await fan.getByText('Team blue wins').waitFor({ timeout: 10_000 });
  await shot(host, '04-winner');

  await button(host, 'Undo round 3').click();
  await button(host, 'Undo').click();
  await host.getByText('What did everyone bid?').waitFor();
  assert.equal(await host.getByText('Team blue wins').count(), 0);

  await enterRound(host, [2, 2, 3, 2], [true, false, true, false]);
  await host.getByText('Team blue wins').waitFor();
});

test('a watcher joins in: likes, comments and claims their seat', async () => {
  await button(fan, 'Like').click();
  await fan.getByPlaceholder('Your name').fill('Omar');
  await button(fan, 'Start playing').click();
  await fan.getByText('Team blue wins').waitFor();

  await button(fan, 'Like').click();
  await fan.getByRole('button', { name: 'Unlike' }).waitFor();

  await fan.getByPlaceholder('Write a comment…').fill('Rematch tomorrow!');
  await button(fan, 'Send comment').click();
  await fan.getByText('Rematch tomorrow!').waitFor();
  await host.getByText('Rematch tomorrow!').waitFor({ timeout: 10_000 });

  await button(fan, 'I’m Omar').click();
  await fan.getByText('Seat claimed').waitFor();
  await shot(fan, '05-fan-joined');
});

test('the host saves their profile with an email code and picks a username', async () => {
  const email = `yamen-${stamp}@example.com`;
  await host.goto(`${BASE}/profile`);
  await host.getByText('Save your profile').first().waitFor();
  await button(host, 'Save').click();
  await host.getByPlaceholder('you@example.com').fill(email);
  await button(host, 'Send code').click();
  await host.getByPlaceholder('123456').fill(await latestCode(email));
  await button(host, 'Save profile').click();
  await host.getByText('Profile saved').waitFor();

  await host.goto(`${BASE}/edit-profile`);
  const username = host.getByRole('textbox').nth(1);
  await username.fill(`yamen_${stamp}`);
  await host.getByRole('textbox').nth(2).fill('Oslo');
  await shot(host, '06a-edit-profile');
  await button(host, 'Save').click();
  await host.getByText('Profile updated').waitFor();
  await host.goto(`${BASE}/profile`);
  await host.getByText(`@yamen_${stamp} · Oslo`).waitFor();
  assert.equal(await host.getByText('Save your profile').count(), 0);
  // The finished game counts in the stats
  await host.locator('text=Wins').first().waitFor();
  await shot(host, '06-profile');
});

test('following someone fills your feed and notifies them', async () => {
  await fan.goto(`${BASE}/u/yamen_${stamp}`);
  await button(fan, 'Follow').click();
  await button(fan, 'Following').waitFor();

  await fan.goto(`${BASE}/feed`);
  await fan.getByText('Friday night', { exact: false }).first().waitFor({ timeout: 10_000 });
  await shot(fan, '07-feed');

  await host.goto(`${BASE}/notifications`);
  await host.getByText('Omar started following you').waitFor();
  await host.getByText(/Omar commented: “Rematch tomorrow!”/).waitFor();
  await host.getByText(/Omar liked Friday night/).waitFor();
  await host.getByText(/Omar took seat 2 in Friday night/).waitFor();
  await shot(host, '08-notifications');
});

test('players show up on the leaderboard and can be searched', async () => {
  await fan.goto(`${BASE}/players`);
  await fan.getByPlaceholder('Search by name or @username').fill(`yamen_${stamp}`);
  await fan.getByText(`@yamen_${stamp} · Oslo`).waitFor();
  await fan.getByText('Leaderboard').waitFor();
  await shot(fan, '09-players');
});

test('an unknown game code explains what happened', async () => {
  await fan.goto(`${BASE}/game/ZZZZZZ`);
  await fan.getByText('Game not found').waitFor();
});
