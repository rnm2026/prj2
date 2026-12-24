import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75"
        style={{ color: 'var(--accent)' }}
      >
        <Download size={15} />
        <span className="hidden sm:inline">Оффлайн</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75"
          style={{ color: 'var(--accent)' }}
        >
          <Download size={15} />
          <span className="hidden sm:inline">Оффлайн</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(20, 12, 18, 0.42)', backdropFilter: 'blur(6px)' }}
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border p-5 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-float)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-lg font-semibold" style={{ color: 'var(--ink-primary)' }}>
                Установка оффлайн
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                Нажмите «Поделиться» в Safari и выберите «На экран “Домой”». После первого открытия
                тренажёр будет работать без интернета.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl text-sm font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                Закрыть
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
