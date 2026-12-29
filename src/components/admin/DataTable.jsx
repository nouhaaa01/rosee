import { useEffect, useId, useMemo, useState } from 'react';
import { useI18n } from '../../context/I18nContext.jsx';
import { Button } from '../ui/Button.jsx';
import { Skeleton } from '../ui/Loader.jsx';

/**
 * Tableau de données générique réutilisable pour les 5 entités admin :
 * - Recherche avec debounce (300 ms)
 * - Filtres dynamiques configurables
 * - Tri bidirectionnel (ascendant / descendant) sur les colonnes triables
 * - Pagination 10 / 25 / 50 éléments par page
 * - Export CSV et actions Détails / Modifier / Supprimer par ligne
 */
export function DataTable({
  data = [],
  columns = [],
  filters = [],
  searchFields = [],
  searchPlaceholder,
  onExportCsv,
  onCreate,
  createLabel,
  onView,
  onEdit,
  onDelete,
  onClearFilters,
  extraActions = null,
  loading = false,
  defaultSort = { key: null, direction: 'asc' },
}) {
  const { t } = useI18n();
  const searchInputId = useId();
  const pageSizeSelectId = useId();

  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortConfig, setSortConfig] = useState(defaultSort);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Debounce de 300 ms sur la recherche texte
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearch.trim().toLowerCase());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  // Réinitialise la page courante si la liste filtrée change de longueur
  useEffect(() => {
    setCurrentPage(1);
  }, [data.length, pageSize]);

  // Filtrage par recherche texte
  const searchedData = useMemo(() => {
    if (!debouncedSearch) return data;
    return data.filter((row) =>
      searchFields.some((getter) => {
        const val = typeof getter === 'function' ? getter(row) : row[getter];
        return String(val ?? '').toLowerCase().includes(debouncedSearch);
      })
    );
  }, [data, debouncedSearch, searchFields]);

  // Tri bidirectionnel des lignes filtrées
  const sortedData = useMemo(() => {
    if (!sortConfig.key) return searchedData;
    const targetCol = columns.find((c) => c.key === sortConfig.key);
    if (!targetCol) return searchedData;

    const factor = sortConfig.direction === 'asc' ? 1 : -1;
    return [...searchedData].sort((a, b) => {
      const valA = typeof targetCol.sortValue === 'function' ? targetCol.sortValue(a) : a[targetCol.key];
      const valB = typeof targetCol.sortValue === 'function' ? targetCol.sortValue(b) : b[targetCol.key];

      if (typeof valA === 'number' && typeof valB === 'number') {
        return (valA - valB) * factor;
      }
      return String(valA ?? '').localeCompare(String(valB ?? ''), undefined, { numeric: true }) * factor;
    });
  }, [searchedData, sortConfig, columns]);

  const totalItems = sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize]);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const handleResetAll = () => {
    setRawSearch('');
    setDebouncedSearch('');
    setCurrentPage(1);
    onClearFilters?.();
  };

  const fromIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const toIndex = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-col gap-5">
      {/* Barre d'outils : recherche, filtres dynamiques, export CSV, ajout */}
      <div
        className="border p-4 sm:p-5 flex flex-col gap-4"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Champ de recherche */}
          <div className="relative flex-1 max-w-md">
            <label htmlFor={searchInputId} className="sr-only">
              {searchPlaceholder || t('admin.table.searchPlaceholder')}
            </label>
            <i
              className="bi bi-search absolute top-1/2 -translate-y-1/2 start-3 text-sm pointer-events-none"
              style={{ color: 'var(--color-text-muted)' }}
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              type="search"
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder={searchPlaceholder || t('admin.table.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-2.5 text-sm border outline-none transition-colors"
              style={{
                backgroundColor: 'var(--color-surface-elevated)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text)',
              }}
            />
          </div>

          {/* Boutons API, CSV et Création */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {extraActions}
            {typeof onExportCsv === 'function' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onExportCsv(sortedData)}
                disabled={sortedData.length === 0}
              >
                <i className="bi bi-filetype-csv me-1.5" aria-hidden="true" />
                {t('admin.actions.exportCsv')}
              </Button>
            )}
            {typeof onCreate === 'function' && (
              <Button variant="primary" size="sm" onClick={onCreate}>
                <i className="bi bi-plus-lg me-1.5" aria-hidden="true" />
                {createLabel || t('admin.actions.create')}
              </Button>
            )}
          </div>
        </div>

        {/* Ligne des filtres */}
        {filters.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
            {filters.map((filter) => (
              <div key={filter.key} className="flex flex-col gap-1 min-w-[165px] flex-1 sm:flex-initial">
                <label
                  htmlFor={`filter-${filter.key}`}
                  className="text-[11px] uppercase tracking-[0.14em]"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  {filter.label}
                </label>
                <select
                  id={`filter-${filter.key}`}
                  value={filter.value}
                  onChange={(e) => filter.onChange(e.target.value)}
                  className="px-3 py-2 text-xs border outline-none"
                  style={{
                    backgroundColor: 'var(--color-surface-elevated)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                >
                  {filter.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            {typeof onClearFilters === 'function' && (
              <button
                type="button"
                onClick={handleResetAll}
                className="mt-4 px-3 py-2 text-xs uppercase tracking-[0.12em] border transition-opacity hover:opacity-75 whitespace-nowrap"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
              >
                {t('admin.actions.clearFilters')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Corps du tableau */}
      <div
        className="border overflow-hidden"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface-elevated)',
        }}
      >
        {loading ? (
          <div className="p-6 flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : totalItems === 0 ? (
          <div className="py-16 px-6 text-center flex flex-col items-center gap-3">
            <i className="bi bi-inbox text-3xl" style={{ color: 'var(--color-text-muted)' }} aria-hidden="true" />
            <h3 className="font-display text-xl">{t('admin.table.emptyTitle')}</h3>
            <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.table.emptyDesc')}
            </p>
            {typeof onClearFilters === 'function' && (
              <Button variant="secondary" size="sm" onClick={handleResetAll}>
                {t('admin.actions.clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-[0.14em]"
                  style={{
                    borderColor: 'var(--color-border)',
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text-muted)',
                  }}
                >
                  {columns.map((col) => {
                    const isSorted = sortConfig.key === col.key;
                    const alignClass = col.align === 'end' ? 'text-end' : 'text-start';
                    return (
                      <th key={col.key} className={`py-3.5 px-4 font-medium whitespace-nowrap ${alignClass}`}>
                        {col.sortable ? (
                          <button
                            type="button"
                            onClick={() => handleSort(col.key)}
                            className="inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity"
                            title={
                              isSorted && sortConfig.direction === 'asc'
                                ? t('admin.table.sortDesc')
                                : t('admin.table.sortAsc')
                            }
                          >
                            <span>{col.label}</span>
                            <i
                              className={`bi ${
                                !isSorted
                                  ? 'bi-arrow-down-up opacity-45'
                                  : sortConfig.direction === 'asc'
                                  ? 'bi-arrow-up'
                                  : 'bi-arrow-down'
                              } text-[11px]`}
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          col.label
                        )}
                      </th>
                    );
                  })}
                  {(onView || onEdit || onDelete) && (
                    <th className="py-3.5 px-4 font-medium text-end whitespace-nowrap">
                      {t('admin.table.actions')}
                    </th>
                  )}
                </tr>
              </thead>
              {/* Délégation d'événements unique sur tbody pour Voir / Modifier / Supprimer */}
              <tbody
                onClick={(event) => {
                  const actionEl = event.target.closest('[data-action]');
                  if (!actionEl) return;
                  const { action, id: rowId } = actionEl.dataset;
                  const targetRow = paginatedRows.find((r) => String(r.id) === String(rowId));
                  if (!targetRow) return;
                  if (action === 'view') onView?.(targetRow);
                  else if (action === 'edit') onEdit?.(targetRow);
                  else if (action === 'delete') onDelete?.(targetRow);
                }}
              >
                {paginatedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b last:border-b-0 transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.025]"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-3 px-4 align-middle ${col.align === 'end' ? 'text-end tabular-nums' : 'text-start'} ${col.cellClassName || ''}`}
                      >
                        {typeof col.render === 'function' ? col.render(row) : row[col.key]}
                      </td>
                    ))}

                    {(onView || onEdit || onDelete) && (
                      <td className="py-3 px-4 align-middle text-end">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onView && (
                            <button
                              type="button"
                              data-action="view"
                              data-id={row.id}
                              aria-label={`${t('admin.actions.details')} ${row.id}`}
                              title={t('admin.actions.details')}
                              className="px-2.5 py-1.5 border text-xs transition-opacity hover:opacity-75 whitespace-nowrap inline-flex items-center gap-1"
                              style={{ borderColor: 'var(--color-border)' }}
                            >
                              <i className="bi bi-eye" aria-hidden="true" />
                              <span className="hidden xl:inline">{t('admin.actions.details')}</span>
                            </button>
                          )}
                          {onEdit && (
                            <button
                              type="button"
                              data-action="edit"
                              data-id={row.id}
                              aria-label={`${t('admin.actions.edit')} ${row.id}`}
                              title={t('admin.actions.edit')}
                              className="px-2.5 py-1.5 border text-xs transition-opacity hover:opacity-75 whitespace-nowrap inline-flex items-center gap-1"
                              style={{ borderColor: 'var(--color-border)' }}
                            >
                              <i className="bi bi-pencil" aria-hidden="true" />
                              <span className="hidden xl:inline">{t('admin.actions.edit')}</span>
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              data-action="delete"
                              data-id={row.id}
                              aria-label={`${t('admin.actions.delete')} ${row.id}`}
                              title={t('admin.actions.delete')}
                              className="px-2.5 py-1.5 border text-xs transition-opacity hover:opacity-75 whitespace-nowrap inline-flex items-center gap-1"
                              style={{
                                borderColor: 'var(--color-border)',
                                color: 'var(--color-danger)',
                              }}
                            >
                              <i className="bi bi-trash" aria-hidden="true" />
                              <span className="hidden xl:inline">{t('admin.actions.delete')}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pied de pagination : 10 / 25 / 50 */}
        {!loading && totalItems > 0 && (
          <div
            className="px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs"
            style={{
              borderColor: 'var(--color-border)',
              backgroundColor: 'var(--color-surface)',
              color: 'var(--color-text-muted)',
            }}
          >
            <div className="flex items-center gap-3">
              <span className="tabular-nums">
                {t('admin.table.showing', { from: fromIndex, to: toIndex, total: totalItems })}
              </span>
              <div className="flex items-center gap-1.5">
                <label htmlFor={pageSizeSelectId}>{t('admin.table.perPage')}</label>
                <select
                  id={pageSizeSelectId}
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 border text-xs tabular-nums"
                  style={{
                    backgroundColor: 'var(--color-surface-elevated)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                >
                  {[10, 25, 50].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-3 py-1.5 border text-xs disabled:opacity-40 whitespace-nowrap"
                style={{
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
              >
                {t('admin.table.prev')}
              </button>
              <span className="px-2 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 border text-xs disabled:opacity-40 whitespace-nowrap"
                style={{
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-text)',
                }}
              >
                {t('admin.table.next')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
