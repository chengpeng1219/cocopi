import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Code2,
  Copy,
  Download,
  Loader2,
  Lock,
  Pencil,
  RadioTower,
  Send,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';
import { cx } from './ui.jsx';

const INSPECTOR_TABS = [
  {
    id: 'python',
    labelKey: 'blockly.pythonSource',
    panelId: 'blockly-python-source',
    Icon: Code2
  },
  {
    id: 'terminal',
    labelKey: 'blockly.terminal',
    panelId: 'blockly-terminal',
    Icon: Terminal
  },
  {
    id: 'serial',
    labelKey: 'blockly.serialData',
    panelId: 'blockly-serial-data',
    Icon: RadioTower
  }
];

const LIGHT_LOG_TONE_CLASS = {
  error: 'text-danger',
  success: 'text-ok',
  cmd: 'text-warn font-semibold',
  device: 'text-ink',
  info: 'text-accent'
};

function LogRows({ logs, emptyText }) {
  const { t } = useI18n();
  if (!logs.length) {
    return <span className="text-ink-dim">{emptyText || t('blockly.noOutput')}</span>;
  }

  return logs.map((log, index) => (
    <div key={`${log.time}-${index}`} className="break-all">
      <span className="mr-2 text-ink-dim">[{log.time}]</span>
      <span className={LIGHT_LOG_TONE_CLASS[log.type] || LIGHT_LOG_TONE_CLASS.device}>
        {log.text}
      </span>
    </div>
  ));
}

export default function BlocklyInspectorPanel({
  code,
  codeEditable,
  onCodeChange,
  onCodeKeyDown,
  onConvertCodeToBlocks,
  isConvertingCode,
  onDownloadPython,
  onCopy,
  copied,
  onToggleCodeEditable,
  terminalLogs = [],
  terminalContainerRef,
  serialLogs = [],
  deviceCwd,
  replInput,
  onReplInputChange,
  onSendCommand,
  onClearLogs,
  onClosePanel
}) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState('python');
  const codeScrollRef = useRef(null);
  const lineNumbersRef = useRef(null);
  const serialContainerRef = useRef(null);
  const codeLineCount = useMemo(
    () => Math.max(1, String(code || '').split('\n').length),
    [code]
  );

  useEffect(() => {
    const container =
      activeTab === 'terminal'
        ? terminalContainerRef?.current
        : activeTab === 'serial'
          ? serialContainerRef.current
          : null;
    if (container) container.scrollTop = container.scrollHeight;
  }, [activeTab, serialLogs, terminalContainerRef, terminalLogs]);

  const activeDefinition =
    INSPECTOR_TABS.find((tab) => tab.id === activeTab) || INSPECTOR_TABS[0];

  const handleCodeScroll = (event) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
    }
  };

  return (
    <section
      className="blockly-inspector flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-box)] border border-line bg-surface"
      aria-label={t('blockly.inspectorTabs')}
    >
      <div className="flex min-h-12 shrink-0 items-center gap-1 border-b border-line bg-surface-sunken px-2">
        <div
          role="tablist"
          aria-label={t('blockly.inspectorTabs')}
          className="console-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {INSPECTOR_TABS.map(({ id, labelKey, panelId, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                id={`blockly-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                onClick={() => setActiveTab(id)}
                className={cx(
                  'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-[6px] px-2 text-[11px] font-semibold transition-colors',
                  selected
                    ? 'bg-surface text-ink shadow-sm ring-1 ring-line'
                    : 'text-ink-soft hover:bg-surface hover:text-ink'
                )}
              >
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">{t(labelKey)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {activeTab === 'python' && (
            <>
              <button
                type="button"
                onClick={onConvertCodeToBlocks}
                disabled={isConvertingCode || !String(code || '').trim()}
                aria-label={t('blockly.codeToBlocks')}
                title={t('blockly.codeToBlocks')}
                className="inline-flex items-center justify-center rounded-[5px] p-1.5 text-ink-soft hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isConvertingCode ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin"
                  />
                ) : (
                  <ArrowLeftRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={onDownloadPython}
                aria-label={t('blockly.downloadPython')}
                title={t('blockly.downloadPython')}
                className="rounded-[5px] p-1.5 text-ink-soft hover:bg-surface-sunken hover:text-ink"
              >
                <Download aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onCopy}
                aria-label={copied ? t('blockly.copied') : t('blockly.copy')}
                title={copied ? t('blockly.copied') : t('blockly.copy')}
                className="rounded-[5px] p-1.5 text-ink-soft hover:bg-surface-sunken hover:text-ink"
              >
                {copied ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onToggleCodeEditable}
                aria-pressed={codeEditable}
                aria-label={
                  codeEditable ? t('blockly.readOnly') : t('blockly.editable')
                }
                title={
                  codeEditable ? t('blockly.readOnly') : t('blockly.editable')
                }
                className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-1.5 text-[10px] font-semibold text-ink-soft hover:bg-surface-sunken hover:text-ink"
              >
                {codeEditable ? (
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                ) : (
                  <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span
                  className={cx(
                    'relative h-4 w-8 rounded-full transition-colors',
                    codeEditable ? 'bg-accent' : 'bg-line-strong'
                  )}
                >
                  <span
                    className={cx(
                      'absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform',
                      codeEditable ? 'translate-x-[18px]' : 'translate-x-0.5'
                    )}
                  />
                </span>
              </button>
            </>
          )}

          {activeTab !== 'python' && (
            <button
              type="button"
              onClick={onClearLogs}
              aria-label={t('blockly.clear')}
              title={t('blockly.clear')}
              className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-1.5 text-[10px] font-semibold text-ink-soft hover:bg-surface hover:text-ink"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t('blockly.clear')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClosePanel}
            aria-label={t('blockly.hideCode')}
            title={t('blockly.hideCode')}
            className="rounded-[5px] p-1.5 text-ink-soft hover:bg-surface hover:text-ink"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {activeTab === 'python' && (
          <div
            id="blockly-python-source"
            role="tabpanel"
            aria-labelledby="blockly-tab-python"
            className="flex h-full min-h-0"
          >
            <div
              ref={lineNumbersRef}
              data-python-line-numbers="true"
              aria-hidden="true"
              className="shrink-0 select-none overflow-hidden border-r border-line bg-surface-sunken py-3 text-right font-mono text-[11px] leading-relaxed text-ink-dim"
              style={{
                width: `${Math.max(2, String(codeLineCount).length) + 1}ch`
              }}
            >
              {Array.from({ length: codeLineCount }, (_, index) => (
                <div
                  key={index}
                  data-python-line-number={index + 1}
                  className="pr-2"
                >
                  {index + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={codeScrollRef}
              value={code || ''}
              onChange={onCodeChange}
              onKeyDown={onCodeKeyDown}
              onScroll={handleCodeScroll}
              readOnly={!codeEditable}
              spellCheck={false}
              wrap="off"
              aria-label={t('blockly.pythonSource')}
              aria-readonly={!codeEditable}
              className="blockly-python-area console-scroll h-full min-h-0 min-w-0 flex-1 resize-none bg-white px-3 py-3 font-mono text-[11px] leading-relaxed text-ink outline-none placeholder:text-ink-dim read-only:cursor-default"
              placeholder={t('blockly.codePlaceholder')}
            />
          </div>
        )}

        {activeTab === 'terminal' && (
          <div
            id="blockly-terminal"
            role="tabpanel"
            aria-labelledby="blockly-tab-terminal"
            className="flex h-full min-h-0 flex-col"
          >
            <div
              ref={terminalContainerRef}
              className="console-scroll min-h-0 flex-1 overflow-y-auto bg-surface px-3 py-2 font-mono text-[11px] leading-relaxed text-ink"
              role="log"
              aria-live="polite"
            >
              <LogRows logs={terminalLogs} emptyText={t('blockly.noOutput')} />
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onSendCommand();
              }}
              className="flex shrink-0 items-center gap-2 border-t border-line bg-surface-sunken px-3 py-2"
            >
              <span className="shrink-0 font-mono text-[11px] font-bold text-accent">
                root@cocopi:{deviceCwd}#
              </span>
              <input
                value={replInput}
                onChange={(event) => onReplInputChange(event.target.value)}
                placeholder={t('blockly.shellPlaceholder')}
                aria-label={t('blockly.shellAria')}
                className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-ink outline-none placeholder:text-ink-dim"
              />
              <button
                type="submit"
                aria-label={t('blockly.sendCommand')}
                className="rounded-[5px] bg-accent p-1.5 text-white"
              >
                <Send aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {activeTab === 'serial' && (
          <div
            id="blockly-serial-data"
            role="tabpanel"
            aria-labelledby="blockly-tab-serial"
            className="flex h-full min-h-0 flex-col bg-surface"
          >
            <div
              ref={serialContainerRef}
              className="console-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed"
              role="log"
              aria-live="polite"
              aria-label={t('blockly.serialData')}
            >
              <LogRows
                logs={serialLogs}
                emptyText={t('blockly.noSerialData')}
              />
            </div>
          </div>
        )}
      </div>

      <span className="sr-only">{t(activeDefinition.labelKey)}</span>
    </section>
  );
}
