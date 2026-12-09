'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Send,
  BrainCircuit,
  Hammer,
  ShieldAlert,
  User as UserIcon,
  Wifi,
  WifiOff,
  SlidersHorizontal,
} from 'lucide-react';
import type { AiMode, ChatMessage } from '@/types/event';

interface AgentCommandChatProps {
  messages: ChatMessage[];
  aiMode: AiMode;
  hasByokKey: boolean;
  isProcessing: boolean;
  isDark: boolean;
  highContrast: boolean;
  onSendCommand: (text: string) => void;
  onOpenByokModal: () => void;
}

const QUICK_COMMANDS = [
  'Plan a college fest for 500 guests with $15,000 budget',
  'Switch to a workshop for 120 attendees with $7,500 budget',
  'Add vegan and wheelchair accessible options',
  "Audit risks & check Devil's Advocate findings",
  'Add task: Confirm backup power generator',
];

export default function AgentCommandChat({
  messages,
  aiMode,
  hasByokKey,
  isProcessing,
  isDark,
  highContrast,
  onSendCommand,
  onOpenByokModal,
}: AgentCommandChatProps) {
  const [input, setInput] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isProcessing) return;
    setInput('');
    onSendCommand(trimmed);
  };

  const getSenderMeta = (sender: ChatMessage['sender']) => {
    switch (sender) {
      case 'mastermind':
        return {
          label: 'Mastermind Agent',
          Icon: BrainCircuit,
          badgeClass: 'text-indigo-700 dark:text-indigo-300',
        };
      case 'workhorse':
        return {
          label: 'Workhorse Agent',
          Icon: Hammer,
          badgeClass: 'text-emerald-700 dark:text-emerald-300',
        };
      case 'devils_advocate':
        return {
          label: "Devil's Advocate Agent",
          Icon: ShieldAlert,
          badgeClass: 'text-amber-700 dark:text-amber-300',
        };
      case 'user':
        return {
          label: 'You',
          Icon: UserIcon,
          badgeClass: 'text-slate-900 dark:text-white',
        };
      default:
        return {
          label: 'Command Center',
          Icon: BrainCircuit,
          badgeClass: 'text-slate-600 dark:text-slate-300',
        };
    }
  };

  return (
    <section
      aria-labelledby="command-chat-heading"
      className={`rounded-xl border flex flex-col ${
        highContrast
          ? 'bg-slate-900 border-slate-700 text-white'
          : isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200/90 text-slate-900'
      }`}
    >
      {/* Header Bar */}
      <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="command-chat-heading"
            className="text-base font-bold tracking-tight"
            style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
          >
            Unified Agent Trio Command Center
          </h2>
          <p className="text-xs opacity-75">
            Direct Mastermind, Workhorse &amp; Devil&apos;s Advocate in plain language.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenByokModal}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
            highContrast
              ? 'border-amber-400 text-amber-300'
              : isDark
              ? 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
              : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          {aiMode === 'byok_online' && hasByokKey ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-cyan-500" aria-hidden="true" />
              <span>Online (BYOK Active)</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              <span>Offline Regex Engine</span>
            </>
          )}
          <SlidersHorizontal className="w-3 h-3 opacity-60 ml-0.5" aria-hidden="true" />
        </button>
      </div>

      {/* Chat Message Feed */}
      <div
        aria-live="polite"
        className="p-4 sm:p-5 space-y-3 max-h-[340px] overflow-y-auto"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const meta = getSenderMeta(msg.sender);
            const Icon = meta.Icon;
            const isUser = msg.sender === 'user';

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-xl border p-3.5 text-xs ${
                  isUser
                    ? highContrast
                      ? 'bg-slate-800 border-amber-400/50 ml-6 sm:ml-12'
                      : isDark
                      ? 'bg-slate-800/80 border-slate-700 ml-6 sm:ml-12'
                      : 'bg-slate-100 border-slate-200 ml-6 sm:ml-12'
                    : highContrast
                    ? 'bg-slate-950 border-slate-700 mr-4 sm:mr-8'
                    : isDark
                    ? 'bg-slate-950/70 border-slate-800 mr-4 sm:mr-8'
                    : 'bg-[#FAF9F6] border-slate-200/80 mr-4 sm:mr-8'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`inline-flex items-center gap-1.5 font-bold ${meta.badgeClass}`}>
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{meta.label}</span>
                  </span>
                  <span className="text-[11px] font-mono opacity-60">
                    {msg.mode === 'byok_online' ? 'BYOK AI' : 'Regex Engine'}
                  </span>
                </div>
                <p className="leading-relaxed opacity-90">{msg.content}</p>
                {msg.actionsTaken && msg.actionsTaken.length > 0 && (
                  <p className="mt-1.5 text-[11px] font-mono opacity-75">
                    Executed: {msg.actionsTaken.join(' · ')}
                  </p>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
        <div ref={scrollEndRef} />
      </div>

      {/* Quick Command Chips */}
      <div className="px-4 sm:px-5 pb-3 flex flex-wrap gap-1.5">
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            disabled={isProcessing}
            onClick={() => onSendCommand(cmd)}
            className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors cursor-pointer ${
              highContrast
                ? 'border-slate-600 bg-slate-950 text-slate-200 hover:border-amber-400'
                : isDark
                ? 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Prompt Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5"
      >
        <label htmlFor="command-center-input" className="sr-only">
          Command The Agent Trio
        </label>
        <input
          id="command-center-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tell The Agent Trio what to plan, adjust, or audit (e.g., 'College fest 300 guests $10k')..."
          className={`flex-1 px-3.5 py-2.5 text-xs rounded-xl border ${
            highContrast || isDark
              ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-400'
              : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500'
          }`}
        />
        <button
          type="submit"
          disabled={isProcessing || !input.trim()}
          aria-label="Send command to Agent Trio"
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            highContrast
              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              : isDark
              ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isProcessing ? 'Running...' : 'Run Trio'}</span>
        </button>
      </form>
    </section>
  );
}
