'use client';

import React from 'react';
import {
  ShieldCheck,
  KeyRound,
  LogOut,
  Sun,
  Moon,
  Contrast,
  User as UserIcon,
} from 'lucide-react';
import type {
  CurrencyCode,
  EventCategoryType,
  ThemeMode,
  AiMode,
} from '@/types/event';
import { CURRENCY_CONFIG, EVENT_CATEGORIES } from '@/lib/constants';
import type { AuthSessionInfo } from './AuthGateScreen';

export type WorkspaceTab = 'command' | 'plan' | 'vendors_ideas' | 'projects';

interface TopHeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  activeEventType: EventCategoryType;
  onSelectPreset: (type: EventCategoryType) => void;
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  currency: CurrencyCode;
  onChangeCurrency: (c: CurrencyCode) => void;
  aiMode: AiMode;
  hasByokKey: boolean;
  onOpenByokModal: () => void;
  onOpenDiagnostics: () => void;
  session: AuthSessionInfo;
  onSignOut: () => void;
}

const NAV_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'command', label: 'Command Center' },
  { id: 'plan', label: 'Budget & Schedule' },
  { id: 'vendors_ideas', label: 'Checklist & Ideas' },
  { id: 'projects', label: 'Projects & Settings' },
];

export default function TopHeader({
  activeTab,
  onSelectTab,
  activeEventType,
  onSelectPreset,
  themeMode,
  onCycleTheme,
  currency,
  onChangeCurrency,
  aiMode,
  hasByokKey,
  onOpenByokModal,
  onOpenDiagnostics,
  session,
  onSignOut,
}: TopHeaderProps) {
  const isDark = themeMode === 'dark';
  const highContrast = themeMode === 'high-contrast';

  const headerBg = highContrast
    ? 'bg-slate-950 text-white border-b border-slate-700'
    : isDark
    ? 'bg-slate-950/95 text-slate-100 border-b border-slate-800'
    : 'bg-white/95 text-slate-900 border-b border-slate-200';

  const subBarBg = highContrast
    ? 'border-slate-800 bg-slate-900 text-slate-100'
    : isDark
    ? 'border-slate-800 bg-slate-900/90 text-slate-300'
    : 'border-slate-200/80 bg-[#F4F2ED] text-slate-700';

  return (
    <div className={`sticky top-0 z-30 backdrop-blur-md ${headerBg}`}>
      {/* Clean 3-Zone Top Bar */}
      <header className="max-w-[1380px] mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 py-3">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('command')}
          className="text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap shrink-0 text-left cursor-pointer"
          style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
        >
          Event Planner
        </button>

        {/* Zone 2: Desktop Navigation Tabs */}
        <nav
          aria-label="Primary Workspace Navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-current font-semibold'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Actions (BYOK + Theme + User) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenByokModal}
            aria-label="AI Mode and Bring Your Own Key Settings"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highContrast
                ? 'border-amber-400 text-amber-300'
                : isDark
                ? 'border-slate-700 bg-slate-900 text-cyan-300 hover:bg-slate-800'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              {aiMode === 'byok_online' && hasByokKey ? 'BYOK Online' : 'Offline Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`Switch theme (current: ${themeMode})`}
            title={`Theme: ${themeMode}`}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              highContrast
                ? 'border-amber-400 text-amber-300'
                : isDark
                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {themeMode === 'dark' ? (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            ) : themeMode === 'high-contrast' ? (
              <Contrast className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenDiagnostics}
            aria-label="System Diagnostics and Self-Test"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highContrast
                ? 'bg-amber-400 text-slate-950'
                : isDark
                ? 'bg-slate-800 text-white hover:bg-slate-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Self-Test</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label={`Sign out (${session.displayName})`}
            title={`Signed in as ${session.displayName} — Click to sign out`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highContrast
                ? 'border-slate-600 text-white'
                : isDark
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline max-w-[90px] truncate">{session.displayName}</span>
            <LogOut className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile Scrollable Tab Strip (ensures effortless 1-tap mobile navigation) */}
      <nav
        aria-label="Mobile Workspace Navigation"
        className="lg:hidden border-t border-slate-200/70 dark:border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto"
      >
        {NAV_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? highContrast
                    ? 'bg-amber-400 text-slate-950'
                    : isDark
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-slate-900 text-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Quick Event Preset & Currency Sub-Bar */}
      <div
        role="region"
        aria-label="Event Preset and Currency Bar"
        className={`border-t px-4 sm:px-6 py-2 text-xs ${subBarBg}`}
      >
        <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
            <span className="font-semibold whitespace-nowrap shrink-0">Preset:</span>
            <div className="flex items-center gap-1">
              {EVENT_CATEGORIES.map((cat) => {
                const active = activeEventType === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectPreset(cat.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? highContrast
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : isDark
                          ? 'bg-cyan-400 text-slate-950 font-semibold'
                          : 'bg-slate-900 text-white font-semibold'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="header-currency-select" className="font-medium whitespace-nowrap">
              Currency:
            </label>
            <select
              id="header-currency-select"
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className={`px-2 py-1 rounded border font-mono text-xs font-semibold ${
                highContrast || isDark
                  ? 'bg-slate-950 border-slate-700 text-white'
                  : 'bg-white border-slate-300 text-slate-900'
              }`}
            >
              {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_CONFIG[code].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
