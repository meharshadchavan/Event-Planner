'use client';

import React from 'react';
import {
  BrainCircuit,
  Hammer,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  RotateCw,
} from 'lucide-react';
import type { AgentRole, AgentTrioStep } from '@/types/event';

interface AgentTrioPanelProps {
  steps: AgentTrioStep[];
  isDark?: boolean;
  highContrast: boolean;
  onRunZeroCostAudit?: () => void;
}

const AGENT_META: Record<
  AgentRole,
  { label: string; roleDescription: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  mastermind: {
    label: 'Mastermind',
    roleDescription: 'Breaks the event into steps and assigns work',
    Icon: BrainCircuit,
  },
  workhorse: {
    label: 'Workhorse',
    roleDescription: 'Executes schedule, budget split & checklist',
    Icon: Hammer,
  },
  devils_advocate: {
    label: "Devil's Advocate",
    roleDescription: 'Audits for risks & sends work back to be fixed',
    Icon: ShieldAlert,
  },
};

export default function AgentTrioPanel({
  steps,
  isDark = false,
  highContrast,
  onRunZeroCostAudit,
}: AgentTrioPanelProps) {
  if (!steps || steps.length === 0) return null;

  return (
    <section
      aria-labelledby="agent-trio-heading"
      className={`rounded-xl border p-5 sm:p-6 ${
        highContrast
          ? 'bg-slate-900 border-slate-700 text-white'
          : isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200/90 text-slate-900'
      }`}
    >
      <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium opacity-75">
            The Agent Trio · Zero-Cost Tool-Calling Pipeline ($0 API Cost)
          </p>
          <h2
            id="agent-trio-heading"
            className="text-xl font-bold tracking-tight mt-1"
            style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
          >
            Mastermind, Workhorse &amp; Devil&apos;s Advocate Collaboration Log
          </h2>
        </div>

        {onRunZeroCostAudit && (
          <button
            type="button"
            onClick={onRunZeroCostAudit}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highContrast
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : isDark
                ? 'border-slate-700 bg-slate-950 text-cyan-300 hover:bg-slate-800'
                : 'border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Run $0 Tool Audit &amp; Fix Loop</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
        {steps.map((step, index) => {
          const meta = AGENT_META[step.agent] || AGENT_META.workhorse;
          const Icon = meta.Icon;
          const isFlagged = step.status === 'flagged';

          return (
            <div
              key={step.id}
              className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                highContrast
                  ? 'bg-slate-950 border-slate-700'
                  : isDark
                  ? 'bg-slate-950/70 border-slate-800'
                  : 'bg-[#FAF9F6] border-slate-200/80'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
                    <span className="text-xs font-bold">
                      {index + 1}. {meta.label}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold">
                    {isFlagged ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    )}
                    <span className="capitalize">{step.status}</span>
                  </span>
                </div>

                <h3 className="text-sm font-semibold leading-snug">{step.title}</h3>
                <p className="text-xs opacity-80 leading-relaxed">{step.summary}</p>

                {/* Executed Tools List */}
                {step.toolCalls && step.toolCalls.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold opacity-75">
                      <Wrench className="w-3 h-3" aria-hidden="true" />
                      <span>Tools Executed ({step.toolCalls.length})</span>
                    </span>
                    <ul className="space-y-1 text-[11px] font-mono opacity-85">
                      {step.toolCalls.map((tc, i) => (
                        <li key={i} className="leading-snug">
                          <span className="font-semibold">{tc.toolName}</span>: {tc.resultSummary}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {step.findings && step.findings.length > 0 && (
                <ul className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px] opacity-85 list-disc list-inside">
                  {step.findings.map((finding, idx) => (
                    <li key={idx} className="leading-snug">
                      {finding}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
