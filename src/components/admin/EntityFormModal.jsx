import { useEffect, useState } from 'react';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';
import { Viewer } from '../three/Viewer.jsx';
import { ThemeProductImage } from '../storefront/ThemeProductImage.jsx';
import {
  downloadMediaAsset,
  fileToOptimizedDataUrl,
  saveModel3dFile,
} from '../../services/mediaStorage.js';

/**
 * Formulaire modale générique Création / Édition :
 * - Layout structuré à en-tête et pied fixes : la colonne des champs défile de façon fluide
 *   sans être bloquée par la colonne de prévisualisation 3D / Photo qui reste épinglée à droite.
 * - Upload & téléchargement local des photos depuis le PC (compression Canvas -> localStorage).
 * - Upload & téléchargement local de modèles 3D .glb/.gltf (stockage IndexedDB).
 */
export function EntityFormModal({
  isOpen,
  onClose,
  title,
  fields = [],
  initialValues = {},
  onSubmit,
  enable3dPreview = false,
}) {
  const { t, formatPrice } = useI18n();
  const { showToast } = useToast();

  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState('');
  const [previewTab, setPreviewTab] = useState('3d');

  useEffect(() => {
    if (isOpen) {
      setValues(initialValues);
      setErrors({});
      setPreviewTab('3d');
    }
  }, [isOpen, initialValues]);

  // Valide un champ donné selon ses règles
  const validateField = (field, val) => {
    if (field.required) {
      if (val === undefined || val === null || String(val).trim() === '') {
        return t('admin.validation.required');
      }
    }
    if (field.minLength && String(val || '').trim().length < field.minLength) {
      return t('admin.validation.minLength', { min: field.minLength });
    }
    if (field.type === 'number' && val !== '' && val !== undefined) {
      const num = Number(val);
      if (Number.isNaN(num) || (field.min !== undefined && num < field.min)) {
        return field.min > 0
          ? t('admin.validation.strictPositive')
          : t('admin.validation.positive');
      }
      if (field.max !== undefined && num > field.max) {
        return t('admin.validation.max', { max: field.max });
      }
    }
    if (field.type === 'email' && val) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val));
      if (!emailOk) return t('admin.validation.email');
    }
    if (typeof field.validate === 'function') {
      return field.validate(val, values) || '';
    }
    return '';
  };

  const handleChange = (name, nextVal) => {
    setValues((prev) => ({ ...prev, [name]: nextVal }));
    const field = fields.find((f) => f.name === name);
    if (field) {
      const err = validateField(field, nextVal);
      setErrors((prev) => ({ ...prev, [name]: err }));
    }
  };

  const handleImageFile = async (fieldName, file) => {
    if (!file) return;
    setUploadingField(fieldName);
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      handleChange(fieldName, dataUrl);
      showToast(t('admin.media.photoSaved'), 'success');
    } catch (err) {
      showToast(err.message || t('admin.media.uploadPhotoError'), 'error');
    } finally {
      setUploadingField('');
    }
  };

  const handleModel3dFile = async (fieldName, file) => {
    if (!file) return;
    setUploadingField(fieldName);
    try {
      const uri = await saveModel3dFile(file);
      handleChange(fieldName, uri);
      setValues((prev) => ({ ...prev, glbFileName: file.name }));
      setPreviewTab('3d');
      showToast(t('admin.media.model3dSaved'), 'success');
    } catch (err) {
      showToast(err.message || t('admin.media.uploadModelError'), 'error');
    } finally {
      setUploadingField('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    fields.forEach((field) => {
      const err = validateField(field, values[field.name]);
      if (err) nextErrors[field.name] = err;
    });
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit(values);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const previewShades = Array.isArray(values.shades) ? values.shades : [];
  const activePreviewShade =
    previewShades[0]?.hex || (values.universe === 'makeup' ? '#B3123F' : '#E8C4C0');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth={enable3dPreview ? 'max-w-5xl' : 'max-w-2xl'}
      flexLayout={true}
    >
      <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col">
        {/* Corps principal : formulaire scrollable + studio 3D/Photo épinglé */}
        <div
          className={`flex-1 min-h-0 ${
            enable3dPreview
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden'
              : 'overflow-y-auto overscroll-contain pe-1'
          }`}
        >
          {/* Colonne gauche : champs du formulaire (scroll indépendant fluide) */}
          <div
            data-lenis-prevent
            className={`${
              enable3dPreview
                ? 'lg:col-span-7 h-full overflow-y-auto overscroll-contain pe-2 pb-4'
                : 'pb-4'
            } grid grid-cols-1 sm:grid-cols-2 gap-4 content-start`}
          >
            {fields.map((field) => {
              const spanClass = field.fullWidth ? 'sm:col-span-2' : '';
              const value = values[field.name] ?? '';
              const error = errors[field.name];

              if (field.type === 'section') {
                return (
                  <div
                    key={field.name}
                    className="sm:col-span-2 pt-3 mt-1 border-b pb-1.5"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <span
                      className="text-[11px] uppercase tracking-[0.18em] font-semibold"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {field.label}
                    </span>
                  </div>
                );
              }

              if (field.type === 'imageUpload') {
                const isUploading = uploadingField === field.name;
                return (
                  <div key={field.name} className={`flex flex-col gap-2.5 ${spanClass}`}>
                    <span
                      className="text-[11px] uppercase tracking-[0.16em] font-medium"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {field.label}
                    </span>

                    <div
                      className="border border-dashed p-3.5 flex flex-col sm:flex-row items-center gap-4 transition-colors"
                      style={{
                        borderColor: 'var(--color-border)',
                        backgroundColor: 'var(--color-surface)',
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleImageFile(field.name, file);
                      }}
                    >
                      <div
                        className="w-20 h-20 border overflow-hidden shrink-0 flex items-center justify-center"
                        style={{
                          borderColor: 'var(--color-border)',
                          backgroundColor: 'var(--color-surface-elevated)',
                        }}
                      >
                        {value ? (
                          <img
                            src={value}
                            alt={field.label}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <i className="bi bi-image text-xl opacity-50" aria-hidden="true" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col gap-2 w-full">
                        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                          {t('admin.media.dropHint')}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor={`field-${field.name}-file`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs uppercase tracking-[0.12em] cursor-pointer hover:opacity-80"
                            style={{
                              borderColor: 'var(--color-text)',
                              backgroundColor: 'var(--color-surface-elevated)',
                            }}
                          >
                            <i className="bi bi-upload" aria-hidden="true" />
                            <span>{isUploading ? t('common.loading') : t('admin.media.uploadPhoto')}</span>
                            <input
                              id={`field-${field.name}-file`}
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => handleImageFile(field.name, e.target.files?.[0])}
                            />
                          </label>

                          {value && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadMediaAsset(
                                  value,
                                  `${values.sku || 'rosee-produit'}-${field.name}.jpg`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs uppercase tracking-[0.12em] hover:opacity-80"
                              style={{ borderColor: 'var(--color-border)' }}
                            >
                              <i className="bi bi-download" aria-hidden="true" />
                              <span>{t('admin.media.downloadPhoto')}</span>
                            </button>
                          )}

                          {value && (
                            <button
                              type="button"
                              onClick={() => handleChange(field.name, '')}
                              aria-label={t('admin.actions.delete')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border text-xs hover:opacity-80"
                              style={{ borderColor: 'var(--color-border)', color: 'var(--color-danger)' }}
                            >
                              <i className="bi bi-trash" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <label htmlFor={`field-${field.name}-url`} className="sr-only">
                          {field.label} — {t('admin.media.orUrl')}
                        </label>
                        <input
                          id={`field-${field.name}-url`}
                          type="text"
                          value={value}
                          onChange={(e) => handleChange(field.name, e.target.value)}
                          placeholder={t('admin.media.orUrl')}
                          className="w-full bg-transparent border-b py-1 text-xs outline-none truncate"
                          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              if (field.type === 'model3dUpload') {
                const isUploading = uploadingField === field.name;
                return (
                  <div key={field.name} className={`flex flex-col gap-2 ${spanClass}`}>
                    <span
                      className="text-[11px] uppercase tracking-[0.16em] font-medium"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {field.label}
                    </span>

                    <div
                      className="border p-3.5 flex flex-col gap-2.5"
                      style={{
                        borderColor: 'var(--color-border)',
                        backgroundColor: 'var(--color-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-medium">
                          <i
                            className={`bi ${value ? 'bi-box-fill' : 'bi-box'}`}
                            style={{ color: value ? 'var(--color-success)' : 'var(--color-text-muted)' }}
                            aria-hidden="true"
                          />
                          <span>
                            {value
                              ? `${t('admin.media.model3dActive')}${values.glbFileName ? ` (${values.glbFileName})` : ''}`
                              : t('admin.media.model3dDefault')}
                          </span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor={`field-${field.name}-file`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs uppercase tracking-[0.12em] cursor-pointer hover:opacity-80"
                          style={{
                            borderColor: 'var(--color-text)',
                            backgroundColor: 'var(--color-surface-elevated)',
                          }}
                        >
                          <i className="bi bi-badge-3d" aria-hidden="true" />
                          <span>{isUploading ? t('common.loading') : t('admin.media.uploadModel3d')}</span>
                          <input
                            id={`field-${field.name}-file`}
                            type="file"
                            accept=".glb,.gltf"
                            className="sr-only"
                            onChange={(e) => handleModel3dFile(field.name, e.target.files?.[0])}
                          />
                        </label>

                        {value && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                downloadMediaAsset(
                                  value,
                                  values.glbFileName || `${values.sku || 'rosee-model'}.glb`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs uppercase tracking-[0.12em] hover:opacity-80"
                              style={{ borderColor: 'var(--color-border)' }}
                            >
                              <i className="bi bi-download" aria-hidden="true" />
                              <span>{t('admin.media.downloadModel3d')}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                handleChange(field.name, '');
                                setValues((prev) => ({ ...prev, glbFileName: '' }));
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs hover:opacity-80"
                              style={{ borderColor: 'var(--color-border)', color: 'var(--color-danger)' }}
                            >
                              <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                              <span>{t('admin.media.removeModel3d')}</span>
                            </button>
                          </>
                        )}
                      </div>

                      <label htmlFor={`field-${field.name}-url`} className="sr-only">
                        {field.label}
                      </label>
                      <input
                        id={`field-${field.name}-url`}
                        type="text"
                        value={value}
                        onChange={(e) => handleChange(field.name, e.target.value)}
                        placeholder="https://.../modele.glb"
                        className="w-full bg-transparent border-b py-1 text-xs outline-none"
                        style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                      />
                    </div>
                  </div>
                );
              }

              if (field.type === 'select') {
                return (
                  <div key={field.name} className={`flex flex-col gap-1.5 ${spanClass}`}>
                    <label
                      htmlFor={`field-${field.name}`}
                      className="text-[11px] uppercase tracking-[0.16em] font-medium"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {field.label}
                    </label>
                    <select
                      id={`field-${field.name}`}
                      value={value}
                      onChange={(e) => handleChange(field.name, e.target.value)}
                      className="w-full bg-transparent border-b py-2.5 px-1 text-sm outline-none"
                      style={{
                        color: 'var(--color-text)',
                        borderColor: error ? 'var(--color-danger)' : 'var(--color-border)',
                        backgroundColor: 'var(--color-surface-elevated)',
                      }}
                    >
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {error && (
                      <span className="text-xs" style={{ color: 'var(--color-danger)' }}>
                        {error}
                      </span>
                    )}
                  </div>
                );
              }

              if (field.type === 'textarea') {
                return (
                  <div key={field.name} className={`flex flex-col gap-1.5 ${spanClass}`}>
                    <label
                      htmlFor={`field-${field.name}`}
                      className="text-[11px] uppercase tracking-[0.16em] font-medium"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {field.label}
                    </label>
                    <textarea
                      id={`field-${field.name}`}
                      rows={3}
                      value={value}
                      onChange={(e) => handleChange(field.name, e.target.value)}
                      className="w-full bg-transparent border p-2.5 text-sm outline-none resize-y"
                      style={{
                        color: 'var(--color-text)',
                        borderColor: error ? 'var(--color-danger)' : 'var(--color-border)',
                      }}
                    />
                    {error && (
                      <span className="text-xs" style={{ color: 'var(--color-danger)' }}>
                        {error}
                      </span>
                    )}
                  </div>
                );
              }

              if (field.type === 'checkbox') {
                return (
                  <div key={field.name} className={`flex items-center gap-2.5 pt-2 ${spanClass}`}>
                    <input
                      id={`field-${field.name}`}
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(e) => handleChange(field.name, e.target.checked)}
                      className="w-4 h-4 accent-current"
                    />
                    <label htmlFor={`field-${field.name}`} className="text-sm cursor-pointer">
                      {field.label}
                    </label>
                  </div>
                );
              }

              if (field.type === 'shades') {
                const shades = Array.isArray(value) ? value : [];
                return (
                  <div key={field.name} className={`flex flex-col gap-2.5 pt-2 ${spanClass}`}>
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[11px] uppercase tracking-[0.16em] font-medium"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {field.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [
                            ...shades,
                            {
                              id: `shade-${Date.now()}`,
                              name: t('admin.fields.newShadeDefault'),
                              hex: values.universe === 'makeup' ? '#B3123F' : '#E8C4C0',
                            },
                          ];
                          handleChange(field.name, next);
                        }}
                        className="text-xs px-2.5 py-1 border hover:opacity-80"
                        style={{ borderColor: 'var(--color-border)' }}
                      >
                        + {t('admin.fields.addShade')}
                      </button>
                    </div>
                    <div className="flex flex-col gap-2">
                      {shades.map((shade, idx) => (
                        <div key={shade.id || idx} className="flex items-center gap-2">
                          <label htmlFor={`field-${field.name}-hex-${idx}`} className="sr-only">
                            {t('admin.fields.shadeHex')} {idx + 1}
                          </label>
                          <input
                            id={`field-${field.name}-hex-${idx}`}
                            type="color"
                            value={shade.hex || '#E8C4C0'}
                            aria-label={t('admin.fields.shadeHex')}
                            onChange={(e) => {
                              const next = shades.map((s, i) =>
                                i === idx ? { ...s, hex: e.target.value } : s
                              );
                              handleChange(field.name, next);
                            }}
                            className="w-9 h-9 border p-0.5 bg-transparent cursor-pointer shrink-0"
                            style={{ borderColor: 'var(--color-border)' }}
                          />
                          <label htmlFor={`field-${field.name}-name-${idx}`} className="sr-only">
                            {t('admin.fields.shadeName')} {idx + 1}
                          </label>
                          <input
                            id={`field-${field.name}-name-${idx}`}
                            type="text"
                            value={shade.name || ''}
                            placeholder={t('admin.fields.shadeName')}
                            onChange={(e) => {
                              const next = shades.map((s, i) =>
                                i === idx ? { ...s, name: e.target.value } : s
                              );
                              handleChange(field.name, next);
                            }}
                            className="flex-1 bg-transparent border-b py-1.5 px-1 text-xs outline-none"
                            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                          />
                          {shades.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                handleChange(
                                  field.name,
                                  shades.filter((_, i) => i !== idx)
                                );
                              }}
                              aria-label={t('admin.actions.delete')}
                              className="w-8 h-8 border flex items-center justify-center text-xs"
                              style={{ borderColor: 'var(--color-border)', color: 'var(--color-danger)' }}
                            >
                              <i className="bi bi-x" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              return (
                <div key={field.name} className={spanClass}>
                  <Input
                    id={`field-${field.name}`}
                    label={field.label}
                    type={field.type || 'text'}
                    step={field.step}
                    min={field.min}
                    max={field.max}
                    value={value}
                    error={error}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                  />
                </div>
              );
            })}
          </div>

          {/* Colonne droite épinglée : Studio 3D en direct + Photo produit */}
          {enable3dPreview && (
            <div className="hidden lg:flex lg:col-span-5 flex-col gap-3 h-full overflow-hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex border" style={{ borderColor: 'var(--color-border)' }}>
                  {[
                    { id: '3d', label: t('admin.media.previewTab3d') },
                    { id: 'photo', label: t('admin.media.previewTabPhoto') },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewTab(tab.id)}
                      className="px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor:
                          previewTab === tab.id ? 'var(--color-surface)' : 'transparent',
                        fontWeight: previewTab === tab.id ? 600 : 400,
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {values.price ? (
                  <span className="text-sm font-medium tabular-nums">
                    {formatPrice(values.price)}
                  </span>
                ) : null}
              </div>

              {previewTab === '3d' ? (
                <Viewer
                  modelType={values.modelType || 'serum'}
                  glbUrl={values.glbUrl || null}
                  shadeHex={activePreviewShade}
                  universe={values.universe || 'skincare'}
                  productLabel={{
                    brand: values.brandPreviewName || t('brand'),
                    title: values.nameFr || values.nameEn || t('brand'),
                    volume: values.volume || '30 ml',
                    shade: previewShades[0]?.name || '',
                    shades: previewShades.map((s) => s.hex),
                    sku: values.sku || 'ROSÉE',
                  }}
                  lightweight={true}
                  disableWheelZoom={true}
                  mode="product"
                  fallbackImage={values.posterImage}
                  className="flex-1 aspect-auto min-h-[300px] max-h-[390px]"
                />
              ) : (
                <div
                  className="flex-1 border overflow-hidden flex items-center justify-center min-h-[300px] max-h-[390px]"
                  style={{
                    borderColor: 'var(--color-border)',
                    backgroundColor: 'var(--color-surface)',
                  }}
                >
                  {values.posterImage ? (
                    <ThemeProductImage
                      src={values.posterImage}
                      universe={values.universe || 'skincare'}
                      shadeHex={activePreviewShade}
                      alt={values.nameFr || t('common.preview')}
                      cutoutPaddingClass="p-6"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                      {t('admin.media.dropHint')}
                    </span>
                  )}
                </div>
              )}

              {/* Récapitulatif rapide sous l'aperçu */}
              <div
                className="border p-3 flex items-center justify-between text-xs"
                style={{
                  borderColor: 'var(--color-border)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                <div className="truncate pe-2">
                  <p className="font-display text-sm truncate">
                    {values.nameFr || t('admin.entities.product')}
                  </p>
                  <span style={{ color: 'var(--color-text-muted)' }}>
                    {values.sku || 'SKU'} · {values.volume || '30 ml'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {previewShades.slice(0, 4).map((sh, i) => (
                    <span
                      key={sh.id || i}
                      className="w-4 h-4 rounded-full border"
                      style={{ backgroundColor: sh.hex, borderColor: 'var(--color-border)' }}
                      title={sh.name}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Pied de modale fixe : toujours accessible sans scroller */}
        <div
          className="shrink-0 pt-4 mt-4 border-t flex items-center justify-end gap-3"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {t('admin.actions.saveChanges')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
