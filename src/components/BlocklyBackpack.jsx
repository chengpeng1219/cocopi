import { BookMarked, Code2, Download, Save, Trash2, X } from 'lucide-react';
import { useI18n } from '../lib/i18n.jsx';
import { buttonStyles, cx } from './ui.jsx';

export default function BlocklyBackpack({
  open,
  items,
  busy = false,
  notice = null,
  onClose,
  onSaveProgram,
  onInsert,
  onDelete
}) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-[#142033]/28 backdrop-blur-[1px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="blockly-backpack-title"
        className="flex h-full w-full max-w-[420px] flex-col border-l border-line bg-surface shadow-[-14px_0_40px_rgba(20,32,51,0.16)]"
      >
        <header className="flex min-h-16 items-center gap-3 border-b border-line px-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
            <BookMarked aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="blockly-backpack-title" className="text-[16px] font-semibold text-ink">
              {t('backpack.title')}
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-dim">
              {t('backpack.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-2 text-ink-dim hover:bg-surface-sunken hover:text-ink"
            aria-label={t('backpack.close')}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </header>

        <div className="border-b border-line px-4 py-3">
          <button
            type="button"
            onClick={onSaveProgram}
            disabled={busy}
            className={cx(buttonStyles.primary, 'w-full')}
          >
            <Save aria-hidden="true" className="h-4 w-4" />
            {t('backpack.saveProgram')}
          </button>
          {notice?.text && (
            <p
              className={cx(
                'mt-2 rounded-[6px] border px-2.5 py-2 text-[11px]',
                notice.tone === 'error'
                  ? 'border-danger-line bg-danger-soft text-danger'
                  : 'border-ok-line bg-ok-soft text-ok'
              )}
              role="status"
            >
              {notice.text}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {items.length === 0 ? (
            <div className="flex h-full min-h-64 flex-col items-center justify-center px-8 text-center">
              <BookMarked aria-hidden="true" className="h-10 w-10 text-line-strong" />
              <p className="mt-4 text-[14px] font-semibold text-ink-soft">
                {t('backpack.empty')}
              </p>
              <p className="mt-1 text-[12px] leading-5 text-ink-dim">
                {t('backpack.emptyHint')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const Icon = item.kind === 'program' ? Code2 : BookMarked;
                return (
                  <article
                    key={item.id}
                    className="rounded-[8px] border border-line bg-paper p-3"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-surface text-accent">
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <h3 className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-5 text-ink">
                            {item.name}
                          </h3>
                          <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
                            {t(
                              item.kind === 'program'
                                ? 'backpack.program'
                                : 'backpack.block'
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-ink-dim">
                          {item.blockCount
                            ? t('backpack.blockCount', {
                                count: item.blockCount
                              })
                            : item.rootType || t('backpack.savedItem')}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-ink-dim">
                          {new Date(item.updatedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInsert(item)}
                        disabled={busy}
                        className={buttonStyles.secondary}
                      >
                        <Download aria-hidden="true" className="h-3.5 w-3.5" />
                        {t('backpack.insert')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item)}
                        disabled={busy}
                        className={buttonStyles.dangerSoft}
                        aria-label={t('backpack.delete')}
                        title={t('backpack.delete')}
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
