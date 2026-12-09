'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Calendar,
  Users,
  MapPin,
  ShieldAlert,
  Check,
  ArrowRight,
  Save,
} from 'lucide-react';
import type {
  AiMode,
  BudgetCategoryItem,
  ChatMessage,
  CurrencyCode,
  DietaryTag,
  EventCategoryType,
  EventContextInput,
  EventPlanBlueprint,
  SavedEventProject,
  ThemeMode,
  TimelineMilestone,
  UserPreferences,
  VendorChecklistItem,
} from '@/types/event';
import {
  CURRENCY_CONFIG,
  DEFAULT_USER_PREFERENCES,
  EVENT_PRESETS,
  INCLUSIVITY_TAGS,
  INITIAL_WEDDING_BLUEPRINT,
} from '@/lib/constants';
import {
  computeDeterministicHash,
  formatCurrencyAmount,
  generateDeterministicFallbackBlueprint,
  normalizeBudgetAllocations,
  sanitizeUserInput,
} from '@/lib/utils';
import { runDeterministicIntentCommand } from '@/lib/intentEngine';
import { executeAgentTrioPipeline } from '@/lib/agentTrioEngine';
import { LocalRepository, UnifiedEventRepository } from '@/lib/repository';
import { onFirebaseAuthChange, signOutFirebaseUser } from '@/lib/firebase';
import TopHeader, { type WorkspaceTab } from './TopHeader';
import AuthGateScreen, { type AuthSessionInfo } from './AuthGateScreen';
import AgentCommandChat from './AgentCommandChat';
import ByokSettingsModal from './ByokSettingsModal';
import ProjectsAndPrefsPanel from './ProjectsAndPrefsPanel';
import AgentTrioPanel from './AgentTrioPanel';
import BudgetModule from './BudgetModule';
import TimelineModule from './TimelineModule';
import VendorModule from './VendorModule';
import IdeaStudioModule from './IdeaStudioModule';
import DiagnosticsModal from './DiagnosticsModal';

const LOCAL_STORAGE_CACHE_KEY = 'fete_and_folio_blueprint_cache_v1';
const BYOK_STORAGE_KEY = 'eventpulse_byok_gemini_key_v1';
const COOLDOWN_MS = 3000;

export default function EventPlannerWorkspace() {
  const [session, setSession] = useState<AuthSessionInfo | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('command');
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [byokKey, setByokKey] = useState<string>('');
  const [isByokModalOpen, setIsByokModalOpen] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);

  const [context, setContext] = useState<EventContextInput>(EVENT_PRESETS.college_fest);
  const [blueprint, setBlueprint] = useState<EventPlanBlueprint>(
    () => executeAgentTrioPipeline(EVENT_PRESETS.college_fest, { simulateDraftAudit: true }).blueprint
  );
  const [projects, setProjects] = useState<SavedEventProject[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-welcome',
      sender: 'mastermind',
      content:
        'Welcome to Event Planner! Enter your event details or type a command below. Mastermind, Workhorse, and Devil’s Advocate will build, verify, and balance your schedule, budget split, and checklist.',
      timestamp: '2026-12-09T00:00:00.000Z',
      mode: 'offline_deterministic',
    },
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Ready — The Agent Trio is calibrated for 100% budget integrity.'
  );

  const memoryCacheRef = useRef<Map<string, EventPlanBlueprint>>(
    new Map([[computeDeterministicHash(EVENT_PRESETS.wedding), INITIAL_WEDDING_BLUEPRINT]])
  );
  const lastGenerationTimestampRef = useRef<number>(0);

  // Hydrate preferences, BYOK key, local projects, sync queue, and ?autostart=1 on mount
  useEffect(() => {
    const savedPrefs = LocalRepository.getPreferences();
    setPreferences(savedPrefs);
    setProjects(LocalRepository.listProjects());
    setPendingSyncCount(LocalRepository.getSyncQueue().length);

    try {
      const storedKey = window.localStorage.getItem(BYOK_STORAGE_KEY);
      if (storedKey) setByokKey(storedKey);

      const rawCache = window.localStorage.getItem(LOCAL_STORAGE_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as Record<string, EventPlanBlueprint>;
        Object.entries(parsed).forEach(([k, v]) => memoryCacheRef.current.set(k, v));
      }

      if (window.location.search.includes('autostart=1')) {
        setSession({
          uid: 'autostart-guest',
          displayName: 'Guest Planner',
          email: null,
          isGuest: true,
          provider: 'local_guest',
        });
      }
    } catch {
      // Ignore storage errors
    }

    const unsub = onFirebaseAuthChange((fbUser) => {
      if (fbUser) {
        setSession({
          uid: fbUser.uid,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Planner',
          email: fbUser.email,
          isGuest: fbUser.isAnonymous,
          provider: fbUser.isAnonymous
            ? 'anonymous'
            : fbUser.providerData[0]?.providerId === 'google.com'
            ? 'google'
            : 'email',
        });
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Cooldown timer
  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      const elapsed = Date.now() - lastGenerationTimestampRef.current;
      const left = Math.max(0, Math.ceil((COOLDOWN_MS - elapsed) / 1000));
      setCooldownRemaining(left);
    }, 300);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

  const persistToCache = useCallback((hash: string, plan: EventPlanBlueprint) => {
    memoryCacheRef.current.set(hash, plan);
    try {
      const serialized: Record<string, EventPlanBlueprint> = {};
      memoryCacheRef.current.forEach((val, key) => {
        serialized[key] = val;
      });
      window.localStorage.setItem(LOCAL_STORAGE_CACHE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore
    }
  }, []);

  const handleUpdatePreferences = useCallback((next: UserPreferences) => {
    const saved = UnifiedEventRepository.savePreferences(next);
    setPreferences(saved);
    setPendingSyncCount(LocalRepository.getSyncQueue().length);
  }, []);

  const handleCycleTheme = useCallback(() => {
    const order: ThemeMode[] = ['light', 'dark', 'high-contrast'];
    const nextTheme = order[(order.indexOf(preferences.themeMode) + 1) % order.length];
    handleUpdatePreferences({ ...preferences, themeMode: nextTheme });
  }, [preferences, handleUpdatePreferences]);

  const handleSaveByokSettings = useCallback(
    (nextMode: AiMode, nextKey: string) => {
      setByokKey(nextKey);
      try {
        if (nextKey) {
          window.localStorage.setItem(BYOK_STORAGE_KEY, nextKey);
        } else {
          window.localStorage.removeItem(BYOK_STORAGE_KEY);
        }
      } catch {
        // Ignore
      }
      handleUpdatePreferences({ ...preferences, aiMode: nextMode });
      setStatusMessage(
        nextMode === 'byok_online' && nextKey
          ? 'Online Mode (BYOK) enabled. Your API key is connected locally.'
          : 'Offline Deterministic Regex Mode active.'
      );
    },
    [preferences, handleUpdatePreferences]
  );

  const handleSelectPreset = useCallback(
    (type: EventCategoryType) => {
      const preset = EVENT_PRESETS[type];
      const nextCtx = { ...preset, currency: preferences.defaultCurrency };
      setContext(nextCtx);
      const hash = computeDeterministicHash(nextCtx);
      const cached = memoryCacheRef.current.get(hash);
      if (cached) {
        setBlueprint({ ...cached, source: 'cache', latencyMs: 0 });
        setStatusMessage(`Loaded ${preset.eventName} (O(1) cache hit).`);
      } else {
        const generated = generateDeterministicFallbackBlueprint(nextCtx);
        persistToCache(hash, generated);
        setBlueprint(generated);
        setStatusMessage(`Switched to ${preset.eventName} blueprint.`);
      }
    },
    [preferences.defaultCurrency, persistToCache]
  );

  const handleToggleDietaryTag = useCallback((tag: DietaryTag) => {
    setContext((prev) => {
      const exists = prev.inclusivityTags.includes(tag);
      const nextTags = exists
        ? prev.inclusivityTags.filter((t) => t !== tag)
        : [...prev.inclusivityTags, tag];
      return { ...prev, inclusivityTags: nextTags };
    });
  }, []);

  const handleUpdateTotalBudget = useCallback((nextBudgetUSD: number) => {
    const safeBudget = Math.max(100, Math.round(nextBudgetUSD));
    setContext((prev) => ({ ...prev, totalBudget: safeBudget }));
    setBlueprint((prev) => ({
      ...prev,
      context: { ...prev.context, totalBudget: safeBudget },
      budgetBreakdown: normalizeBudgetAllocations(prev.budgetBreakdown, safeBudget),
    }));
  }, []);

  const handleGenerateBlueprint = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const sanitizedContext: EventContextInput = {
        ...context,
        eventName: sanitizeUserInput(context.eventName, 120) || 'Celebration Blueprint',
        location: sanitizeUserInput(context.location, 120) || 'Main Venue',
        culturalContext: sanitizeUserInput(context.culturalContext, 300),
        customPrompt: sanitizeUserInput(context.customPrompt, 400),
      };

      const hash = computeDeterministicHash(sanitizedContext);
      const cached = memoryCacheRef.current.get(hash);
      if (cached && preferences.aiMode !== 'byok_online') {
        setBlueprint({ ...cached, context: sanitizedContext, source: 'cache', cacheHash: hash, latencyMs: 0 });
        setStatusMessage(`Returned cached Agent Trio blueprint (${hash}) in 0ms.`);
        return;
      }

      const now = Date.now();
      if (now - lastGenerationTimestampRef.current < COOLDOWN_MS) {
        const left = Math.ceil((COOLDOWN_MS - (now - lastGenerationTimestampRef.current)) / 1000);
        setCooldownRemaining(left);
        setStatusMessage(`Rate-limit guard active: please wait ${left}s.`);
        return;
      }

      lastGenerationTimestampRef.current = now;
      setCooldownRemaining(3);
      setIsGenerating(true);
      setStatusMessage('Mastermind, Workhorse & Devil’s Advocate are synthesizing your plan...');

      const reqStart = performance.now();
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (preferences.aiMode === 'byok_online' && byokKey.trim()) {
          headers['x-gemini-api-key'] = byokKey.trim();
        }
        const res = await fetch('/api/event-ai', {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...sanitizedContext, aiMode: preferences.aiMode }),
        });
        if (!res.ok) throw new Error('API error');
        const data = (await res.json()) as EventPlanBlueprint;
        const latencyMs = Math.round(performance.now() - reqStart);
        const enriched: EventPlanBlueprint = { ...data, context: sanitizedContext, cacheHash: hash, latencyMs };
        persistToCache(hash, enriched);
        setBlueprint(enriched);
        setStatusMessage(`Agent Trio completed "${sanitizedContext.eventName}" in ${latencyMs}ms.`);
      } catch {
        const fallback = generateDeterministicFallbackBlueprint(sanitizedContext);
        persistToCache(hash, fallback);
        setBlueprint(fallback);
        setStatusMessage(`Generated deterministic Agent Trio blueprint (${hash}).`);
      } finally {
        setIsGenerating(false);
      }
    },
    [context, preferences.aiMode, byokKey, persistToCache]
  );

  // Unified Chat Command Handler (Online BYOK or Offline Intent-Driven Regex)
  const handleSendChatCommand = useCallback(
    async (rawText: string) => {
      const userMsg: ChatMessage = {
        id: `msg-user-${Date.now()}`,
        sender: 'user',
        content: sanitizeUserInput(rawText, 400),
        timestamp: new Date().toISOString(),
        mode: preferences.aiMode,
      };
      setChatMessages((prev) => [...prev, userMsg]);

      // Run deterministic regex intent parser immediately so UI stays snappy
      const outcome = runDeterministicIntentCommand(
        rawText,
        context,
        blueprint,
        preferences.aiMode
      );

      setContext(outcome.updatedContext);
      setBlueprint(outcome.updatedBlueprint);

      // If Online BYOK is active with a user key, also query Gemini API for rich Agent Trio output
      if (preferences.aiMode === 'byok_online' && byokKey.trim()) {
        setIsGenerating(true);
        try {
          const res = await fetch('/api/event-ai', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-gemini-api-key': byokKey.trim(),
            },
            body: JSON.stringify({
              ...outcome.updatedContext,
              customPrompt: sanitizeUserInput(rawText, 400),
              aiMode: 'byok_online',
            }),
          });
          if (res.ok) {
            const aiBlueprint = (await res.json()) as EventPlanBlueprint;
            setBlueprint(aiBlueprint);
            const trioMessages: ChatMessage[] = (aiBlueprint.agentTrioLog || []).map((step, idx) => ({
              id: `msg-ai-${Date.now()}-${idx}`,
              sender: step.agent,
              content: `${step.title}: ${step.summary}`,
              timestamp: new Date().toISOString(),
              mode: 'byok_online',
              actionsTaken: step.findings,
            }));
            setChatMessages((prev) => [
              ...prev,
              ...(trioMessages.length > 0 ? trioMessages : outcome.newMessages),
            ]);
            setStatusMessage('Live BYOK Agent Trio updated your schedule, budget, and checklist.');
            return;
          }
        } catch {
          // Graceful fallback to deterministic regex result below
        } finally {
          setIsGenerating(false);
        }
      }

      setChatMessages((prev) => [...prev, ...outcome.newMessages]);
      setStatusMessage(
        outcome.actionsTaken.length > 0
          ? `Agent Trio executed: ${outcome.actionsTaken.join(', ')}`
          : 'Agent Trio reviewed your request and verified budget & schedule integrity.'
      );
    },
    [context, blueprint, preferences.aiMode, byokKey]
  );

  // Repository CRUD Handlers
  const handleSaveCurrentAsProject = useCallback(
    (name: string) => {
      const created = UnifiedEventRepository.createProject(name, { ...blueprint, context });
      setProjects(LocalRepository.listProjects());
      setPendingSyncCount(LocalRepository.getSyncQueue().length);
      setStatusMessage(`Saved project "${created.name}" to repository.`);
    },
    [blueprint, context]
  );

  const handleLoadProject = useCallback((project: SavedEventProject) => {
    setContext(project.blueprint.context);
    setBlueprint(project.blueprint);
    setActiveTab('command');
    setStatusMessage(`Loaded project "${project.name}".`);
  }, []);

  const handleRenameProject = useCallback(
    (projectId: string, newName: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      UnifiedEventRepository.updateProject(projectId, newName, target.blueprint);
      setProjects(LocalRepository.listProjects());
      setPendingSyncCount(LocalRepository.getSyncQueue().length);
      setStatusMessage(`Renamed project to "${newName}".`);
    },
    [projects]
  );

  const handleDuplicateProject = useCallback((project: SavedEventProject) => {
    const copy = UnifiedEventRepository.duplicateProject(project);
    setProjects(LocalRepository.listProjects());
    setPendingSyncCount(LocalRepository.getSyncQueue().length);
    setStatusMessage(`Duplicated project as "${copy.name}".`);
  }, []);

  const handleDeleteProject = useCallback((projectId: string) => {
    const remaining = UnifiedEventRepository.deleteProject(projectId);
    setProjects(remaining);
    setPendingSyncCount(LocalRepository.getSyncQueue().length);
    setStatusMessage('Deleted project from repository.');
  }, []);

  const handleFlushSyncQueue = useCallback(async () => {
    const res = await UnifiedEventRepository.flushSyncQueue();
    setProjects(LocalRepository.listProjects());
    setPendingSyncCount(res.pendingCount);
    setStatusMessage(res.message);
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutFirebaseUser();
    } catch {
      // Ignore if local guest
    }
    setSession(null);
  }, []);

  // Show brief smooth loader while Firebase resolves persisted auth state
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B1120] text-slate-200 text-xs font-medium">
        Initializing Event Planner Authentication...
      </div>
    );
  }

  // Show buttery animated Login Page first before entering workspace
  if (!session) {
    return <AuthGateScreen onAuthenticated={(s) => setSession(s)} />;
  }

  const isDark = preferences.themeMode === 'dark';
  const highContrast = preferences.themeMode === 'high-contrast';
  const rate = CURRENCY_CONFIG[preferences.defaultCurrency]?.rateFromUSD ?? 1;

  const fontScaleClass =
    preferences.fontScale === 'xlarge'
      ? 'text-[112%]'
      : preferences.fontScale === 'large'
      ? 'text-[106%]'
      : 'text-base';

  const pageShellClass = highContrast
    ? 'bg-slate-950 text-white'
    : isDark
    ? 'bg-[#0B1120] text-slate-100'
    : 'bg-[#FAF9F6] text-slate-900';

  const cardSurfaceClass = highContrast
    ? 'bg-slate-900 border-slate-700 text-white'
    : isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';

  const inputSurfaceClass =
    highContrast || isDark
      ? 'bg-slate-950 border-slate-700 text-white'
      : 'bg-slate-50 border-slate-300 text-slate-900';

  return (
    <motion.div
      id="top"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={`min-h-screen transition-colors ${fontScaleClass} ${pageShellClass}`}
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <TopHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeEventType={context.eventType}
        onSelectPreset={handleSelectPreset}
        themeMode={preferences.themeMode}
        onCycleTheme={handleCycleTheme}
        currency={preferences.defaultCurrency}
        onChangeCurrency={(c: CurrencyCode) =>
          handleUpdatePreferences({ ...preferences, defaultCurrency: c })
        }
        aiMode={preferences.aiMode}
        hasByokKey={Boolean(byokKey.trim())}
        onOpenByokModal={() => setIsByokModalOpen(true)}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        session={session}
        onSignOut={handleSignOut}
      />

      <main id="main-content" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'command' && (
            <motion.div
              key="tab-command"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              {/* Unified 2-Column Split: Quick Event Setup + Agent Trio Command Chat */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left Column: Simple Event Input Form */}
                <section
                  aria-labelledby="event-setup-heading"
                  className={`lg:col-span-5 rounded-xl border p-5 sm:p-6 flex flex-col justify-between ${cardSurfaceClass}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium opacity-75">
                        Step 1 · Configure Your Event
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSaveCurrentAsProject(context.eventName)}
                        className="inline-flex items-center gap-1 text-xs font-semibold underline cursor-pointer opacity-80 hover:opacity-100"
                      >
                        <Save className="w-3 h-3" aria-hidden="true" />
                        <span>Save Project</span>
                      </button>
                    </div>
                    <h1
                      id="event-setup-heading"
                      className="text-2xl font-bold tracking-tight mt-1 text-balance"
                      style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
                    >
                      {context.eventName}
                    </h1>
                    <p aria-live="polite" className="text-xs opacity-75 mt-1.5">
                      {statusMessage}
                    </p>
                  </div>

                  <form onSubmit={handleGenerateBlueprint} className="mt-5 space-y-3.5">
                    <div>
                      <label htmlFor="event-name-input" className="block text-xs font-semibold mb-1">
                        Event Title
                      </label>
                      <input
                        id="event-name-input"
                        type="text"
                        required
                        value={context.eventName}
                        onChange={(e) => setContext({ ...context, eventName: e.target.value })}
                        className={`w-full px-3 py-2 text-xs rounded-lg border ${inputSurfaceClass}`}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label htmlFor="event-date-input" className="block text-xs font-semibold mb-1">
                          <Calendar className="w-3 h-3 inline mr-1" aria-hidden="true" />
                          Date
                        </label>
                        <input
                          id="event-date-input"
                          type="date"
                          required
                          value={context.eventDate}
                          onChange={(e) => setContext({ ...context, eventDate: e.target.value })}
                          className={`w-full px-2 py-2 text-xs font-mono tabular-nums rounded-lg border ${inputSurfaceClass}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="guest-count-input" className="block text-xs font-semibold mb-1">
                          <Users className="w-3 h-3 inline mr-1" aria-hidden="true" />
                          Guests
                        </label>
                        <input
                          id="guest-count-input"
                          type="number"
                          min={5}
                          max={25000}
                          required
                          value={context.guestCount}
                          onChange={(e) =>
                            setContext({
                              ...context,
                              guestCount: Math.max(1, Number(e.target.value) || 50),
                            })
                          }
                          className={`w-full px-2 py-2 text-xs font-mono tabular-nums rounded-lg border ${inputSurfaceClass}`}
                        />
                      </div>

                      <div>
                        <label htmlFor="hero-budget-input" className="block text-xs font-semibold mb-1">
                          Budget ({preferences.defaultCurrency})
                        </label>
                        <input
                          id="hero-budget-input"
                          type="number"
                          min={100}
                          step={500}
                          required
                          value={Math.round(context.totalBudget * rate)}
                          onChange={(e) => {
                            const displayVal = Math.max(100, Number(e.target.value) || 100);
                            handleUpdateTotalBudget(Math.round(displayVal / rate));
                          }}
                          className={`w-full px-2 py-2 text-xs font-mono tabular-nums rounded-lg border ${inputSurfaceClass}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="event-location-input" className="block text-xs font-semibold mb-1">
                        <MapPin className="w-3 h-3 inline mr-1" aria-hidden="true" />
                        Venue / Setting
                      </label>
                      <input
                        id="event-location-input"
                        type="text"
                        required
                        value={context.location}
                        onChange={(e) => setContext({ ...context, location: e.target.value })}
                        className={`w-full px-3 py-2 text-xs rounded-lg border ${inputSurfaceClass}`}
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-semibold mb-1.5">
                        Inclusivity &amp; Dietary Tags
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {INCLUSIVITY_TAGS.map((tag) => {
                          const selected = context.inclusivityTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleToggleDietaryTag(tag)}
                              aria-pressed={selected}
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border transition-colors cursor-pointer ${
                                selected
                                  ? highContrast
                                    ? 'bg-amber-400 text-slate-950 border-amber-300 font-semibold'
                                    : isDark
                                    ? 'bg-cyan-400 text-slate-950 border-cyan-400 font-semibold'
                                    : 'bg-slate-900 text-white border-slate-900 font-semibold'
                                  : 'opacity-75 hover:opacity-100 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {selected && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                              <span>{tag}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="submit"
                        disabled={isGenerating || cooldownRemaining > 0}
                        className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 ${
                          highContrast
                            ? 'bg-amber-400 text-slate-950'
                            : isDark
                            ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {isGenerating
                            ? 'Running Agent Trio...'
                            : cooldownRemaining > 0
                            ? `Cooldown (${cooldownRemaining}s)`
                            : 'Generate Checked Plan'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('plan')}
                        className="inline-flex items-center gap-1 px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span>Open Budget &amp; Schedule</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                </section>

                {/* Right Column: Unified Interactive Agent Trio Command Chat */}
                <div className="lg:col-span-7 flex flex-col">
                  <AgentCommandChat
                    messages={chatMessages}
                    aiMode={preferences.aiMode}
                    hasByokKey={Boolean(byokKey.trim())}
                    isProcessing={isGenerating}
                    isDark={isDark}
                    highContrast={highContrast}
                    onSendCommand={handleSendChatCommand}
                    onOpenByokModal={() => setIsByokModalOpen(true)}
                  />
                </div>
              </div>

              {/* Live Agent Trio Pipeline Summary */}
              <AgentTrioPanel
                steps={blueprint.agentTrioLog || []}
                isDark={isDark}
                highContrast={highContrast}
                onRunZeroCostAudit={() => {
                  const res = executeAgentTrioPipeline(context, { simulateDraftAudit: true });
                  setBlueprint(res.blueprint);
                  setStatusMessage(
                    `Agent Trio ($0 Mode): Devil's Advocate caught ${res.issuesCaughtCount} defects and Workhorse fixed ${res.issuesFixedCount}/${res.issuesCaughtCount}.`
                  );
                }}
              />

              {/* Compact Quick-Glance Metrics Strip */}
              <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 text-xs ${cardSurfaceClass}`}>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span>
                    Cap: <strong>{formatCurrencyAmount(context.totalBudget, preferences.defaultCurrency)}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Milestones: <strong>{blueprint.timeline.length}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Checklist Vendors: <strong>{blueprint.vendors.length}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Inputs sanitized inside &lt;event_context&gt;</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('vendors_ideas')}
                  className="font-semibold underline cursor-pointer"
                >
                  View Checklist &amp; Creative Ideas →
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'plan' && (
            <motion.div
              key="tab-plan"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <BudgetModule
                categories={blueprint.budgetBreakdown}
                totalBudget={context.totalBudget}
                guestCount={context.guestCount}
                currency={preferences.defaultCurrency}
                highContrast={highContrast || isDark}
                onUpdateCategories={(next: BudgetCategoryItem[]) =>
                  setBlueprint((prev) => ({ ...prev, budgetBreakdown: next }))
                }
                onUpdateTotalBudget={handleUpdateTotalBudget}
                onResetBudget={() => {
                  const fresh = generateDeterministicFallbackBlueprint(context);
                  setBlueprint((prev) => ({ ...prev, budgetBreakdown: fresh.budgetBreakdown }));
                }}
              />
              <TimelineModule
                blueprint={blueprint}
                highContrast={highContrast || isDark}
                onUpdateTimeline={(next: TimelineMilestone[]) =>
                  setBlueprint((prev) => ({ ...prev, timeline: next }))
                }
              />
            </motion.div>
          )}

          {activeTab === 'vendors_ideas' && (
            <motion.div
              key="tab-vendors-ideas"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <VendorModule
                vendors={blueprint.vendors}
                currency={preferences.defaultCurrency}
                highContrast={highContrast || isDark}
                onUpdateVendors={(next: VendorChecklistItem[]) =>
                  setBlueprint((prev) => ({ ...prev, vendors: next }))
                }
              />
              <IdeaStudioModule
                ideas={blueprint.ideas}
                currency={preferences.defaultCurrency}
                highContrast={highContrast || isDark}
              />
            </motion.div>
          )}

          {activeTab === 'projects' && (
            <motion.div
              key="tab-projects"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProjectsAndPrefsPanel
                projects={projects}
                preferences={preferences}
                pendingSyncCount={pendingSyncCount}
                isDark={isDark}
                highContrast={highContrast}
                onSaveCurrentAsProject={handleSaveCurrentAsProject}
                onLoadProject={handleLoadProject}
                onRenameProject={handleRenameProject}
                onDuplicateProject={handleDuplicateProject}
                onDeleteProject={handleDeleteProject}
                onUpdatePreferences={handleUpdatePreferences}
                onFlushSyncQueue={handleFlushSyncQueue}
                currentEventName={context.eventName}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ByokSettingsModal
        isOpen={isByokModalOpen}
        aiMode={preferences.aiMode}
        apiKey={byokKey}
        isDark={isDark}
        highContrast={highContrast}
        onSaveSettings={handleSaveByokSettings}
        onClose={() => setIsByokModalOpen(false)}
      />

      <DiagnosticsModal
        isOpen={isDiagnosticsOpen}
        highContrast={highContrast || isDark}
        onClose={() => setIsDiagnosticsOpen(false)}
      />
    </motion.div>
  );
}
