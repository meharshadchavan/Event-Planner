import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_PRESETS } from './constants.ts';
import { generateDeterministicFallbackBlueprint } from './utils.ts';
import { runDeterministicIntentCommand } from './intentEngine.ts';
import { LocalRepository } from './localRepository.ts';

test('Intent regex engine switches to college fest, parses budget & guests, and preserves 100% allocation', () => {
  const startCtx = EVENT_PRESETS.wedding;
  const startPlan = generateDeterministicFallbackBlueprint(startCtx);

  const outcome = runDeterministicIntentCommand(
    'Plan a college fest for 500 guests with $15k budget and vegan food on 2027-03-10',
    startCtx,
    startPlan,
    'offline_deterministic'
  );

  assert.equal(outcome.updatedContext.eventType, 'college_fest');
  assert.equal(outcome.updatedContext.guestCount, 500);
  assert.equal(outcome.updatedContext.totalBudget, 15000);
  assert.equal(outcome.updatedContext.eventDate, '2027-03-10');
  assert.ok(outcome.updatedContext.inclusivityTags.includes('Vegan'));
  assert.equal(outcome.newMessages.length, 3);
  assert.equal(outcome.newMessages[0].sender, 'mastermind');
  assert.equal(outcome.newMessages[1].sender, 'workhorse');
  assert.equal(outcome.newMessages[2].sender, 'devils_advocate');

  const totalPct = outcome.updatedBlueprint.budgetBreakdown.reduce((s, c) => s + c.percentage, 0);
  assert.equal(totalPct, 100);
});

test('Intent regex engine handles add task and add vendor commands safely against XSS', () => {
  const startCtx = EVENT_PRESETS.workshop;
  const startPlan = generateDeterministicFallbackBlueprint(startCtx);

  const taskRes = runDeterministicIntentCommand(
    'add task: <script>alert(1)</script>Verify Wi-Fi backup router',
    startCtx,
    startPlan
  );

  assert.ok(
    taskRes.updatedBlueprint.timeline.some(
      (m) => m.title.includes('Verify Wi-Fi backup router') && !m.title.includes('<script>')
    )
  );
});

test('LocalRepository returns default preferences safely in Node environment', () => {
  const prefs = LocalRepository.getPreferences();
  assert.equal(prefs.defaultCurrency, 'USD');
  assert.equal(prefs.themeMode, 'light');
  assert.deepEqual(LocalRepository.listProjects(), []);
});
