import { useRef, useState } from 'react';
import { useI18n } from '../../context/I18nContext.jsx';
import { Button } from '../ui/Button.jsx';
import { exportElementToPdf } from '../../utils/pdfExport.js';

/**
 * Vue dédiée aux détails d'une entité :
 * - Boutons Retour, Exporter PDF (html2pdf.js), Modifier, Supprimer
 * - Fiche structurée imprimable en A4 avec prise en charge de l'arabe RTL
 */
export function EntityDetailView({
  kicker,
  title,
  pdfFilename = 'rosee-fiche.pdf',
  sections = [],
  mediaSlot = null,
  extraSlot = null,
  onBack,
  onEdit,
  onDelete,
}) {
  const { t, isRtl } = useI18n();
  const sheetRef = useRef(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportElementToPdf(sheetRef.current, pdfFilename, isRtl);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Barre d'actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" size="sm" onClick={onBack}>
          <i className={`bi ${isRtl ? 'bi-arrow-right' : 'bi-arrow-left'} me-1.5`} aria-hidden="true" />
          {t('admin.actions.backToList')}
        </Button>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" loading={exportingPdf} onClick={handleExportPdf}>
            <i className="bi bi-file-earmark-pdf me-1.5" aria-hidden="true" />
            {t('admin.actions.exportPdf')}
          </Button>
          {typeof onEdit === 'function' && (
            <Button variant="primary" size="sm" onClick={onEdit}>
              <i className="bi bi-pencil me-1.5" aria-hidden="true" />
              {t('admin.actions.edit')}
            </Button>
          )}
          {typeof onDelete === 'function' && (
            <Button variant="danger" size="sm" onClick={onDelete}>
              <i className="bi bi-trash me-1.5" aria-hidden="true" />
              {t('admin.actions.delete')}
            </Button>
          )}
        </div>
      </div>

      {/* Fiche structurée exportable en PDF */}
      <div
        ref={sheetRef}
        className="border p-6 sm:p-10"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface-elevated)',
        }}
      >
        <div
          className="pb-6 mb-8 border-b flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            {kicker && (
              <span
                className="text-[11px] uppercase tracking-[0.2em] block mb-2"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {kicker}
              </span>
            )}
            <h2 className="font-display text-2xl sm:text-3xl">{title}</h2>
          </div>
          <span className="text-xs uppercase tracking-[0.18em]" style={{ color: 'var(--color-text-muted)' }}>
            {t('brand')} · Casablanca &amp; Paris
          </span>
        </div>

        <div className={mediaSlot ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 items-start' : ''}>
          {/* Champs de métadonnées */}
          <div className={mediaSlot ? 'lg:col-span-7 flex flex-col gap-6' : 'flex flex-col gap-6'}>
            {sections.map((section) => (
              <section key={section.title} className="flex flex-col gap-3">
                <h3
                  className="text-xs uppercase tracking-[0.18em] font-semibold pb-2 border-b"
                  style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
                >
                  {section.title}
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                  {section.fields.map((item) => (
                    <div key={item.label} className={item.fullWidth ? 'sm:col-span-2' : ''}>
                      <dt
                        className="text-[11px] uppercase tracking-[0.14em] mb-1"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {item.label}
                      </dt>
                      <dd className="text-sm font-medium break-words">
                        {item.value || '—'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>

          {/* Visuel ou scène 3D (ignoré lors de l'export PDF s'il contient WebGL) */}
          {mediaSlot && (
            <div className="lg:col-span-5" data-pdf-ignore="true">
              {mediaSlot}
            </div>
          )}
        </div>

        {/* Bloc supplémentaire (articles de commande, historique client, etc.) */}
        {extraSlot && (
          <div className="mt-8 pt-6 border-t" style={{ borderColor: 'var(--color-border)' }}>
            {extraSlot}
          </div>
        )}
      </div>
    </div>
  );
}
