import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { clientsRepo, ordersRepo } from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { DataTable } from '../../components/admin/DataTable.jsx';
import { EntityFormModal } from '../../components/admin/EntityFormModal.jsx';
import { EntityDetailView } from '../../components/admin/EntityDetailView.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { exportToCsv } from '../../utils/csvExport.js';
import { alertDependencyBlocked, confirmAction } from '../../utils/confirmDialog.js';

const SKIN_TYPE_KEYS = ['dry', 'combination', 'sensitive', 'normal', 'oily'];
const SKIN_TYPE_LEGACY_MAP = {
  Sèche: 'dry',
  Mixte: 'combination',
  Sensible: 'sensitive',
  Normale: 'normal',
  Grasse: 'oily',
};

/**
 * Page CRUD complète pour les Clients (/admin/clients et /admin/clients/:id).
 * Empêche la suppression si le client possède au moins une commande dans l'historique.
 */
export function ClientsAdminPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, formatPrice } = useI18n();
  const { showToast } = useToast();

  const [clients, setClients] = useState([]);
  const [orders, setOrders] = useState([]);

  const [cityFilter, setCityFilter] = useState('all');
  const [skinFilter, setSkinFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const loadData = useCallback(() => {
    setClients(clientsRepo.getAll());
    setOrders(ordersRepo.getAll());
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('rosee:data-reset', loadData);
    return () => window.removeEventListener('rosee:data-reset', loadData);
  }, [loadData]);

  const clientStats = useMemo(() => {
    const map = new Map();
    orders.forEach((o) => {
      const prev = map.get(o.clientId) || { count: 0, spent: 0 };
      map.set(o.clientId, {
        count: prev.count + 1,
        spent: prev.spent + (o.status !== 'cancelled' ? Number(o.total) || 0 : 0),
      });
    });
    return map;
  }, [orders]);

  const cities = useMemo(
    () => Array.from(new Set(clients.map((c) => c.city).filter(Boolean))).sort(),
    [clients]
  );

  const getSkinTypeKey = useCallback(
    (val) => SKIN_TYPE_LEGACY_MAP[val] || (SKIN_TYPE_KEYS.includes(val) ? val : 'combination'),
    []
  );

  const localizeSkinType = useCallback(
    (val) => t(`admin.skinTypes.${getSkinTypeKey(val)}`),
    [t, getSkinTypeKey]
  );

  const filtered = useMemo(() => {
    return clients.filter((c) => {
      if (cityFilter !== 'all' && c.city !== cityFilter) return false;
      if (skinFilter !== 'all' && getSkinTypeKey(c.skinType) !== skinFilter) return false;
      return true;
    });
  }, [clients, cityFilter, skinFilter, getSkinTypeKey]);

  const handleDelete = async (item) => {
    const ordersCount = clientStats.get(item.id)?.count || 0;
    if (ordersCount > 0) {
      await alertDependencyBlocked({
        title: t('admin.dialogs.blockedTitle'),
        text: t('admin.dialogs.blockedClient', { count: ordersCount }),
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

    clientsRepo.delete(item.id);
    loadData();
    showToast(t('admin.dialogs.deletedSuccess'), 'success');
    if (id === item.id) navigate('/admin/clients');
  };

  const handleSave = (values) => {
    const payload = {
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
      phone: values.phone.trim(),
      city: values.city.trim(),
      skinType: values.skinType,
      status: values.status,
      joinedAt: values.joinedAt || dayjs().format('YYYY-MM-DD'),
    };

    if (editingItem) {
      clientsRepo.update(editingItem.id, payload);
      showToast(t('admin.dialogs.updatedSuccess'), 'success');
    } else {
      clientsRepo.create({ id: `cli-${Date.now().toString().slice(-5)}`, ...payload });
      showToast(t('admin.dialogs.createdSuccess'), 'success');
    }
    loadData();
  };

  const formFields = useMemo(
    () => [
      { name: 'name', label: t('admin.fields.name'), required: true, minLength: 2 },
      { name: 'email', label: t('admin.fields.email'), type: 'email', required: true },
      { name: 'phone', label: t('admin.fields.phone'), type: 'tel', required: true },
      { name: 'city', label: t('admin.fields.city'), required: true },
      {
        name: 'skinType',
        label: t('admin.fields.skinType'),
        type: 'select',
        required: true,
        options: SKIN_TYPE_KEYS.map((k) => ({ value: k, label: t(`admin.skinTypes.${k}`) })),
      },
      {
        name: 'status',
        label: t('admin.fields.status'),
        type: 'select',
        required: true,
        options: [
          { value: 'active', label: t('admin.status.active') },
          { value: 'vip', label: t('admin.status.vip') },
        ],
      },
      { name: 'joinedAt', label: t('admin.fields.joinedAt'), type: 'date', required: true },
    ],
    [t]
  );

  const initialValues = useMemo(
    () =>
      editingItem
        ? {
            ...editingItem,
            skinType: getSkinTypeKey(editingItem.skinType),
          }
        : {
            name: '',
            email: '',
            phone: '+212 6 ',
            city: 'Casablanca',
            skinType: 'combination',
            status: 'active',
            joinedAt: dayjs().format('YYYY-MM-DD'),
          },
    [editingItem, getSkinTypeKey]
  );

  if (id) {
    const client = clients.find((c) => c.id === id);
    if (!client) {
      return (
        <AdminLayout title={t('admin.entities.client')} onDataReset={loadData}>
          <p className="text-sm">{t('admin.table.emptyTitle')}</p>
        </AdminLayout>
      );
    }

    const clientOrders = orders.filter((o) => o.clientId === client.id);
    const stats = clientStats.get(client.id) || { count: 0, spent: 0 };

    return (
      <AdminLayout title={client.name} subtitle={`${client.city} · ${client.email}`} onDataReset={loadData}>
        <EntityDetailView
          kicker={client.id}
          title={client.name}
          pdfFilename={`${client.id}.pdf`}
          onBack={() => navigate('/admin/clients')}
          onEdit={() => {
            setEditingItem(client);
            setModalOpen(true);
          }}
          onDelete={() => handleDelete(client)}
          sections={[
            {
              title: t('admin.entities.client'),
              fields: [
                { label: t('admin.fields.name'), value: client.name },
                { label: t('admin.fields.email'), value: client.email },
                { label: t('admin.fields.phone'), value: client.phone },
                { label: t('admin.fields.city'), value: client.city },
                { label: t('admin.fields.skinType'), value: localizeSkinType(client.skinType) },
                { label: t('admin.fields.status'), value: t(`admin.status.${client.status}`) },
                { label: t('admin.fields.joinedAt'), value: client.joinedAt },
                { label: t('admin.fields.ordersCount'), value: String(stats.count) },
                { label: t('admin.fields.totalSpent'), value: formatPrice(stats.spent) },
              ],
            },
          ]}
          extraSlot={
            <div>
              <h3 className="text-xs uppercase tracking-[0.18em] mb-3" style={{ color: 'var(--color-text-muted)' }}>
                {t('admin.nav.orders')} ({clientOrders.length})
              </h3>
              {clientOrders.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                  {t('account.noOrders')}
                </p>
              ) : (
                <div className="overflow-x-auto border" style={{ borderColor: 'var(--color-border)' }}>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b text-start" style={{ borderColor: 'var(--color-border)' }}>
                        <th className="py-2.5 px-3 text-start">{t('admin.fields.reference')}</th>
                        <th className="py-2.5 px-3 text-start">{t('admin.fields.date')}</th>
                        <th className="py-2.5 px-3 text-start">{t('admin.fields.status')}</th>
                        <th className="py-2.5 px-3 text-end">{t('admin.fields.total')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientOrders.map((ord) => (
                        <tr key={ord.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
                          <td className="py-2 px-3 font-mono">{ord.reference}</td>
                          <td className="py-2 px-3 tabular-nums">{ord.date}</td>
                          <td className="py-2 px-3">{t(`admin.status.${ord.status}`)}</td>
                          <td className="py-2 px-3 text-end tabular-nums font-medium">{formatPrice(ord.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          }
        />

        <EntityFormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`${t('admin.actions.edit')} — ${client.name}`}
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
            {r.email}
          </span>
        </div>
      ),
    },
    { key: 'city', label: t('admin.fields.city'), sortable: true },
    {
      key: 'skinType',
      label: t('admin.fields.skinType'),
      sortable: true,
      sortValue: (r) => localizeSkinType(r.skinType),
      exportValue: (r) => localizeSkinType(r.skinType),
      render: (r) => localizeSkinType(r.skinType),
    },
    {
      key: 'status',
      label: t('admin.fields.status'),
      sortable: true,
      exportValue: (r) => t(`admin.status.${r.status}`),
      render: (r) => (
        <Badge tone={r.status === 'vip' ? 'accent' : 'success'} icon={r.status === 'vip' ? 'bi-star-fill' : 'bi-person-check'}>
          {t(`admin.status.${r.status}`)}
        </Badge>
      ),
    },
    {
      key: 'ordersCount',
      label: t('admin.fields.ordersCount'),
      sortable: true,
      align: 'end',
      sortValue: (r) => clientStats.get(r.id)?.count || 0,
      exportValue: (r) => clientStats.get(r.id)?.count || 0,
      render: (r) => clientStats.get(r.id)?.count || 0,
    },
    {
      key: 'totalSpent',
      label: t('admin.fields.totalSpent'),
      sortable: true,
      align: 'end',
      sortValue: (r) => clientStats.get(r.id)?.spent || 0,
      exportValue: (r) => clientStats.get(r.id)?.spent || 0,
      render: (r) => formatPrice(clientStats.get(r.id)?.spent || 0),
    },
  ];

  return (
    <AdminLayout
      title={t('admin.nav.clients')}
      subtitle={t('admin.entities.clientsSubtitle')}
      onDataReset={loadData}
    >
      <DataTable
        data={filtered}
        columns={columns}
        searchFields={['name', 'email', 'phone', 'city']}
        defaultSort={{ key: 'name', direction: 'asc' }}
        filters={[
          {
            key: 'city',
            label: t('admin.filters.city'),
            value: cityFilter,
            onChange: setCityFilter,
            options: [
              { value: 'all', label: t('admin.filters.allCities') },
              ...cities.map((c) => ({ value: c, label: c })),
            ],
          },
          {
            key: 'skinType',
            label: t('admin.filters.skinType'),
            value: skinFilter,
            onChange: setSkinFilter,
            options: [
              { value: 'all', label: t('admin.filters.allSkinTypes') },
              ...SKIN_TYPE_KEYS.map((k) => ({ value: k, label: t(`admin.skinTypes.${k}`) })),
            ],
          },
        ]}
        onClearFilters={() => {
          setCityFilter('all');
          setSkinFilter('all');
        }}
        onCreate={() => {
          setEditingItem(null);
          setModalOpen(true);
        }}
        onExportCsv={(rows) => exportToCsv('rosee-clients.csv', columns, rows)}
        onView={(row) => navigate(`/admin/clients/${row.id}`)}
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
            : `${t('admin.actions.create')} — ${t('admin.entities.client')}`
        }
        fields={formFields}
        initialValues={initialValues}
        onSubmit={handleSave}
      />
    </AdminLayout>
  );
}
