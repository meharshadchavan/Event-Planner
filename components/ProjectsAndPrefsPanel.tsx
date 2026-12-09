'use client';

import React, { useState } from 'react';
import {
  FolderPlus,
  FolderOpen,
  Copy,
  Trash2,
  Pencil,
  Check,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import type {
  CurrencyCode,
  EventCategoryType,
  SavedEventProject,
  ThemeMode,
  UserPreferences,
} from '@/types/event';
import { CURRENCY_CONFIG, EVENT_CATEGORIES } from '@/lib/constants';
import { formatCurrencyAmount } from '@/lib/utils';

interface ProjectsAndPrefsPanelProps {
  projects: SavedEventProject[];
  preferences: UserPreferences;
  pendingSyncCount: number;
  isDark: boolean;
  highContrast: boolean;
  onSaveCurrentAsProject: (name: string) => void;
  onLoadProject: (project: SavedEventProject) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDuplicateProject: (project: SavedEventProject) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdatePreferences: (next: UserPreferences) => void;
  onFlushSyncQueue: () => void;
  currentEventName: string;
}

export default function ProjectsAndPrefsPanel({
  projects,
  preferences,
  pendingSyncCount,
  isDark,
  highContrast,
  onSaveCurrentAsProject,
  onLoadProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onUpdatePreferences,
  onFlushSyncQueue,
  currentEventName,
}: ProjectsAndPrefsPanelProps) {
  const [newProjectName, setNewProjectName] = useState(currentEventName);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = newProjectName.trim() || currentEventName;
    onSaveCurrentAsProject(targetName);
  };

  const cardSurface = highContrast
    ? 'bg-slate-900 border-slate-700 text-white'
    : isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';

  const inputSurface =
    highContrast || isDark
      ? 'bg-slate-950 border-slate-700 text-white'
      : 'bg-slate-50 border-slate-300 text-slate-900';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Custom Projects Repository CRUD */}
      <section aria-labelledby="projects-crud-heading" className={`lg:col-span-7 rounded-xl border p-6 ${cardSurface}`}>
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h2
              id="projects-crud-heading"
              className="text-xl font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
            >
              Custom Projects Vault (Local + Cloud Sync Queue)
            </h2>
            <p className="text-xs opacity-75 mt-0.5">
              Save, load, edit, duplicate, and delete event blueprints offline or synced to Firestore.
            </p>
          </div>

          <button
            type="button"
            onClick={onFlushSyncQueue}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              highContrast
                ? 'border-amber-400 text-amber-300'
                : isDark
                ? 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sync Queue ({pendingSyncCount})</span>
          </button>
        </div>

        {/* Create Project Form */}
        <form onSubmit={handleSaveNew} className="mt-4 flex flex-wrap items-center gap-2.5">
          <label htmlFor="save-project-name" className="sr-only">
            Project Name
          </label>
          <input
            id="save-project-name"
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Name this saved event project..."
            className={`flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border ${inputSurface}`}
          />
          <button
            type="submit"
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              highContrast
                ? 'bg-amber-400 text-slate-950'
                : isDark
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-900 text-white'
            }`}
          >
            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Current Plan</span>
          </button>
        </form>

        {/* Saved Projects List */}
        {projects.length === 0 ? (
          <div className="py-10 text-center text-xs opacity-75">
            No custom saved projects yet. Save your active plan above to manage versions offline or in the cloud.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800">
            {projects.map((proj) => {
              const isEditing = editingId === proj.id;
              return (
                <div
                  key={proj.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label="Edit project name"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className={`px-2.5 py-1 text-xs rounded border w-full max-w-xs ${inputSurface}`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingName.trim()) {
                              onRenameProject(proj.id, editingName.trim());
                            }
                            setEditingId(null);
                          }}
                          aria-label="Save project name"
                          className="p-1.5 rounded bg-emerald-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <h3 className="text-sm font-semibold truncate">{proj.name}</h3>
                        <p className="text-xs opacity-75 font-mono tabular-nums mt-0.5">
                          {proj.blueprint.context.eventType.replace('_', ' ').toUpperCase()} ·{' '}
                          {proj.blueprint.context.eventDate} ·{' '}
                          {formatCurrencyAmount(
                            proj.blueprint.context.totalBudget,
                            preferences.defaultCurrency
                          )}{' '}
                          · {proj.synced ? 'Cloud Synced' : 'Queued Offline'}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadProject(proj)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Load</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(proj.id);
                        setEditingName(proj.name);
                      }}
                      aria-label={`Edit ${proj.name}`}
                      className="p-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(proj)}
                      aria-label={`Duplicate ${proj.name}`}
                      className="p-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      aria-label={`Delete ${proj.name}`}
                      className="p-1.5 text-xs rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: User Personalization & Preferences CRUD */}
      <section aria-labelledby="prefs-crud-heading" className={`lg:col-span-5 rounded-xl border p-6 ${cardSurface}`}>
        <div className="flex items-center gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <Sliders className="w-5 h-5 opacity-80" aria-hidden="true" />
          <div>
            <h2
              id="prefs-crud-heading"
              className="text-xl font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display), Georgia, serif' }}
            >
              Personalization &amp; Preferences
            </h2>
            <p className="text-xs opacity-75 mt-0.5">
              Saved automatically to your Local &amp; Cloud Repository.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4 text-xs">
          {/* Theme Mode */}
          <div>
            <span className="block font-semibold mb-2">Theme Mode</span>
            <div className="grid grid-cols-3 gap-2">
              {(['light', 'dark', 'high-contrast'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdatePreferences({ ...preferences, themeMode: mode })}
                  aria-pressed={preferences.themeMode === mode}
                  className={`py-2 px-2.5 rounded-lg border font-medium capitalize cursor-pointer ${
                    preferences.themeMode === mode
                      ? 'border-cyan-500 bg-cyan-500/15 font-semibold'
                      : 'border-slate-300 dark:border-slate-700 opacity-75 hover:opacity-100'
                  }`}
                >
                  {mode.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>

          {/* Default Currency */}
          <div>
            <label htmlFor="pref-currency" className="block font-semibold mb-1.5">
              Default Currency
            </label>
            <select
              id="pref-currency"
              value={preferences.defaultCurrency}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  defaultCurrency: e.target.value as CurrencyCode,
                })
              }
              className={`w-full px-3 py-2 rounded-lg border font-mono ${inputSurface}`}
            >
              {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_CONFIG[code].label}
                </option>
              ))}
            </select>
          </div>

          {/* Font Scale */}
          <div>
            <label htmlFor="pref-font-scale" className="block font-semibold mb-1.5">
              Accessibility Text Size
            </label>
            <select
              id="pref-font-scale"
              value={preferences.fontScale}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  fontScale: e.target.value as UserPreferences['fontScale'],
                })
              }
              className={`w-full px-3 py-2 rounded-lg border ${inputSurface}`}
            >
              <option value="normal">100% Standard</option>
              <option value="large">110% Large</option>
              <option value="xlarge">120% Extra Large</option>
            </select>
          </div>

          {/* Default Event Archetype */}
          <div>
            <label htmlFor="pref-event-type" className="block font-semibold mb-1.5">
              Default Starter Event Type
            </label>
            <select
              id="pref-event-type"
              value={preferences.defaultEventType}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  defaultEventType: e.target.value as EventCategoryType,
                })
              }
              className={`w-full px-3 py-2 rounded-lg border ${inputSurface}`}
            >
              {EVENT_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </div>
  );
}
