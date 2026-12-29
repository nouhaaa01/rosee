import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  brandsRepo,
  categoriesRepo,
  ordersRepo,
  productsRepo,
} from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { DataTable } from '../../components/admin/DataTable.jsx';
import { EntityFormModal } from '../../components/admin/EntityFormModal.jsx';
import { EntityDetailView } from '../../components/admin/EntityDetailView.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { DummyJsonImportModal } from '../../components/admin/DummyJsonImportModal.jsx';
import { Viewer } from '../../components/three/Viewer.jsx';
import { exportToCsv } from '../../utils/csvExport.js';
import { alertDependencyBlocked, confirmAction } from '../../utils/confirmDialog.js';
import { downloadMediaAsset } from '../../services/mediaStorage.js';
import { ThemeProductImage } from '../../components/storefront/ThemeProductImage.jsx';
import { isApiImportedProduct } from '../../utils/productImage.js';

const MODEL_TYPES = [
  { value: 'serum', labelKey: 'admin.modelTypes.serum' },
  { value: 'cream', labelKey: 'admin.modelTypes.cream' },
  { value: 'pump', labelKey: 'admin.modelTypes.pump' },
  { value: 'elixir', labelKey: 'admin.modelTypes.elixir' },
  { value: 'lipstick', labelKey: 'admin.modelTypes.lipstick' },
  { value: 'palette', labelKey: 'admin.modelTypes.palette' },
  { value: 'mascara', labelKey: 'admin.modelTypes.mascara' },
  { value: 'pencil', labelKey: 'admin.modelTypes.pencil' },
  { value: 'brush', labelKey: 'admin.modelTypes.brush' },
  { value: 'tube', labelKey: 'admin.modelTypes.tube' },
  { value: 'mist', labelKey: 'admin.modelTypes.mist' },
  { value: 'guasha', labelKey: 'admin.modelTypes.guasha' },
  { value: 'perfume', labelKey: 'admin.modelTypes.perfume' },
  { value: 'compact', labelKey: 'admin.modelTypes.compact' },
  { value: 'nailpolish', labelKey: 'admin.modelTypes.nailpolish' },
];

const DEFAULT_POSTERS = {
  skincare: '/src/assets/images/skincare_serum_editorial_1797450151132.jpg',
  makeup: '/src/assets/images/makeup_lipstick_editorial_1797450151094.jpg',
};

/**
 * Page CRUD complète pour les Produits (/admin/products et /admin/products/:id) :
 * - Upload & téléchargement de photos depuis le PC + import de modèle 3D (.glb/.gltf)
 * - Ajustement rapide du stock en ligne (+/-) et aperçu 3D rapide depuis le tableau
 * - Filtres (Univers, Maison), tri, pagination, export CSV BOM et fiche PDF
 */
export function ProductsAdminPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, localize, formatPrice, isRtl } = useI18n();
  const { showToast } = useToast();

  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);

  const [universeFilter, setUniverseFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [quick3dItem, setQuick3dItem] = useState(null);
  const [apiImportUniverse, setApiImportUniverse] = useState(null);

  const loadData = useCallback(() => {
    setProducts(productsRepo.getAll());
    setBrands(brandsRepo.getAll());
    setCategories(categoriesRepo.getAll());
    setOrders(ordersRepo.getAll());
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('rosee:data-reset', loadData);
    return () => window.removeEventListener('rosee:data-reset', loadData);
  }, [loadData]);

  // Ouvre directement la modale si ?action=new depuis le Dashboard
  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setEditingItem(null);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (universeFilter !== 'all' && item.universe !== universeFilter) return false;
      if (brandFilter !== 'all' && item.brandId !== brandFilter) return false;
      return true;
    });
  }, [products, universeFilter, brandFilter]);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleQuickStockDelta = (item, delta) => {
    const nextStock = Math.max(0, Number(item.stock || 0) + delta);
    productsRepo.update(item.id, { stock: nextStock });
    loadData();
  };

  const handleDelete = async (item) => {
    const linkedOrders = orders.filter((o) =>
      (o.items || []).some((line) => line.productId === item.id)
    ).length;

    if (linkedOrders > 0) {
      await alertDependencyBlocked({
        title: t('admin.dialogs.blockedTitle'),
        text: t('admin.dialogs.blockedProduct', { count: linkedOrders }),
        okText: t('admin.dialogs.okBtn'),
      });
      return;
    }

    const ok = await confirmAction({
      title: t('admin.dialogs.confirmDeleteTitle'),
      text: t('admin.dialogs.confirmDeleteText', { name: localize(item.name) }),
      confirmText: t('admin.actions.delete'),
      cancelText: t('admin.dialogs.cancelBtn'),
    });
    if (!ok) return;

    productsRepo.delete(item.id);
    loadData();
    showToast(t('admin.dialogs.deletedSuccess'), 'success');
    if (id === item.id) {
      navigate('/admin/products');
    }
  };

  const handleSave = (formValues) => {
    const payload = {
      sku: formValues.sku.trim(),
      name: {
        fr: formValues.nameFr.trim(),
        ar: formValues.nameAr.trim() || formValues.nameFr.trim(),
        en: formValues.nameEn.trim() || formValues.nameFr.trim(),
      },
      universe: formValues.universe,
      categoryId: formValues.categoryId,
      brandId: formValues.brandId,
      price: Number(formValues.price),
      stock: Number(formValues.stock),
      volume: formValues.volume.trim() || '30 ml',
      modelType: formValues.modelType || 'serum',
      glbUrl: formValues.glbUrl?.trim() || '',
      glbFileName: formValues.glbFileName || '',
      featured: Boolean(formValues.featured),
      rating: Number(formValues.rating) || 4.8,
      posterImage:
        formValues.posterImage?.trim() ||
        DEFAULT_POSTERS[formValues.universe] ||
        DEFAULT_POSTERS.skincare,
      hoverImage:
        formValues.hoverImage?.trim() ||
        editingItem?.hoverImage ||
        DEFAULT_POSTERS[formValues.universe] ||
        DEFAULT_POSTERS.skincare,
      shades:
        Array.isArray(formValues.shades) && formValues.shades.length > 0
          ? formValues.shades
          : [{ id: 'default-shade', name: t('admin.fields.defaultShadeName'), hex: '#E8C4C0' }],
      description: {
        fr: formValues.descriptionFr.trim(),
        ar: formValues.descriptionAr.trim() || formValues.descriptionFr.trim(),
        en: formValues.descriptionEn.trim() || formValues.descriptionFr.trim(),
      },
      ingredients: {
        fr: formValues.ingredientsFr.trim(),
        ar: editingItem?.ingredients?.ar || formValues.ingredientsFr.trim(),
        en: editingItem?.ingredients?.en || formValues.ingredientsFr.trim(),
      },
      usage: {
        fr: formValues.usageFr.trim(),
        ar: editingItem?.usage?.ar || formValues.usageFr.trim(),
        en: editingItem?.usage?.en || formValues.usageFr.trim(),
      },
      benefits: editingItem?.benefits || [
        t('admin.fields.defaultBenefit1'),
        t('admin.fields.defaultBenefit2'),
      ],
    };

    if (editingItem) {
      productsRepo.update(editingItem.id, payload);
      showToast(t('admin.dialogs.updatedSuccess'), 'success');
    } else {
      productsRepo.create({
        id: `prod-${Date.now().toString().slice(-5)}`,
        ...payload,
      });
      showToast(t('admin.dialogs.createdSuccess'), 'success');
    }
    loadData();
  };

  const formInitialValues = useMemo(() => {
    if (editingItem) {
      return {
        sku: editingItem.sku || '',
        nameFr: editingItem.name?.fr || '',
        nameAr: editingItem.name?.ar || '',
        nameEn: editingItem.name?.en || '',
        universe: editingItem.universe || 'skincare',
        categoryId: editingItem.categoryId || categories[0]?.id || '',
        brandId: editingItem.brandId || brands[0]?.id || '',
        brandPreviewName: brandMap.get(editingItem.brandId)?.name || t('brand'),
        price: editingItem.price ?? 0,
        stock: editingItem.stock ?? 0,
        volume: editingItem.volume || '30 ml',
        modelType: editingItem.modelType || 'serum',
        glbUrl: editingItem.glbUrl || '',
        glbFileName: editingItem.glbFileName || '',
        rating: editingItem.rating ?? 4.8,
        featured: Boolean(editingItem.featured),
        posterImage: editingItem.posterImage || DEFAULT_POSTERS.skincare,
        hoverImage: editingItem.hoverImage || DEFAULT_POSTERS.skincare,
        descriptionFr: editingItem.description?.fr || '',
        descriptionAr: editingItem.description?.ar || '',
        descriptionEn: editingItem.description?.en || '',
        ingredientsFr: editingItem.ingredients?.fr || '',
        usageFr: editingItem.usage?.fr || '',
        shades: editingItem.shades || [
          { id: 'sh-1', name: t('admin.fields.defaultShadeName'), hex: '#E8C4C0' },
        ],
      };
    }

    return {
      sku: `ROS-NW-${String(products.length + 1).padStart(3, '0')}`,
      nameFr: '',
      nameAr: '',
      nameEn: '',
      universe: 'skincare',
      categoryId: categories[0]?.id || '',
      brandId: brands[0]?.id || '',
      brandPreviewName: brands[0]?.name || t('brand'),
      price: 450,
      stock: 20,
      volume: '30 ml',
      modelType: 'serum',
      glbUrl: '',
      glbFileName: '',
      rating: 4.8,
      featured: false,
      posterImage: DEFAULT_POSTERS.skincare,
      hoverImage: DEFAULT_POSTERS.skincare,
      descriptionFr: '',
      descriptionAr: '',
      descriptionEn: '',
      ingredientsFr: t('admin.fields.defaultIngredients'),
      usageFr: t('admin.fields.defaultUsage'),
      shades: [{ id: 'sh-1', name: t('admin.fields.defaultShadeName'), hex: '#E8C4C0' }],
    };
  }, [editingItem, categories, brands, brandMap, products.length, t]);

  const formFields = useMemo(
    () => [
      { name: 'sec-id', label: t('admin.entities.product'), type: 'section' },
      { name: 'sku', label: t('admin.fields.sku'), required: true, minLength: 3 },
      { name: 'volume', label: t('admin.fields.volume'), required: true },
      { name: 'nameFr', label: t('admin.fields.nameFr'), required: true, minLength: 2, fullWidth: true },
      { name: 'nameAr', label: t('admin.fields.nameAr') },
      { name: 'nameEn', label: t('admin.fields.nameEn') },
      {
        name: 'universe',
        label: t('admin.fields.universe'),
        type: 'select',
        required: true,
        options: [
          { value: 'skincare', label: t('nav.skincare') },
          { value: 'makeup', label: t('nav.makeup') },
        ],
      },
      {
        name: 'categoryId',
        label: t('admin.fields.category'),
        type: 'select',
        required: true,
        options: categories.map((c) => ({ value: c.id, label: localize(c.name) })),
      },
      {
        name: 'brandId',
        label: t('admin.fields.brand'),
        type: 'select',
        required: true,
        options: brands.map((b) => ({ value: b.id, label: b.name })),
      },
      { name: 'price', label: t('admin.fields.price'), type: 'number', min: 1, required: true },
      { name: 'stock', label: t('admin.fields.stock'), type: 'number', min: 0, required: true },
      { name: 'rating', label: t('admin.fields.rating'), type: 'number', min: 1, max: 5, step: '0.1' },
      { name: 'featured', label: t('admin.fields.featured'), type: 'checkbox', fullWidth: true },

      { name: 'sec-media', label: t('admin.media.previewTabPhoto'), type: 'section' },
      { name: 'posterImage', label: t('admin.fields.posterImage'), type: 'imageUpload', fullWidth: true },
      { name: 'hoverImage', label: t('admin.media.photoSecondary'), type: 'imageUpload', fullWidth: true },

      { name: 'sec-3d', label: t('admin.fields.modelType'), type: 'section' },
      {
        name: 'modelType',
        label: t('admin.fields.modelType'),
        type: 'select',
        required: true,
        fullWidth: true,
        options: MODEL_TYPES.map((m) => ({ value: m.value, label: t(m.labelKey) })),
      },
      { name: 'glbUrl', label: t('admin.media.uploadModel3d'), type: 'model3dUpload', fullWidth: true },
      { name: 'shades', label: t('admin.fields.shades'), type: 'shades', fullWidth: true },

      { name: 'sec-copy', label: t('product.tabs.description'), type: 'section' },
      { name: 'descriptionFr', label: t('admin.fields.descriptionFr'), type: 'textarea', required: true, fullWidth: true },
      { name: 'descriptionAr', label: t('admin.fields.descriptionAr'), type: 'textarea', fullWidth: true },
      { name: 'descriptionEn', label: t('admin.fields.descriptionEn'), type: 'textarea', fullWidth: true },
      { name: 'ingredientsFr', label: t('admin.fields.ingredientsFr'), type: 'textarea', fullWidth: true },
      { name: 'usageFr', label: t('admin.fields.usageFr'), type: 'textarea', fullWidth: true },
    ],
    [t, categories, brands, localize]
  );

  // Vue Détails dédiée (/admin/products/:id)
  if (id) {
    const product = products.find((p) => p.id === id);
    if (!product) {
      return (
        <AdminLayout title={t('admin.entities.product')} onDataReset={loadData}>
          <p className="text-sm">{t('admin.table.emptyTitle')}</p>
        </AdminLayout>
      );
    }

    const brand = brandMap.get(product.brandId);
    const category = categoryMap.get(product.categoryId);

    return (
      <AdminLayout
        title={localize(product.name)}
        subtitle={`${product.sku} · ${brand?.name || t('brand')}`}
        onDataReset={loadData}
      >
        <EntityDetailView
          kicker={product.sku}
          title={localize(product.name)}
          pdfFilename={`${product.sku}.pdf`}
          onBack={() => navigate('/admin/products')}
          onEdit={() => handleOpenEdit(product)}
          onDelete={() => handleDelete(product)}
          mediaSlot={
            <div className="flex flex-col gap-3">
              <Viewer
                key={product.id}
                modelType={product.modelType || 'serum'}
                glbUrl={product.glbUrl || null}
                shadeHex={product.shades?.[0]?.hex || '#E8C4C0'}
                universe={product.universe}
                productLabel={{
                  brand: brand?.name || t('brand'),
                  title: localize(product.name),
                  volume: product.volume,
                  shade: product.shades?.[0]?.name || '',
                  shades: (product.shades || []).map((s) => s.hex),
                  sku: product.sku,
                  isRtl,
                }}
                lightweight={true}
                mode="product"
                disable3d={isApiImportedProduct(product) && !product.glbUrl}
                fallbackImage={product.posterImage}
                className="aspect-square max-h-[380px]"
              />
              <div className="flex flex-wrap gap-2">
                {product.posterImage && (
                  <button
                    type="button"
                    onClick={() => downloadMediaAsset(product.posterImage, `${product.sku}.jpg`)}
                    className="px-3 py-1.5 border text-xs uppercase tracking-[0.12em] hover:opacity-80"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <i className="bi bi-download me-1.5" aria-hidden="true" />
                    {t('admin.media.downloadPhoto')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(`/product/${product.id}`)}
                  className="px-3 py-1.5 border text-xs uppercase tracking-[0.12em] hover:opacity-80"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  <i className="bi bi-box-arrow-up-right me-1.5" aria-hidden="true" />
                  {t('admin.interactive.openStorefront')}
                </button>
              </div>
            </div>
          }
          sections={[
            {
              title: t('admin.entities.product'),
              fields: [
                { label: t('admin.fields.sku'), value: product.sku },
                { label: t('admin.fields.universe'), value: t(`nav.${product.universe}`) },
                { label: t('admin.fields.brand'), value: brand?.name },
                { label: t('admin.fields.category'), value: localize(category?.name) },
                { label: t('admin.fields.price'), value: formatPrice(product.price) },
                { label: t('admin.fields.stock'), value: String(product.stock) },
                { label: t('admin.fields.volume'), value: product.volume },
                {
                  label: t('admin.fields.modelType'),
                  value: product.glbUrl
                    ? `${product.glbFileName || 'GLB'} (${t('admin.media.model3dTag')})`
                    : product.modelType,
                },
              ],
            },
            {
              title: t('product.tabs.description'),
              fields: [
                { label: t('admin.fields.descriptionFr'), value: product.description?.fr, fullWidth: true },
                { label: t('admin.fields.ingredientsFr'), value: product.ingredients?.fr, fullWidth: true },
                { label: t('admin.fields.usageFr'), value: product.usage?.fr, fullWidth: true },
              ],
            },
          ]}
          extraSlot={
            product.shades?.length > 0 && (
              <div>
                <h3 className="text-xs uppercase tracking-[0.18em] mb-3" style={{ color: 'var(--color-text-muted)' }}>
                  {t('admin.fields.shades')}
                </h3>
                <div className="flex flex-wrap gap-3">
                  {product.shades.map((sh) => (
                    <div
                      key={sh.id}
                      className="flex items-center gap-2 px-3 py-1.5 border text-xs"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <span
                        className="w-4 h-4 rounded-full border"
                        style={{ backgroundColor: sh.hex, borderColor: 'var(--color-border)' }}
                      />
                      <span>{sh.name}</span>
                      <span className="opacity-60">{sh.hex}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          }
        />

        <EntityFormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`${t('admin.actions.edit')} — ${localize(product.name)}`}
          fields={formFields}
          initialValues={formInitialValues}
          onSubmit={handleSave}
          enable3dPreview={true}
        />
      </AdminLayout>
    );
  }

  const columns = [
    {
      key: 'sku',
      label: t('admin.fields.sku'),
      sortable: true,
      render: (row) => <span className="font-mono text-xs tabular-nums">{row.sku}</span>,
    },
    {
      key: 'name',
      label: t('admin.fields.name'),
      sortable: true,
      sortValue: (row) => localize(row.name),
      exportValue: (row) => localize(row.name),
      render: (row) => (
        <div className="flex items-center gap-3 min-w-[220px]">
          <button
            type="button"
            onClick={() => setQuick3dItem(row)}
            title={t('admin.interactive.quickPreview3d')}
            className="relative group w-11 h-11 border overflow-hidden shrink-0"
            style={{ borderColor: 'var(--color-border)' }}
          >
            <ThemeProductImage
              src={row.posterImage}
              universe={row.universe}
              shadeHex={row.shades?.[0]?.hex || null}
              alt={localize(row.name)}
              loading="lazy"
              cutoutPaddingClass="p-1"
              className="w-full h-full object-cover transition-transform group-hover:scale-105"
            />
          </button>
          <div>
            <p className="font-medium leading-snug">{localize(row.name)}</p>
            <span className="text-xs flex items-center gap-1.5" style={{ color: 'var(--color-text-muted)' }}>
              <span>{row.volume} · {row.glbUrl ? t('admin.media.modelGlbLabel') : row.modelType}</span>
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'universe',
      label: t('admin.fields.universe'),
      sortable: true,
      exportValue: (row) => t(`nav.${row.universe}`),
      render: (row) => (
        <Badge tone={row.universe === 'makeup' ? 'accent' : 'success'}>
          {t(`nav.${row.universe}`)}
        </Badge>
      ),
    },
    {
      key: 'brandId',
      label: t('admin.fields.brand'),
      sortable: true,
      sortValue: (row) => brandMap.get(row.brandId)?.name || '',
      exportValue: (row) => brandMap.get(row.brandId)?.name || '',
      render: (row) => brandMap.get(row.brandId)?.name || '—',
    },
    {
      key: 'price',
      label: t('admin.fields.price'),
      sortable: true,
      align: 'end',
      render: (row) => <span className="tabular-nums font-medium">{formatPrice(row.price)}</span>,
    },
    {
      key: 'stock',
      label: t('admin.fields.stock'),
      sortable: true,
      align: 'end',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleQuickStockDelta(row, -1)}
            aria-label={`${t('common.decrease')} — ${localize(row.name)}`}
            className="w-6 h-6 border text-xs flex items-center justify-center hover:opacity-75"
            style={{ borderColor: 'var(--color-border)' }}
          >
            −
          </button>
          <span
            className="w-8 text-center text-xs tabular-nums font-semibold"
            style={{
              color:
                row.stock <= 0
                  ? 'var(--color-danger)'
                  : row.stock <= 5
                  ? 'var(--color-secondary)'
                  : 'var(--color-success)',
            }}
          >
            {row.stock}
          </span>
          <button
            type="button"
            onClick={() => handleQuickStockDelta(row, 1)}
            aria-label={`${t('common.increase')} — ${localize(row.name)}`}
            className="w-6 h-6 border text-xs flex items-center justify-center hover:opacity-75"
            style={{ borderColor: 'var(--color-border)' }}
          >
            +
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminLayout
      title={t('admin.nav.products')}
      subtitle={t('admin.entities.productsSubtitle')}
      onDataReset={loadData}
    >
      <DataTable
        data={filteredProducts}
        columns={columns}
        searchFields={['sku', 'modelType', (r) => localize(r.name), (r) => brandMap.get(r.brandId)?.name]}
        defaultSort={{ key: 'sku', direction: 'asc' }}
        filters={[
          {
            key: 'universe',
            label: t('admin.filters.universe'),
            value: universeFilter,
            onChange: setUniverseFilter,
            options: [
              { value: 'all', label: t('admin.filters.allUniverses') },
              { value: 'skincare', label: t('nav.skincare') },
              { value: 'makeup', label: t('nav.makeup') },
            ],
          },
          {
            key: 'brand',
            label: t('admin.filters.brand'),
            value: brandFilter,
            onChange: setBrandFilter,
            options: [
              { value: 'all', label: t('admin.filters.allBrands') },
              ...brands.map((b) => ({ value: b.id, label: b.name })),
            ],
          },
        ]}
        onClearFilters={() => {
          setUniverseFilter('all');
          setBrandFilter('all');
        }}
        onCreate={handleOpenCreate}
        createLabel={t('admin.actions.create')}
        extraActions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setApiImportUniverse('makeup')}
            >
              <i className="bi bi-stars me-1.5" aria-hidden="true" />
              {t('admin.apiImport.makeupButton')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setApiImportUniverse('skincare')}
            >
              <i className="bi bi-droplet me-1.5" aria-hidden="true" />
              {t('admin.apiImport.skincareButton')}
            </Button>
          </div>
        }
        onExportCsv={(rows) => exportToCsv('rosee-produits.csv', columns, rows)}
        onView={(row) => navigate(`/admin/products/${row.id}`)}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      <DummyJsonImportModal
        isOpen={Boolean(apiImportUniverse)}
        onClose={() => setApiImportUniverse(null)}
        universe={apiImportUniverse || 'skincare'}
        existingProductIds={products.map((p) => p.id)}
        onImported={loadData}
      />

      <EntityFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `${t('admin.actions.edit')} — ${localize(editingItem.name)}`
            : `${t('admin.actions.create')} — ${t('admin.entities.product')}`
        }
        fields={formFields}
        initialValues={formInitialValues}
        onSubmit={handleSave}
        enable3dPreview={true}
      />

      {/* Modale d'aperçu 3D rapide au clic sur la miniature produit */}
      <Modal
        isOpen={Boolean(quick3dItem)}
        onClose={() => setQuick3dItem(null)}
        title={quick3dItem ? localize(quick3dItem.name) : ''}
        maxWidth="max-w-lg"
      >
        {quick3dItem && (
          <div className="flex flex-col gap-4">
            <Viewer
              key={quick3dItem.id}
              modelType={quick3dItem.modelType || 'serum'}
              glbUrl={quick3dItem.glbUrl || null}
              shadeHex={quick3dItem.shades?.[0]?.hex || '#E8C4C0'}
              universe={quick3dItem.universe}
              productLabel={{
                brand: brandMap.get(quick3dItem.brandId)?.name || t('brand'),
                title: localize(quick3dItem.name),
                volume: quick3dItem.volume,
                shade: quick3dItem.shades?.[0]?.name || '',
                shades: (quick3dItem.shades || []).map((s) => s.hex),
                sku: quick3dItem.sku,
                isRtl,
              }}
              lightweight={true}
              mode="product"
              disable3d={isApiImportedProduct(quick3dItem) && !quick3dItem.glbUrl}
              fallbackImage={quick3dItem.posterImage}
              className="aspect-square max-h-[380px]"
            />
            <div className="flex justify-between items-center text-xs" style={{ color: 'var(--color-text-muted)' }}>
              <span>{quick3dItem.sku} · {formatPrice(quick3dItem.price)}</span>
              <button
                type="button"
                onClick={() => {
                  const target = quick3dItem;
                  setQuick3dItem(null);
                  navigate(`/admin/products/${target.id}`);
                }}
                className="underline underline-offset-4"
                style={{ color: 'var(--color-text)' }}
              >
                {t('admin.actions.details')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
