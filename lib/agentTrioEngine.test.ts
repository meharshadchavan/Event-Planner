import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_PRESETS } from './constants.ts';
import { executeAgentTrioPipeline } from './agentTrioEngine.ts';
import { calculateBudgetSummary } from './utils.ts';

test('Zero-cost Agent Trio executes Mastermind, Workhorse, and Devil\'s Advocate send-back & repair loop', () => {
  const result = executeAgentTrioPipeline(EVENT_PRESETS.college_fest, {
    simulateDraftAudit: true,
    userInstruction: 'Organize campus fest with zero timing clashes and strict 10% buffer',
  });

  assert.equal(result.zeroCostVerified, true);
  assert.equal(result.steps.length, 4);

  // Step 1: Mastermind decomposes & assigns
  assert.equal(result.steps[0].agent, 'mastermind');
  assert.ok(result.steps[0].toolCalls?.some((t) => t.toolName === 'decompose_event_goal'));

  // Step 2: Workhorse drafts initial budget, schedule, checklist
  assert.equal(result.steps[1].agent, 'workhorse');
  assert.ok(result.steps[1].toolCalls?.some((t) => t.toolName === 'build_budget_split'));
  assert.ok(result.steps[1].toolCalls?.some((t) => t.toolName === 'generate_schedule'));
  assert.ok(result.steps[1].toolCalls?.some((t) => t.toolName === 'build_checklist'));

  // Step 3: Devil's Advocate catches defects and bounces back to Workhorse
  assert.equal(result.steps[2].agent, 'devils_advocate');
  assert.equal(result.steps[2].status, 'flagged');
  assert.ok(result.issuesCaughtCount >= 3);
  assert.ok(result.steps[2].toolCalls?.some((t) => t.toolName === 'reject_and_bounce_to_workhorse'));

  // Step 4: Workhorse repairs all defects and Devil's Advocate approves
  assert.equal(result.steps[3].agent, 'workhorse');
  assert.equal(result.steps[3].status, 'revised');
  assert.equal(result.issuesFixedCount, result.issuesCaughtCount);
  assert.ok(result.steps[3].toolCalls?.some((t) => t.toolName === 'devils_advocate_signoff'));

  // Final blueprint invariants verified
  const budgetSummary = calculateBudgetSummary(
    result.blueprint.budgetBreakdown,
    result.blueprint.context.totalBudget
  );
  assert.equal(budgetSummary.percentageSum, 100);
  assert.ok(budgetSummary.contingencyPct >= 5 && budgetSummary.contingencyPct <= 10);

  // Zero remaining schedule collisions
  const slots = new Set(result.blueprint.timeline.map((m) => `${m.dueDate}|${m.timeSlot}`));
  assert.equal(slots.size, result.blueprint.timeline.length);

  // All vendors have inclusivity notes
  assert.ok(result.blueprint.vendors.every((v) => v.inclusivityNotes.trim().length > 0));
});
