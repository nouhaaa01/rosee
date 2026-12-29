import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Skeleton } from '../ui/Loader.jsx';
import {
  USD_TO_MAD_RATE,
  fetchExternalMakeupProducts,
  getMakeupImportId,
  importMakeupProducts,
} from '../../services/makeupApiService.js';
import {
  fetchExternalSkincareProducts,
  getSkincareImportId,
  importSkincareProducts,
} from '../../services/skincareApiService.js';
import { confirmAction } from '../../utils/confirmDialog.js';
import { ThemeProductImage } from '../storefront/ThemeProductImage.jsx';

/**
 * Modale d'aperçu et d'importation dédiée à un univers ('makeup' ou 'skincare') :
 * - Make-up  -> GET /api/makeup/external
 * - Skincare -> GET /api/skincare/external
 */
export function DummyJsonImportModal({
  isOpen,
  onClose,
  universe = 'skincare',
  existingProductIds = [],
  onImported,
}) {
  const { t, formatPrice } = useI18n();
  const { showToast } = useToast();

  const isMakeup = universe === 'makeup';
  const endpointPath = isMakeup ? '/api/makeup/external' : '/api/skincare/external';

  const [items, setItems] = useState([]);
  const [sourceLabel, setSourceLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [importing, setImporting] = useState(false);

  const existingSet = useMemo(() => new Set(existingProductIds), [existingProductIds]);

  const getImportId = useCallback(
    (item) => (isMakeup ? getMakeupImportId(item) : getSkincareImportId(item)),
    [isMakeup]
  );

  const loadApiProducts = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError('');
      try {
        const payload = isMakeup
          ? await fetchExternalMakeupProducts({ refresh })
          : await fetchExternalSkincareProducts({ refresh });
        const list = Array.isArray(payload?.items) ? payload.items : [];
        setItems(list);
        setSourceLabel(payload?.source || endpointPath);
        const initialSelected = new Set(
          list
            .filter((item) => !existingSet.has(getImportId(item)))
            .slice(0, 6)
            .map((item) => item.id)
        );
        setSelectedIds(initialSelected);
      } catch {
        setError(t('admin.apiImport.loadError'));
      } finally {
        setLoading(false);
      }
    },
    [isMakeup, endpointPath, existingSet, getImportId, t]
  );

  useEffect(() => {
    if (isOpen) {
      loadApiProducts(false);
    }
  }, [isOpen, universe, loadApiProducts]);

  const importableItems = useMemo(
    () => items.filter((item) => !existingSet.has(getImportId(item))),
    [items, existingSet, getImportId]
  );

  const toggleItem = (apiId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(apiId)) next.delete(apiId);
      else next.add(apiId);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (selectedIds.size === importableItems.length && importableItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(importableItems.map((item) => item.id)));
    }
  };

  const handleConfirmImport = async () => {
    const toImport = importableItems.filter((item) => selectedIds.has(item.id));
    if (toImport.length === 0) {
      showToast(t('admin.apiImport.noneSelected'), 'error');
      return;
    }

    const confirmed = await confirmAction({
      title: t('admin.apiImport.confirmTitle'),
      text: t('admin.apiImport.confirmText', { count: toImport.length }),
      confirmText: t('admin.dialogs.confirmBtn'),
      cancelText: t('admin.dialogs.cancelBtn'),
      danger: false,
    });
    if (!confirmed) return;

    setImporting(true);
    try {
      const result = isMakeup
        ? importMakeupProducts(toImport)
        : importSkincareProducts(toImport);
      showToast(
        t('admin.apiImport.successToast', { count: result.importedCount }),
        'success'
      );
      onImported?.();
      onClose();
    } finally {
      setImporting(false);
    }
  };

  const allSelected =
    importableItems.length > 0 && selectedIds.size === importableItems.length;

  const modalTitle = isMakeup
    ? t('admin.apiImport.makeupTitle')
    : t('admin.apiImport.skincareTitle');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      maxWidth="max-w-4xl"
      flexLayout={true}
    >
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {/* En-tête de sélection + endpoint actif */}
        <div
          className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="flex flex-col gap-1 min-w-0">
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apiImport.subtitle', { rate: USD_TO_MAD_RATE })}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span
                className="px-2 py-0.5 border"
                style={{
                  borderColor: 'var(--color-border)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                GET {endpointPath}
              </span>
              {sourceLabel && (
                <span style={{ color: 'var(--color-text-muted)' }}>
                  {t('admin.apiImport.sourceLabel')}: {sourceLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => loadApiProducts(true)}
              disabled={loading}
              className="px-3 py-1.5 border text-xs uppercase tracking-[0.12em] whitespace-nowrap hover:opacity-80 disabled:opacity-50"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <i className="bi bi-arrow-clockwise me-1.5" aria-hidden="true" />
              {t('admin.apiImport.refresh')}
            </button>
            {!loading && !error && importableItems.length > 0 && (
              <>
                <span className="text-xs tabular-nums" style={{ color: 'var(--color-text-muted)' }}>
                  {t('admin.apiImport.selectedCount', { count: selectedIds.size })}
                </span>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="px-3 py-1.5 border text-xs uppercase tracking-[0.12em] whitespace-nowrap hover:opacity-80"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  {allSelected ? t('admin.apiImport.deselectAll') : t('admin.apiImport.selectAll')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Liste des produits API avec scroll indépendant */}
        <div data-lenis-prevent className="flex-1 min-h-0 overflow-y-auto overscroll-contain pe-1">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="border p-3.5 flex items-center gap-3.5"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  <Skeleton className="w-16 h-16 shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-12 text-center flex flex-col items-center gap-4">
              <p className="text-sm" style={{ color: 'var(--color-danger)' }}>
                {error}
              </p>
              <Button variant="secondary" size="sm" onClick={() => loadApiProducts(true)}>
                {t('admin.apiImport.retry')}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pb-2">
              {items.map((item) => {
                const alreadyImported = existingSet.has(getImportId(item));
                const checked = selectedIds.has(item.id);
                const checkboxId = `api-item-${universe}-${item.id}`;

                return (
                  <label
                    key={item.id}
                    htmlFor={checkboxId}
                    className={`border p-3.5 flex items-center gap-3.5 transition-colors ${
                      alreadyImported ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                    style={{
                      borderColor:
                        checked && !alreadyImported
                          ? 'var(--color-text)'
                          : 'var(--color-border)',
                      backgroundColor:
                        checked && !alreadyImported
                          ? 'var(--color-surface)'
                          : 'var(--color-surface-elevated)',
                    }}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={alreadyImported ? false : checked}
                      disabled={alreadyImported}
                      onChange={() => toggleItem(item.id)}
                      className="w-4 h-4 accent-current shrink-0"
                    />

                    <div
                      className="w-16 h-16 border overflow-hidden shrink-0"
                      style={{
                        borderColor: 'var(--color-border)',
                        backgroundColor: 'var(--color-surface)',
                      }}
                    >
                      <ThemeProductImage
                        src={item.previewImage}
                        universe={universe}
                        shadeHex={item.productColors?.[0]?.hex || null}
                        alt={item.title}
                        loading="lazy"
                        cutoutPaddingClass="p-1.5"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <span className="font-medium text-sm truncate">{item.title}</span>
                      <span
                        className="text-xs truncate"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {item.brand || t('brand')} · {item.category}
                      </span>
                      <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                        <span className="font-medium tabular-nums">
                          {formatPrice(item.madPrice)}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{ color: 'var(--color-text-muted)' }}
                        >
                          {alreadyImported
                            ? t('admin.apiImport.alreadyImported')
                            : `${t('admin.apiImport.ratingLabel')} ${Number(item.rating || 4.5).toFixed(1)}/5`}
                        </span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Pied de modale fixe */}
        <div
          className="shrink-0 pt-4 border-t flex items-center justify-end gap-3"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={importing}
            disabled={loading || Boolean(error) || selectedIds.size === 0}
            onClick={handleConfirmImport}
          >
            {t('admin.apiImport.importBtn', { count: selectedIds.size })}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
