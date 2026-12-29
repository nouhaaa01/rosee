import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { brandsRepo, productsRepo } from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { DataTable } from '../../components/admin/DataTable.jsx';
import { EntityFormModal } from '../../components/admin/EntityFormModal.jsx';
import { EntityDetailView } from '../../components/admin/EntityDetailView.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { exportToCsv } from '../../utils/csvExport.js';
import { alertDependencyBlocked, confirmAction } from '../../utils/confirmDialog.js';

/**
 * Page CRUD complète pour les Marques / Maisons (/admin/brands et /admin/brands/:id).
 * Empêche la suppression si la marque est encore associée à au moins un produit.
 */
export function BrandsAdminPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { showToast } = useToast();

  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);

  const [countryFilter, setCountryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const loadData = useCallback(() => {
    setBrands(brandsRepo.getAll());
    setProducts(productsRepo.getAll());
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('rosee:data-reset', loadData);
    return () => window.removeEventListener('rosee:data-reset', loadData);
  }, [loadData]);

  const productCountByBrand = useMemo(() => {
    const counts = new Map();
    products.forEach((p) => counts.set(p.brandId, (counts.get(p.brandId) || 0) + 1));
    return counts;
  }, [products]);

  const countries = useMemo(
    () => Array.from(new Set(brands.map((b) => b.country).filter(Boolean))).sort(),
    [brands]
  );

  const filtered = useMemo(() => {
    return brands.filter((b) => {
      if (countryFilter !== 'all' && b.country !== countryFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      return true;
    });
  }, [brands, countryFilter, statusFilter]);

  const handleDelete = async (item) => {
    const usedCount = productCountByBrand.get(item.id) || 0;
    if (usedCount > 0) {
      await alertDependencyBlocked({
        title: t('admin.dialogs.blockedTitle'),
        text: t('admin.dialogs.blockedBrand', { count: usedCount }),
        okText: t('admin.dialogs.okBtn'),
      });
      return;
    }

    const ok = await confirmAction({
      title: t('admin.dialogs.confirmDeleteTitle'),
      text: t('admin.dialogs.confirmDeleteText', { name: item.name }),
      confirmText: t('admin.actions.delete'),
      cancelText: t('admin.dialogs.cancelBtn'),
    });
    if (!ok) return;

    brandsRepo.delete(item.id);
    loadData();
    showToast(t('admin.dialogs.deletedSuccess'), 'success');
    if (id === item.id) navigate('/admin/brands');
  };

  const handleSave = (values) => {
    const payload = {
      name: values.name.trim(),
      country: values.country.trim(),
      universe: values.universe,
      status: values.status,
      tagline: values.tagline.trim(),
    };

    if (editingItem) {
      brandsRepo.update(editingItem.id, payload);
      showToast(t('admin.dialogs.updatedSuccess'), 'success');
    } else {
      brandsRepo.create({ id: `brand-${Date.now().toString().slice(-5)}`, ...payload });
      showToast(t('admin.dialogs.createdSuccess'), 'success');
    }
    loadData();
  };

  const formFields = useMemo(
    () => [
      { name: 'name', label: t('admin.fields.name'), required: true, minLength: 2 },
      { name: 'country', label: t('admin.fields.country'), required: true },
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
        name: 'status',
        label: t('admin.fields.status'),
        type: 'select',
        required: true,
        options: [
          { value: 'active', label: t('admin.status.active') },
          { value: 'inactive', label: t('admin.status.inactive') },
        ],
      },
      { name: 'tagline', label: t('admin.fields.tagline'), required: true, fullWidth: true },
    ],
    [t]
  );

  const initialValues = useMemo(
    () =>
      editingItem || {
        name: '',
        country: t('admin.fields.defaultCountry'),
        universe: 'skincare',
        status: 'active',
        tagline: '',
      },
    [editingItem, t]
  );

  if (id) {
    const brand = brands.find((b) => b.id === id);
    if (!brand) {
      return (
        <AdminLayout title={t('admin.entities.brand')} onDataReset={loadData}>
          <p className="text-sm">{t('admin.table.emptyTitle')}</p>
        </AdminLayout>
      );
    }

    return (
      <AdminLayout title={brand.name} subtitle={brand.tagline} onDataReset={loadData}>
        <EntityDetailView
          kicker={brand.id}
          title={brand.name}
          pdfFilename={`${brand.id}.pdf`}
          onBack={() => navigate('/admin/brands')}
          onEdit={() => {
            setEditingItem(brand);
            setModalOpen(true);
          }}
          onDelete={() => handleDelete(brand)}
          sections={[
            {
              title: t('admin.entities.brand'),
              fields: [
                { label: t('admin.fields.name'), value: brand.name },
                { label: t('admin.fields.country'), value: brand.country },
                { label: t('admin.fields.universe'), value: t(`nav.${brand.universe}`) },
                { label: t('admin.fields.status'), value: t(`admin.status.${brand.status}`) },
                { label: t('admin.fields.productsCount'), value: String(productCountByBrand.get(brand.id) || 0) },
                { label: t('admin.fields.tagline'), value: brand.tagline, fullWidth: true },
              ],
            },
          ]}
        />

        <EntityFormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`${t('admin.actions.edit')} — ${brand.name}`}
          fields={formFields}
          initialValues={initialValues}
          onSubmit={handleSave}
        />
      </AdminLayout>
    );
  }

  const columns = [
    {
      key: 'name',
      label: t('admin.fields.name'),
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {r.tagline}
          </span>
        </div>
      ),
    },
    { key: 'country', label: t('admin.fields.country'), sortable: true },
    {
      key: 'universe',
      label: t('admin.fields.universe'),
      sortable: true,
      exportValue: (r) => t(`nav.${r.universe}`),
      render: (r) => <Badge tone={r.universe === 'makeup' ? 'accent' : 'success'}>{t(`nav.${r.universe}`)}</Badge>,
    },
    {
      key: 'status',
      label: t('admin.fields.status'),
      sortable: true,
      exportValue: (r) => t(`admin.status.${r.status}`),
      render: (r) => (
        <Badge tone={r.status === 'active' ? 'success' : 'neutral'} icon={r.status === 'active' ? 'bi-check-circle' : 'bi-pause-circle'}>
          {t(`admin.status.${r.status}`)}
        </Badge>
      ),
    },
    {
      key: 'productsCount',
      label: t('admin.fields.productsCount'),
      sortable: true,
      align: 'end',
      sortValue: (r) => productCountByBrand.get(r.id) || 0,
      exportValue: (r) => productCountByBrand.get(r.id) || 0,
      render: (r) => productCountByBrand.get(r.id) || 0,
    },
  ];

  return (
    <AdminLayout
      title={t('admin.nav.brands')}
      subtitle={t('admin.entities.brandsSubtitle')}
      onDataReset={loadData}
    >
      <DataTable
        data={filtered}
        columns={columns}
        searchFields={['name', 'country', 'tagline']}
        defaultSort={{ key: 'name', direction: 'asc' }}
        filters={[
          {
            key: 'country',
            label: t('admin.filters.country'),
            value: countryFilter,
            onChange: setCountryFilter,
            options: [
              { value: 'all', label: t('admin.filters.allCountries') },
              ...countries.map((c) => ({ value: c, label: c })),
            ],
          },
          {
            key: 'status',
            label: t('admin.filters.status'),
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: t('admin.filters.allStatuses') },
              { value: 'active', label: t('admin.status.active') },
              { value: 'inactive', label: t('admin.status.inactive') },
            ],
          },
        ]}
        onClearFilters={() => {
          setCountryFilter('all');
          setStatusFilter('all');
        }}
        onCreate={() => {
          setEditingItem(null);
          setModalOpen(true);
        }}
        onExportCsv={(rows) => exportToCsv('rosee-maisons.csv', columns, rows)}
        onView={(row) => navigate(`/admin/brands/${row.id}`)}
        onEdit={(row) => {
          setEditingItem(row);
          setModalOpen(true);
        }}
        onDelete={handleDelete}
      />

      <EntityFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `${t('admin.actions.edit')} — ${editingItem.name}`
            : `${t('admin.actions.create')} — ${t('admin.entities.brand')}`
        }
        fields={formFields}
        initialValues={initialValues}
        onSubmit={handleSave}
      />
    </AdminLayout>
  );
}
