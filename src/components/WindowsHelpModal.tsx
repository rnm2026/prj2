import React from 'react';
import { Monitor, Usb, X } from 'lucide-react';
import { MidiDeviceInfo } from '../lib/webMidi';

interface WindowsHelpModalProps {
  isOpen: boolean;
  midiSupported: boolean;
  midiDevices: MidiDeviceInfo[];
  onConnectMidi: () => void;
  onClose: () => void;
}

export const WindowsHelpModal: React.FC<WindowsHelpModalProps> = ({
  isOpen,
  midiSupported,
  midiDevices,
  onConnectMidi,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 12, 18, 0.42)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-help-title"
    >
      <div
        className="animate-modal-enter w-full max-w-[520px] rounded-3xl border p-6 space-y-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="win-help-title"
              className="font-display text-xl font-semibold"
              style={{ color: 'var(--ink-primary)' }}
            >
              Запуск на Windows и MIDI-клавиатура
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              Работает как отдельное окно в Windows без лишних панелей браузера
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'var(--bg-surface-soft)', color: 'var(--ink-primary)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-3.5 text-sm" style={{ color: 'var(--ink-secondary)' }}>
          <div
            className="rounded-2xl p-4 border space-y-1.5"
            style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--ink-primary)' }}>
              <Monitor size={16} style={{ color: 'var(--accent)' }} />
              Как установить как приложение Windows
            </div>
            <p className="text-xs leading-relaxed">
              Откройте тренажёр в Google Chrome или Microsoft Edge на Windows. В адресной строке справа
              нажмите значок установки («Установить Неотезия — Обучение»). Программа появится на рабочем
              столе и в меню «Пуск» в отдельном окне.
            </p>
          </div>

          <div
            className="rounded-2xl p-4 border space-y-2.5"
            style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--ink-primary)' }}>
              <Usb size={16} style={{ color: 'var(--accent)' }} />
              Подключение USB MIDI-синтезатора
            </div>
            <p className="text-xs leading-relaxed">
              Подключите пианино к Windows по USB-кабелю и нажмите кнопку ниже. Режим обучения
              автоматически ждёт нажатия нужных клавиш и аккордов именно с вашего инструмента.
            </p>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium" style={{ color: 'var(--ink-primary)' }}>
                {!midiSupported
                  ? 'Этот браузер не поддерживает Web MIDI (нужен Chrome/Edge).'
                  : midiDevices.length > 0
                    ? `Подключено: ${midiDevices.map((d) => d.name).join(', ')}`
                    : 'MIDI-устройства пока не найдены'}
              </span>
              {midiSupported && (
                <button
                  type="button"
                  onClick={onConnectMidi}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-ink)',
                  }}
                >
                  Найти MIDI
                </button>
              )}
            </div>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            Также можно загружать любые свои файлы <span className="font-mono-num">.mid</span> кнопкой
            «Загрузить MIDI» на верхней панели. Все настройки, имя и тема сохраняются автоматически.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--bg-surface-soft)', color: 'var(--ink-primary)' }}
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
};
