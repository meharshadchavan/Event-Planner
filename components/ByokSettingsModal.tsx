'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { KeyRound, X, Eye, EyeOff, Wifi, WifiOff, CheckCircle2, Trash2 } from 'lucide-react';
import type { AiMode } from '@/types/event';

interface ByokSettingsModalProps {
  isOpen: boolean;
  aiMode: AiMode;
  apiKey: string;
  isDark: boolean;
  highContrast: boolean;
  onSaveSettings: (nextMode: AiMode, nextKey: string) => void;
  onClose: () => void;
}

export default function ByokSettingsModal({
  isOpen,
  aiMode,
  apiKey,
  isDark,
  highContrast,
  onSaveSettings,
  onClose,
}: ByokSettingsModalProps) {
  const [selectedMode, setSelectedMode] = useState<AiMode>(aiMode);
  const [keyInput, setKeyInput] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setSelectedMode(aiMode);
    setKeyInput(apiKey);
  }, [aiMode, apiKey, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKey = keyInput.trim();
    const effectiveMode =
      selectedMode === 'byok_online' && cleanedKey.length > 0 ? 'byok_online' : selectedMode;
    onSaveSettings(effectiveMode, cleanedKey);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="byok-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`w-full max-w-lg rounded-2xl border p-6 shadow-2xl ${
              highContrast
                ? 'bg-slate-950 border-slate-600 text-white'
                : isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                <div>
                  <h2 id="byok-modal-title" className="text-base font-bold">
                    AI Engine Mode &amp; Bring-Your-Own-Key (BYOK)
                  </h2>
                  <p className="text-xs opacity-75 mt-0.5">
                    Connect your Gemini API key for live Agent Trio reasoning, or use Offline Deterministic Regex mode.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close BYOK Settings"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              {/* Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedMode('byok_online')}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedMode === 'byok_online'
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-xs">
                    <Wifi className="w-4 h-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                    <span>Online Mode (BYOK)</span>
                  </div>
                  <p className="text-[11px] opacity-75 mt-1 leading-relaxed">
                    Connects directly to Gemini Agent Trio using your own key (falls back safely if empty).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedMode('offline_deterministic')}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedMode === 'offline_deterministic'
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-xs">
                    <WifiOff className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Offline Deterministic</span>
                  </div>
                  <p className="text-[11px] opacity-75 mt-1 leading-relaxed">
                    100% local intent-driven regex &amp; 100%-balanced budget math with zero API usage.
                  </p>
                </button>
              </div>

              {/* API Key Input */}
              <div>
                <label htmlFor="byok-api-key-input" className="block text-xs font-semibold mb-1.5">
                  Gemini API Key (Stored locally in your browser only)
                </label>
                <div className="relative">
                  <input
                    id="byok-api-key-input"
                    type={showKey ? 'text' : 'password'}
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="Enter your Gemini API key"
                    className={`w-full pl-3.5 pr-20 py-2.5 text-xs font-mono rounded-xl border ${
                      highContrast || isDark
                        ? 'bg-slate-950 border-slate-700 text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {keyInput && (
                      <button
                        type="button"
                        onClick={() => setKeyInput('')}
                        aria-label="Clear API key"
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowKey((s) => !s)}
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] opacity-70 mt-1.5">
                  Your key never gets stored on our servers. If left blank, the app automatically uses our deterministic regex &amp; rules engine.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-cyan-400 text-white dark:text-slate-950 hover:opacity-90 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save AI Configuration</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
