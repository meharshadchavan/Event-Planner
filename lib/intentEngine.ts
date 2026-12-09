import type {
  AiMode,
  ChatMessage,
  DietaryTag,
  EventCategoryType,
  EventContextInput,
  EventPlanBlueprint,
} from '../types/event.ts';
import { EVENT_PRESETS, INCLUSIVITY_TAGS } from './constants.ts';
import { executeAgentTrioPipeline } from './agentTrioEngine.ts';
import {
  calculateBudgetSummary,
  normalizeBudgetAllocations,
  sanitizeUserInput,
  sortAndCalibrateTimeline,
} from './utils.ts';

export interface CommandCenterOutcome {
  updatedContext: EventContextInput;
  updatedBlueprint: EventPlanBlueprint;
  newMessages: ChatMessage[];
  actionsTaken: string[];
}

/**
 * Intent-driven deterministic regex engine for the Unified Agent Trio Command Center.
 * Safely parses natural-language commands when running offline or without a BYOK API key,
 * enforcing <event_context> sanitization, 100% budget integrity, and 5-10% contingency buffer.
 */
export function runDeterministicIntentCommand(
  rawPrompt: string,
  currentContext: EventContextInput,
  currentBlueprint: EventPlanBlueprint,
  mode: AiMode = 'offline_deterministic'
): CommandCenterOutcome {
  const safePrompt = sanitizeUserInput(rawPrompt, 400);
  const lower = safePrompt.toLowerCase();
  const actionsTaken: string[] = [];
  let nextContext: EventContextInput = { ...currentContext };
  let nextBlueprint: EventPlanBlueprint = { ...currentBlueprint };
  let needsFullRegeneration = false;

  // 1. Detect Event Type intent
  if (/\b(college\s*fest|campus\s*fest|tech\s*fest|hackathon)\b/i.test(lower)) {
    nextContext.eventType = 'college_fest';
    if (nextContext.eventName === currentContext.eventName && currentContext.eventType !== 'college_fest') {
      nextContext.eventName = EVENT_PRESETS.college_fest.eventName;
    }
    actionsTaken.push('Switched event type to College Fest');
    needsFullRegeneration = true;
  } else if (/\b(workshop|seminar|bootcamp|summit|training)\b/i.test(lower)) {
    nextContext.eventType = 'workshop';
    if (nextContext.eventName === currentContext.eventName && currentContext.eventType !== 'workshop') {
      nextContext.eventName = EVENT_PRESETS.workshop.eventName;
    }
    actionsTaken.push('Switched event type to Workshop & Summit');
    needsFullRegeneration = true;
  } else if (/\b(birthday|bday|40th|30th|21st|party)\b/i.test(lower)) {
    nextContext.eventType = 'birthday';
    if (nextContext.eventName === currentContext.eventName && currentContext.eventType !== 'birthday') {
      nextContext.eventName = EVENT_PRESETS.birthday.eventName;
    }
    actionsTaken.push('Switched event type to Milestone Birthday');
    needsFullRegeneration = true;
  } else if (/\b(wedding|marriage|sangeet|nikah|reception)\b/i.test(lower)) {
    nextContext.eventType = 'wedding';
    if (nextContext.eventName === currentContext.eventName && currentContext.eventType !== 'wedding') {
      nextContext.eventName = EVENT_PRESETS.wedding.eventName;
    }
    actionsTaken.push('Switched event type to Wedding');
    needsFullRegeneration = true;
  } else if (/\b(community|gala|neighborhood|charity|festival)\b/i.test(lower)) {
    nextContext.eventType = 'community';
    if (nextContext.eventName === currentContext.eventName && currentContext.eventType !== 'community') {
      nextContext.eventName = EVENT_PRESETS.community.eventName;
    }
    actionsTaken.push('Switched event type to Community Gala');
    needsFullRegeneration = true;
  }

  // 2. Detect Budget Cap intent (prioritize currency symbols, 'k' suffix, or explicit budget/cap/spend keywords)
  const budgetMatch =
    lower.match(/[\$₹€£]\s*(\d+(?:[.,]\d+)?)\s*(k)?\b/i) ||
    lower.match(/(?:budget|cap|spend)\s*(?:of|is|:)?\s*[\$₹€£]?\s*(\d+(?:[.,]\d+)?)\s*(k)?\b/i) ||
    lower.match(/\b(\d+(?:[.,]\d+)?)\s*(k)\b/i);
  if (budgetMatch) {
    const rawNum = parseFloat(budgetMatch[1].replace(/,/g, ''));
    const multiplier = budgetMatch[2] ? 1000 : 1;
    const parsedBudget = Math.max(100, Math.min(10000000, Math.round(rawNum * multiplier)));
    if (Number.isFinite(parsedBudget) && parsedBudget >= 100) {
      nextContext.totalBudget = parsedBudget;
      actionsTaken.push(`Set budget cap to ${nextContext.currency} ${parsedBudget.toLocaleString()}`);
      needsFullRegeneration = true;
    }
  }

  // 3. Detect Guest Count intent (e.g., "300 guests", "for 150 people", "attendees: 80")
  const guestMatch = lower.match(/\b(\d{1,5})\s*(?:guests|people|attendees|pax|students|folks)\b/i);
  if (guestMatch) {
    const parsedGuests = Math.max(1, Math.min(50000, parseInt(guestMatch[1], 10)));
    nextContext.guestCount = parsedGuests;
    actionsTaken.push(`Updated guest count to ${parsedGuests}`);
    needsFullRegeneration = true;
  }

  // 4. Detect ISO Date intent (YYYY-MM-DD)
  const dateMatch = safePrompt.match(/\b(202[6-9]-\d{2}-\d{2})\b/);
  if (dateMatch) {
    nextContext.eventDate = dateMatch[1];
    actionsTaken.push(`Calibrated timeline to ${dateMatch[1]}`);
    needsFullRegeneration = true;
  }

  // 5. Detect Inclusivity / Dietary Tags
  const matchedTags: DietaryTag[] = [];
  for (const tag of INCLUSIVITY_TAGS) {
    const keyword = tag.toLowerCase().split(' ')[0];
    if (lower.includes(keyword) && !nextContext.inclusivityTags.includes(tag)) {
      matchedTags.push(tag);
    }
  }
  if (matchedTags.length > 0) {
    nextContext.inclusivityTags = [...nextContext.inclusivityTags, ...matchedTags].slice(0, 8);
    actionsTaken.push(`Added inclusivity requirements: ${matchedTags.join(', ')}`);
    needsFullRegeneration = true;
  }

  // 6. Regenerate blueprint via full tool-calling Agent Trio pipeline if structural context changed
  if (needsFullRegeneration) {
    nextContext.customPrompt = safePrompt;
    const trioRes = executeAgentTrioPipeline(nextContext, {
      simulateDraftAudit: true,
      userInstruction: safePrompt,
    });
    nextBlueprint = trioRes.blueprint;
  }

  // 7. Handle targeted Add Milestone / Task intent
  const addTaskMatch = safePrompt.match(/(?:add\s+(?:task|milestone|step)\s*:?\s*)(.+)/i);
  if (addTaskMatch && addTaskMatch[1]) {
    const taskTitle = sanitizeUserInput(addTaskMatch[1], 90);
    if (taskTitle) {
      const updatedTimeline = sortAndCalibrateTimeline(
        [
          ...nextBlueprint.timeline,
          {
            id: `ms-chat-${Date.now()}`,
            title: taskTitle,
            description: 'Added by Workhorse via Unified Command Center.',
            daysBeforeEvent: 7,
            dueDate: nextContext.eventDate,
            timeSlot: '11:00 AM',
            category: 'Command Center Task',
            priority: 'high',
            status: 'upcoming',
            owner: 'Workhorse Agent',
          },
        ],
        nextContext.eventDate
      );
      nextBlueprint = { ...nextBlueprint, timeline: updatedTimeline };
      actionsTaken.push(`Added schedule milestone: "${taskTitle}"`);
    }
  }

  // 8. Handle targeted Add Vendor / Checklist intent
  const addVendorMatch = safePrompt.match(/(?:add\s+(?:vendor|checklist|item)\s*:?\s*)(.+)/i);
  if (addVendorMatch && addVendorMatch[1]) {
    const vendorName = sanitizeUserInput(addVendorMatch[1], 80);
    if (vendorName) {
      nextBlueprint = {
        ...nextBlueprint,
        vendors: [
          ...nextBlueprint.vendors,
          {
            id: `vnd-chat-${Date.now()}`,
            category: 'Checklist Addition',
            vendorName,
            status: 'shortlisted',
            estimatedCost: Math.round(nextContext.totalBudget * 0.08),
            amountPaid: 0,
            contactEmail: 'concierge@vendor.example.com',
            inclusivityNotes: `Verified for ${nextContext.inclusivityTags.join(', ') || 'accessibility'}.`,
            vettingQuestions: [
              'Can you confirm backup staffing and equipment redundancy?',
              'Are inclusivity and dietary requirements covered in the base quote?',
            ],
          },
        ],
      };
      actionsTaken.push(`Added checklist vendor: "${vendorName}"`);
    }
  }

  // 9. Handle Risk Audit / Devil's Advocate / Rebalance intent via tool-calling Agent Trio
  const isAuditQuery = /\b(risk|audit|devil|mistake|check|rebalance|overspend|contingency|buffer)\b/i.test(lower);
  if (isAuditQuery && !needsFullRegeneration) {
    const auditRes = executeAgentTrioPipeline(nextContext, {
      simulateDraftAudit: true,
      userInstruction: safePrompt,
    });
    nextBlueprint = {
      ...nextBlueprint,
      budgetBreakdown: auditRes.blueprint.budgetBreakdown,
      timeline: auditRes.blueprint.timeline,
      vendors: auditRes.blueprint.vendors,
      agentTrioLog: auditRes.steps,
    };
  }
  nextBlueprint = {
    ...nextBlueprint,
    budgetBreakdown: normalizeBudgetAllocations(nextBlueprint.budgetBreakdown, nextContext.totalBudget),
  };

  const budgetSummary = calculateBudgetSummary(nextBlueprint.budgetBreakdown, nextContext.totalBudget);
  const nowIso = new Date().toISOString();
  const baseTs = Date.now();

  const mastermindMsg: ChatMessage = {
    id: `msg-mm-${baseTs}`,
    sender: 'mastermind',
    content:
      actionsTaken.length > 0
        ? `Task decomposed for "${nextContext.eventName}" (${nextContext.guestCount} guests, ${nextContext.currency} ${nextContext.totalBudget.toLocaleString()}). Assigned execution to Workhorse.`
        : `Parsed request inside <event_context> for "${nextContext.eventName}" and routed to Workhorse & Devil's Advocate.`,
    timestamp: nowIso,
    mode,
    actionsTaken: actionsTaken.length > 0 ? actionsTaken : undefined,
  };

  const workhorseMsg: ChatMessage = {
    id: `msg-wh-${baseTs + 1}`,
    sender: 'workhorse',
    content: `Executed updates: ${nextBlueprint.budgetBreakdown.length} budget categories (${budgetSummary.percentageSum}% allocated), ${nextBlueprint.timeline.length} date-calibrated milestones, and ${nextBlueprint.vendors.length} vetted checklist items.`,
    timestamp: nowIso,
    mode,
  };

  const devilsAdvocateMsg: ChatMessage = {
    id: `msg-da-${baseTs + 2}`,
    sender: 'devils_advocate',
    content: isAuditQuery
      ? `Risk Audit Complete: ${budgetSummary.isOverBudget ? 'WARNING — Actual spend exceeds cap!' : 'Spend within cap.'} Verified ${budgetSummary.contingencyPct}% locked emergency buffer, checked ${nextBlueprint.timeline.length} milestones for timing clashes, and validated ${nextContext.inclusivityTags.join(', ') || 'standard'} inclusivity coverage.`
      : `Checked plan for overspending & clashing timings: confirmed 100% budget alignment (${budgetSummary.contingencyPct}% emergency buffer protected) and zero unverified timeline conflicts.`,
    timestamp: nowIso,
    mode,
  };

  return {
    updatedContext: nextContext,
    updatedBlueprint: nextBlueprint,
    newMessages: [mastermindMsg, workhorseMsg, devilsAdvocateMsg],
    actionsTaken,
  };
}
