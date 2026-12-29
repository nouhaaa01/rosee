import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { categoriesRepo, productsRepo } from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { DataTable } from '../../components/admin/DataTable.jsx';
import { EntityFormModal } from '../../components/admin/EntityFormModal.jsx';
import { EntityDetailView } from '../../components/admin/EntityDetailView.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { exportToCsv } from '../../utils/csvExport.js';
import { alertDependencyBlocked, confirmAction } from '../../utils/confirmDialog.js';

/**
 * Page CRUD complète pour les Catégories (/admin/categories et /admin/categories/:id).
 * Empêche la suppression si la catégorie est encore associée à au moins un produit.
 */
export function CategoriesAdminPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, localize } = useI18n();
  const { showToast } = useToast();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);

  const [universeFilter, setUniverseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const loadData = useCallback(() => {
    setCategories(categoriesRepo.getAll());
    setProducts(productsRepo.getAll());
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('rosee:data-reset', loadData);
    return () => window.removeEventListener('rosee:data-reset', loadData);
  }, [loadData]);

  const productCountByCat = useMemo(() => {
    const counts = new Map();
    products.forEach((p) => counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1));
    return counts;
  }, [products]);

  const filtered = useMemo(() => {
    return categories.filter((c) => {
      if (universeFilter !== 'all' && c.universe !== universeFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      return true;
    });
  }, [categories, universeFilter, statusFilter]);

  const handleDelete = async (item) => {
    const usedCount = productCountByCat.get(item.id) || 0;
    if (usedCount > 0) {
      await alertDependencyBlocked({
        title: t('admin.dialogs.blockedTitle'),
        text: t('admin.dialogs.blockedCategory', { count: usedCount }),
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

    categoriesRepo.delete(item.id);
    loadData();
    showToast(t('admin.dialogs.deletedSuccess'), 'success');
    if (id === item.id) navigate('/admin/categories');
  };

  const handleSave = (values) => {
    const payload = {
      name: {
        fr: values.nameFr.trim(),
        ar: values.nameAr.trim() || values.nameFr.trim(),
        en: values.nameEn.trim() || values.nameFr.trim(),
      },
      universe: values.universe,
      status: values.status,
      description: {
        fr: values.descriptionFr.trim(),
        ar: values.descriptionAr.trim() || values.descriptionFr.trim(),
        en: values.descriptionEn.trim() || values.descriptionFr.trim(),
      },
    };

    if (editingItem) {
      categoriesRepo.update(editingItem.id, payload);
      showToast(t('admin.dialogs.updatedSuccess'), 'success');
    } else {
      categoriesRepo.create({ id: `cat-${Date.now().toString().slice(-5)}`, ...payload });
      showToast(t('admin.dialogs.createdSuccess'), 'success');
    }
    loadData();
  };

  const formFields = useMemo(
    () => [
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
        name: 'status',
        label: t('admin.fields.status'),
        type: 'select',
        required: true,
        options: [
          { value: 'active', label: t('admin.status.active') },
          { value: 'inactive', label: t('admin.status.inactive') },
        ],
      },
      { name: 'descriptionFr', label: t('admin.fields.descriptionFr'), type: 'textarea', required: true, fullWidth: true },
      { name: 'descriptionAr', label: t('admin.fields.descriptionAr'), type: 'textarea', fullWidth: true },
      { name: 'descriptionEn', label: t('admin.fields.descriptionEn'), type: 'textarea', fullWidth: true },
    ],
    [t]
  );

  const initialValues = useMemo(
    () =>
      editingItem
        ? {
            nameFr: editingItem.name?.fr || '',
            nameAr: editingItem.name?.ar || '',
            nameEn: editingItem.name?.en || '',
            universe: editingItem.universe || 'skincare',
            status: editingItem.status || 'active',
            descriptionFr: editingItem.description?.fr || '',
            descriptionAr: editingItem.description?.ar || '',
            descriptionEn: editingItem.description?.en || '',
          }
        : {
            nameFr: '',
            nameAr: '',
            nameEn: '',
            universe: 'skincare',
            status: 'active',
            descriptionFr: '',
            descriptionAr: '',
            descriptionEn: '',
          },
    [editingItem]
  );

  if (id) {
    const category = categories.find((c) => c.id === id);
    if (!category) {
      return (
        <AdminLayout title={t('admin.entities.category')} onDataReset={loadData}>
          <p className="text-sm">{t('admin.table.emptyTitle')}</p>
        </AdminLayout>
      );
    }

    const linkedProducts = products.filter((p) => p.categoryId === category.id);

    return (
      <AdminLayout
        title={localize(category.name)}
        subtitle={localize(category.description)}
        onDataReset={loadData}
      >
        <EntityDetailView
          kicker={category.id}
          title={localize(category.name)}
          pdfFilename={`${category.id}.pdf`}
          onBack={() => navigate('/admin/categories')}
          onEdit={() => {
            setEditingItem(category);
            setModalOpen(true);
          }}
          onDelete={() => handleDelete(category)}
          sections={[
            {
              title: t('admin.entities.category'),
              fields: [
                { label: t('admin.fields.nameFr'), value: category.name?.fr },
                { label: t('admin.fields.nameAr'), value: category.name?.ar },
                { label: t('admin.fields.nameEn'), value: category.name?.en },
                { label: t('admin.fields.universe'), value: t(`nav.${category.universe}`) },
                { label: t('admin.fields.status'), value: t(`admin.status.${category.status}`) },
                { label: t('admin.fields.productsCount'), value: String(linkedProducts.length) },
                { label: t('admin.fields.descriptionFr'), value: category.description?.fr, fullWidth: true },
              ],
            },
          ]}
        />

        <EntityFormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`${t('admin.actions.edit')} — ${localize(category.name)}`}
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
      sortValue: (r) => localize(r.name),
      exportValue: (r) => localize(r.name),
      render: (r) => (
        <div>
          <p className="font-medium">{localize(r.name)}</p>
          <span className="text-xs line-clamp-1" style={{ color: 'var(--color-text-muted)' }}>
            {localize(r.description)}
          </span>
        </div>
      ),
    },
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
      sortValue: (r) => productCountByCat.get(r.id) || 0,
      exportValue: (r) => productCountByCat.get(r.id) || 0,
      render: (r) => productCountByCat.get(r.id) || 0,
    },
  ];

  return (
    <AdminLayout
      title={t('admin.nav.categories')}
      subtitle={t('admin.entities.categoriesSubtitle')}
      onDataReset={loadData}
    >
      <DataTable
        data={filtered}
        columns={columns}
        searchFields={[(r) => localize(r.name), (r) => localize(r.description)]}
        defaultSort={{ key: 'name', direction: 'asc' }}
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
          setUniverseFilter('all');
          setStatusFilter('all');
        }}
        onCreate={() => {
          setEditingItem(null);
          setModalOpen(true);
        }}
        onExportCsv={(rows) => exportToCsv('rosee-categories.csv', columns, rows)}
        onView={(row) => navigate(`/admin/categories/${row.id}`)}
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
            ? `${t('admin.actions.edit')} — ${localize(editingItem.name)}`
            : `${t('admin.actions.create')} — ${t('admin.entities.category')}`
        }
        fields={formFields}
        initialValues={initialValues}
        onSubmit={handleSave}
      />
    </AdminLayout>
  );
}
