import { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { DummyJsonImportModal } from '../../components/admin/DummyJsonImportModal.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { productsRepo } from '../../services/dataService.js';
import { fetchMakeupMeta } from '../../services/makeupApiService.js';
import { fetchSkincareMeta } from '../../services/skincareApiService.js';

const ENDPOINT_PRESETS = [
  { id: 'mk-list', universe: 'makeup', method: 'GET', path: '/api/makeup' },
  { id: 'mk-meta', universe: 'makeup', method: 'GET', path: '/api/makeup/meta' },
  { id: 'mk-ext', universe: 'makeup', method: 'GET', path: '/api/makeup/external' },
  { id: 'sk-list', universe: 'skincare', method: 'GET', path: '/api/skincare' },
  { id: 'sk-meta', universe: 'skincare', method: 'GET', path: '/api/skincare/meta' },
  { id: 'sk-ext', universe: 'skincare', method: 'GET', path: '/api/skincare/external' },
];

/**
 * Page dédiée de gestion et test en direct des deux APIs REST Rosée :
 * - API Make-up (/api/makeup)
 * - API Skincare (/api/skincare)
 */
export function ApisAdminPage() {
  const { t, formatPrice } = useI18n();
  const { showToast } = useToast();

  const [makeupMeta, setMakeupMeta] = useState(null);
  const [skincareMeta, setSkincareMeta] = useState(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState('');

  const [selectedEndpoint, setSelectedEndpoint] = useState('/api/makeup');
  const [searchQuery, setSearchQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const [responseJson, setResponseJson] = useState('');
  const [responseStatus, setResponseStatus] = useState(null);

  const [importUniverse, setImportUniverse] = useState(null);
  const [existingProductIds, setExistingProductIds] = useState([]);

  const [keyStatus, setKeyStatus] = useState({ configured: false, source: 'none', canClaim: false });
  const [keyInput, setKeyInput] = useState('');
  const [claimingKey, setClaimingKey] = useState(false);

  const loadKeyStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin-key/status');
      if (res.ok) {
        const data = await res.json();
        setKeyStatus(data);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadExistingIds = useCallback(() => {
    setExistingProductIds(productsRepo.getAll().map((p) => p.id));
  }, []);

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true);
    setMetaError('');
    try {
      const [mk, sk] = await Promise.all([fetchMakeupMeta(), fetchSkincareMeta()]);
      setMakeupMeta(mk);
      setSkincareMeta(sk);
    } catch {
      setMetaError(t('admin.apis.metaError'));
    } finally {
      setLoadingMeta(false);
    }
  }, [t]);

  useEffect(() => {
    loadMeta();
    loadExistingIds();
    loadKeyStatus();
  }, [loadMeta, loadExistingIds, loadKeyStatus]);

  const handleActivateApiKey = async (e) => {
    e.preventDefault();
    const clean = keyInput.trim();
    if (clean.length < 8) {
      showToast(t('admin.apis.keyTooShort'), 'error');
      return;
    }
    setClaimingKey(true);
    try {
      const res = await fetch('/api/admin-key/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || t('admin.apis.keySetupError'), 'error');
        return;
      }
      setKeyStatus(data);
      setKeyInput('');
      showToast(t('admin.apis.keyActivated'), 'success');
    } catch {
      showToast(t('admin.apis.keySetupError'), 'error');
    } finally {
      setClaimingKey(false);
    }
  };

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('admin.apis.copied'), 'success');
    } catch {
      showToast(t('admin.apis.copyError'), 'error');
    }
  };

  const handleRunTest = useCallback(
    async (endpointPath = selectedEndpoint) => {
      setTesting(true);
      setSelectedEndpoint(endpointPath);
      try {
        const supportsSearch =
          endpointPath === '/api/makeup' || endpointPath === '/api/skincare';
        const url =
          supportsSearch && searchQuery.trim()
            ? `${endpointPath}?search=${encodeURIComponent(searchQuery.trim())}`
            : endpointPath;

        const startedAt = performance.now();
        const res = await fetch(url);
        const durationMs = Math.round(performance.now() - startedAt);
        const data = await res.json();
        setResponseStatus({ code: res.status, ok: res.ok, durationMs, url });
        setResponseJson(JSON.stringify(data, null, 2));
      } catch (err) {
        setResponseStatus({ code: 0, ok: false, durationMs: 0, url: endpointPath });
        setResponseJson(JSON.stringify({ error: err?.message || 'Request failed' }, null, 2));
      } finally {
        setTesting(false);
      }
    },
    [selectedEndpoint, searchQuery]
  );

  const renderApiCard = (universe, meta) => {
    const isMakeup = universe === 'makeup';
    const title = isMakeup ? t('admin.apis.makeupTitle') : t('admin.apis.skincareTitle');
    const description = isMakeup ? t('admin.apis.makeupDesc') : t('admin.apis.skincareDesc');
    const base = isMakeup ? '/api/makeup' : '/api/skincare';
    const endpoints = meta?.endpoints || {
      list: base,
      detail: `${base}/:id`,
      meta: `${base}/meta`,
      external: `${base}/external`,
    };

    return (
      <section
        className="border p-6 flex flex-col gap-5"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface-elevated)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <Badge tone={isMakeup ? 'accent' : 'success'}>
              {isMakeup ? t('nav.makeup') : t('nav.skincare')}
            </Badge>
            <h2 className="font-display text-2xl mt-2.5">{title}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>
              {description}
            </p>
          </div>
          <code
            className="text-xs px-2.5 py-1 border shrink-0"
            style={{
              borderColor: 'var(--color-border)',
              backgroundColor: 'var(--color-surface)',
            }}
          >
            {base}
          </code>
        </div>

        {/* Statistiques clés */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-y"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            <span className="text-[11px] uppercase tracking-[0.12em]" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apis.statProducts')}
            </span>
            <p className="font-display text-xl tabular-nums mt-0.5">
              {loadingMeta ? '—' : meta?.stats?.totalProducts ?? 0}
            </p>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-[0.12em]" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apis.statCategories')}
            </span>
            <p className="font-display text-xl tabular-nums mt-0.5">
              {loadingMeta ? '—' : meta?.stats?.categoriesCount ?? 0}
            </p>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-[0.12em]" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apis.statBrands')}
            </span>
            <p className="font-display text-xl tabular-nums mt-0.5">
              {loadingMeta ? '—' : meta?.stats?.brandsCount ?? 0}
            </p>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-[0.12em]" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apis.statRange')}
            </span>
            <p className="text-sm font-medium tabular-nums mt-1.5">
              {loadingMeta
                ? '—'
                : `${formatPrice(meta?.stats?.minPriceMad ?? 0)} – ${formatPrice(meta?.stats?.maxPriceMad ?? 0)}`}
            </p>
          </div>
        </div>

        {/* Endpoints disponibles */}
        <div className="flex flex-col gap-2">
          <span className="text-[11px] uppercase tracking-[0.14em]" style={{ color: 'var(--color-text-muted)' }}>
            {t('admin.apis.endpointsLabel')}
          </span>
          {Object.entries(endpoints).map(([key, path]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-2 px-3 py-2 border text-xs font-mono"
              style={{
                borderColor: 'var(--color-border)',
                backgroundColor: 'var(--color-surface)',
              }}
            >
              <span className="truncate">GET {path}</span>
              <div className="flex items-center gap-2 shrink-0">
                {key !== 'detail' && (
                  <button
                    type="button"
                    onClick={() => handleRunTest(path)}
                    className="underline underline-offset-4 hover:opacity-75"
                  >
                    {t('admin.apis.testBtn')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(path)}
                  aria-label={`${t('admin.apis.copyBtn')} ${path}`}
                  className="hover:opacity-75"
                >
                  <i className="bi bi-copy" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Sources externes */}
        {Array.isArray(meta?.externalSources) && meta.externalSources.length > 0 && (
          <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            <span className="uppercase tracking-[0.12em] me-1.5">
              {t('admin.apis.sourcesLabel')}:
            </span>
            <span>{meta.externalSources.join(' · ')}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setImportUniverse(universe)}
          >
            <i className="bi bi-cloud-arrow-down me-1.5" aria-hidden="true" />
            {isMakeup ? t('admin.apis.importMakeupBtn') : t('admin.apis.importSkincareBtn')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleRunTest(base)}
          >
            <i className="bi bi-braces me-1.5" aria-hidden="true" />
            {t('admin.apis.inspectJsonBtn')}
          </Button>
        </div>
      </section>
    );
  };

  return (
    <AdminLayout
      title={t('admin.apis.title')}
      subtitle={t('admin.apis.subtitle')}
      onDataReset={() => {
        loadMeta();
        loadExistingIds();
      }}
    >
      {metaError && (
        <div
          className="mb-6 border p-4 text-sm flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--color-danger)', color: 'var(--color-danger)' }}
        >
          <span>{metaError}</span>
          <Button variant="secondary" size="sm" onClick={loadMeta}>
            {t('admin.apiImport.retry')}
          </Button>
        </div>
      )}

      {/* Deux cartes API dédiées côte à côte */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8">
        {renderApiCard('makeup', makeupMeta)}
        {renderApiCard('skincare', skincareMeta)}
      </div>

      {/* Activation unique de la clé d'écriture serveur */}
      {keyStatus.canClaim && (
        <section
          className="border p-6 mb-8 flex flex-col gap-3"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-xl">{t('admin.apis.keySetupTitle')}</h2>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {t('admin.apis.keySetupDesc')}
          </p>
          <form onSubmit={handleActivateApiKey} className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={t('admin.apis.keyPlaceholder')}
              minLength={8}
              required
              autoComplete="new-password"
              className="flex-1 px-3.5 py-2 border text-sm bg-transparent"
              style={{ borderColor: 'var(--color-border)' }}
            />
            <Button type="submit" variant="primary" size="sm" loading={claimingKey}>
              {t('admin.apis.keyActivateBtn')}
            </Button>
          </form>
        </section>
      )}

      {/* Console de test en direct */}
      <section
        className="border p-6 flex flex-col gap-4"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface-elevated)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">{t('admin.apis.testerTitle')}</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.apis.testerDesc')}
            </p>
          </div>
          {responseStatus && (
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              <Badge tone={responseStatus.ok ? 'success' : 'danger'}>
                HTTP {responseStatus.code}
              </Badge>
              <span style={{ color: 'var(--color-text-muted)' }}>
                {responseStatus.durationMs} ms
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {ENDPOINT_PRESETS.map((preset) => {
            const active = selectedEndpoint === preset.path;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleRunTest(preset.path)}
                className="px-3 py-1.5 border text-xs font-mono transition-colors whitespace-nowrap"
                style={{
                  borderColor: active ? 'var(--color-text)' : 'var(--color-border)',
                  backgroundColor: active ? 'var(--color-surface)' : 'transparent',
                  fontWeight: active ? 600 : 400,
                }}
              >
                {preset.method} {preset.path}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('admin.apis.searchParamPlaceholder')}
            className="flex-1 px-3.5 py-2 border text-sm bg-transparent"
            style={{ borderColor: 'var(--color-border)' }}
          />
          <Button
            variant="primary"
            size="sm"
            loading={testing}
            onClick={() => handleRunTest(selectedEndpoint)}
          >
            {t('admin.apis.runBtn')}
          </Button>
        </div>

        <pre
          data-lenis-prevent
          className="border p-4 text-xs font-mono overflow-auto max-h-[380px] leading-relaxed"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            color: 'var(--color-text)',
          }}
        >
          {responseJson || t('admin.apis.emptyResponse')}
        </pre>
      </section>

      <DummyJsonImportModal
        isOpen={Boolean(importUniverse)}
        onClose={() => setImportUniverse(null)}
        universe={importUniverse || 'skincare'}
        existingProductIds={existingProductIds}
        onImported={() => {
          loadExistingIds();
          loadMeta();
        }}
      />
    </AdminLayout>
  );
}
