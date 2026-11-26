import { Eye, HelpCircle, Sparkles, Type, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface AccessibilityDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function AccessibilityDrawer({
  open,
  onClose,
}: AccessibilityDrawerProps) {
  const { accessibility, updateAccessibility } = useAuth();

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a11y-drawer-title"
    >
      <div className="kith-surface flex h-full w-full max-w-md flex-col justify-between border-l border-slate-200 bg-white p-6 shadow-xl">
        <div className="space-y-6 overflow-y-auto">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2
                id="a11y-drawer-title"
                className="text-xl font-semibold text-slate-900"
              >
                Reading & Comfort Settings
              </h2>
              <p className="kith-muted mt-1 text-sm text-slate-600">
                Adjust text size, contrast, and plain-language guidance to suit
                your comfort.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close accessibility settings"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="kith-surface rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Type className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-medium text-slate-900">
                      Larger Reading Text
                    </p>
                    <p className="kith-muted mt-0.5 text-sm text-slate-600">
                      Increases body copy and button text across every screen.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accessibility.fontScale === 'large'}
                  onClick={() =>
                    void updateAccessibility({
                      fontScale:
                        accessibility.fontScale === 'large'
                          ? 'standard'
                          : 'large',
                    })
                  }
                  className={`min-h-[44px] min-w-[72px] shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    accessibility.fontScale === 'large'
                      ? 'bg-teal-700 text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {accessibility.fontScale === 'large' ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="kith-surface rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Eye className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-medium text-slate-900">
                      High Contrast Outlines
                    </p>
                    <p className="kith-muted mt-0.5 text-sm text-slate-600">
                      Strengthens text contrast and darkens borders for easier
                      scanning.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accessibility.highContrast}
                  onClick={() =>
                    void updateAccessibility({
                      highContrast: !accessibility.highContrast,
                    })
                  }
                  className={`min-h-[44px] min-w-[72px] shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    accessibility.highContrast
                      ? 'bg-teal-700 text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {accessibility.highContrast ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="kith-surface rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-medium text-slate-900">
                      Plain-Language Hints
                    </p>
                    <p className="kith-muted mt-0.5 text-sm text-slate-600">
                      Displays simple step-by-step explanations below charts and
                      controls.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accessibility.plainLanguage}
                  onClick={() =>
                    void updateAccessibility({
                      plainLanguage: !accessibility.plainLanguage,
                    })
                  }
                  className={`min-h-[44px] min-w-[72px] shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    accessibility.plainLanguage
                      ? 'bg-teal-700 text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {accessibility.plainLanguage ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="kith-surface rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-medium text-slate-900">Reduced Motion</p>
                    <p className="kith-muted mt-0.5 text-sm text-slate-600">
                      Disables transition animations across charts and drawers.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accessibility.reducedMotion}
                  onClick={() =>
                    void updateAccessibility({
                      reducedMotion: !accessibility.reducedMotion,
                    })
                  }
                  className={`min-h-[44px] min-w-[72px] shrink-0 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                    accessibility.reducedMotion
                      ? 'bg-teal-700 text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {accessibility.reducedMotion ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
