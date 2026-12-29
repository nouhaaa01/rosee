import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { useI18n } from '../../context/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  clientsRepo,
  ordersRepo,
  productsRepo,
} from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { DataTable } from '../../components/admin/DataTable.jsx';
import { EntityFormModal } from '../../components/admin/EntityFormModal.jsx';
import { EntityDetailView } from '../../components/admin/EntityDetailView.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { exportToCsv } from '../../utils/csvExport.js';
import { confirmAction } from '../../utils/confirmDialog.js';

const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

/**
 * Page CRUD complète pour les Commandes (/admin/orders et /admin/orders/:id)
 * avec filtres Statut et Période, changement de statut en ligne et facture PDF.
 */
export function OrdersAdminPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, localize, formatPrice } = useI18n();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const loadData = useCallback(() => {
    setOrders(ordersRepo.getAll());
    setClients(clientsRepo.getAll());
    setProducts(productsRepo.getAll());
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('rosee:data-reset', loadData);
    return () => window.removeEventListener('rosee:data-reset', loadData);
  }, [loadData]);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setEditingItem(null);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleInlineStatusChange = (orderId, nextStatus) => {
    ordersRepo.update(orderId, { status: nextStatus });
    loadData();
    showToast(t('admin.interactive.statusUpdated'), 'success');
  };

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const referenceDate = useMemo(() => {
    if (!orders.length) return dayjs();
    const maxTs = Math.max(...orders.map((o) => dayjs(o.date).valueOf()).filter(Boolean));
    return Number.isFinite(maxTs) ? dayjs(maxTs) : dayjs();
  }, [orders]);

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (periodFilter !== 'all') {
        const days = periodFilter === '30d' ? 30 : periodFilter === '90d' ? 90 : 365;
        if (!dayjs(order.date).isAfter(referenceDate.subtract(days + 1, 'day'))) return false;
      }
      return true;
    });
  }, [orders, statusFilter, periodFilter, referenceDate]);

  const handleDelete = async (item) => {
    const ok = await confirmAction({
      title: t('admin.dialogs.confirmDeleteTitle'),
      text: t('admin.dialogs.confirmDeleteText', { name: item.reference }),
      confirmText: t('admin.actions.delete'),
      cancelText: t('admin.dialogs.cancelBtn'),
    });
    if (!ok) return;

    ordersRepo.delete(item.id);
    loadData();
    showToast(t('admin.dialogs.deletedSuccess'), 'success');
    if (id === item.id) navigate('/admin/orders');
  };

  const handleSave = (values) => {
    const selectedProduct = productMap.get(values.productId);
    const qty = Math.max(1, Number(values.qty) || 1);

    if (editingItem) {
      const updatedTotal =
        values.overrideTotal !== '' && Number(values.overrideTotal) > 0
          ? Number(values.overrideTotal)
          : editingItem.total;
      ordersRepo.update(editingItem.id, {
        reference: values.reference.trim(),
        clientId: values.clientId,
        date: values.date,
        status: values.status,
        universe: values.universe,
        city: values.city.trim(),
        total: updatedTotal,
      });
      showToast(t('admin.dialogs.updatedSuccess'), 'success');
    } else {
      const unitPrice = selectedProduct?.price || 450;
      const items = [
        {
          productId: selectedProduct?.id || products[0]?.id,
          qty,
          unitPrice,
          shade: selectedProduct?.shades?.[0]?.name || t('admin.fields.defaultShadeName'),
        },
      ];
      ordersRepo.create({
        id: `ord-${Date.now().toString().slice(-5)}`,
        reference: values.reference.trim(),
        clientId: values.clientId,
        date: values.date || dayjs().format('YYYY-MM-DD'),
        status: values.status,
        universe: selectedProduct?.universe || values.universe || 'skincare',
        city: values.city.trim(),
        items,
        total: unitPrice * qty,
      });
      showToast(t('admin.dialogs.createdSuccess'), 'success');
    }
    loadData();
  };

  const formFields = useMemo(() => {
    const base = [
      { name: 'reference', label: t('admin.fields.reference'), required: true },
      { name: 'date', label: t('admin.fields.date'), type: 'date', required: true },
      {
        name: 'clientId',
        label: t('admin.fields.client'),
        type: 'select',
        required: true,
        options: clients.map((c) => ({ value: c.id, label: `${c.name} (${c.city})` })),
      },
      {
        name: 'status',
        label: t('admin.fields.status'),
        type: 'select',
        required: true,
        options: ORDER_STATUSES.map((s) => ({ value: s, label: t(`admin.status.${s}`) })),
      },
      { name: 'city', label: t('admin.fields.city'), required: true },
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
    ];

    if (!editingItem) {
      base.push(
        {
          name: 'productId',
          label: t('admin.entities.product'),
          type: 'select',
          required: true,
          options: products.map((p) => ({
            value: p.id,
            label: `${localize(p.name)} (${formatPrice(p.price)})`,
          })),
        },
        { name: 'qty', label: t('admin.fields.qty'), type: 'number', min: 1, required: true }
      );
    } else {
      base.push({
        name: 'overrideTotal',
        label: t('admin.fields.total'),
        type: 'number',
        min: 1,
        required: true,
      });
    }

    return base;
  }, [t, clients, products, editingItem, localize, formatPrice]);

  const initialValues = useMemo(() => {
    if (editingItem) {
      return {
        reference: editingItem.reference,
        date: editingItem.date,
        clientId: editingItem.clientId,
        status: editingItem.status,
        city: editingItem.city,
        universe: editingItem.universe || 'skincare',
        overrideTotal: editingItem.total,
      };
    }

    return {
      reference: `ROS-${2665 + orders.length}`,
      date: dayjs().format('YYYY-MM-DD'),
      clientId: clients[0]?.id || '',
      status: 'pending',
      city: clients[0]?.city || 'Casablanca',
      universe: 'skincare',
      productId: products[0]?.id || '',
      qty: 1,
    };
  }, [editingItem, orders.length, clients, products]);

  const statusTone = (status) => {
    if (status === 'delivered') return 'success';
    if (status === 'cancelled') return 'danger';
    if (status === 'shipped' || status === 'processing') return 'accent';
    return 'neutral';
  };

  if (id) {
    const order = orders.find((o) => o.id === id);
    if (!order) {
      return (
        <AdminLayout title={t('admin.entities.order')} onDataReset={loadData}>
          <p className="text-sm">{t('admin.table.emptyTitle')}</p>
        </AdminLayout>
      );
    }

    const client = clientMap.get(order.clientId);

    return (
      <AdminLayout
        title={`${order.reference}`}
        subtitle={`${client?.name || order.clientId} · ${order.date}`}
        onDataReset={loadData}
      >
        <EntityDetailView
          kicker={t('admin.entities.order')}
          title={order.reference}
          pdfFilename={`${order.reference}.pdf`}
          onBack={() => navigate('/admin/orders')}
          onEdit={() => {
            setEditingItem(order);
            setModalOpen(true);
          }}
          onDelete={() => handleDelete(order)}
          sections={[
            {
              title: t('admin.entities.order'),
              fields: [
                { label: t('admin.fields.reference'), value: order.reference },
                { label: t('admin.fields.date'), value: order.date },
                { label: t('admin.fields.client'), value: client ? `${client.name} (${client.email})` : order.clientId },
                { label: t('admin.fields.city'), value: order.city },
                { label: t('admin.fields.universe'), value: t(`nav.${order.universe || 'skincare'}`) },
                { label: t('admin.fields.status'), value: t(`admin.status.${order.status}`) },
                { label: t('admin.fields.total'), value: formatPrice(order.total) },
              ],
            },
          ]}
          extraSlot={
            <div>
              <h3 className="text-xs uppercase tracking-[0.18em] mb-3" style={{ color: 'var(--color-text-muted)' }}>
                {t('admin.fields.items')}
              </h3>
              <div className="overflow-x-auto border" style={{ borderColor: 'var(--color-border)' }}>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                      <th className="py-2.5 px-3 text-start">{t('admin.entities.product')}</th>
                      <th className="py-2.5 px-3 text-start">{t('admin.fields.shade')}</th>
                      <th className="py-2.5 px-3 text-end">{t('admin.fields.qty')}</th>
                      <th className="py-2.5 px-3 text-end">{t('admin.fields.unitPrice')}</th>
                      <th className="py-2.5 px-3 text-end">{t('admin.fields.total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items || []).map((item, idx) => {
                      const prod = productMap.get(item.productId);
                      return (
                        <tr key={`${item.productId}-${idx}`} className="border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
                          <td className="py-2.5 px-3 font-medium">
                            {prod ? localize(prod.name) : item.productId}
                          </td>
                          <td className="py-2.5 px-3">{item.shade || '—'}</td>
                          <td className="py-2.5 px-3 text-end tabular-nums">{item.qty}</td>
                          <td className="py-2.5 px-3 text-end tabular-nums">{formatPrice(item.unitPrice)}</td>
                          <td className="py-2.5 px-3 text-end tabular-nums font-semibold">
                            {formatPrice((item.qty || 1) * (item.unitPrice || 0))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          }
        />

        <EntityFormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`${t('admin.actions.edit')} — ${order.reference}`}
          fields={formFields}
          initialValues={initialValues}
          onSubmit={handleSave}
        />
      </AdminLayout>
    );
  }

  const columns = [
    {
      key: 'reference',
      label: t('admin.fields.reference'),
      sortable: true,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.reference}</span>,
    },
    {
      key: 'clientId',
      label: t('admin.fields.client'),
      sortable: true,
      sortValue: (r) => clientMap.get(r.clientId)?.name || '',
      exportValue: (r) => clientMap.get(r.clientId)?.name || r.clientId,
      render: (r) => (
        <div>
          <p className="font-medium">{clientMap.get(r.clientId)?.name || r.clientId}</p>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {r.city}
          </span>
        </div>
      ),
    },
    {
      key: 'date',
      label: t('admin.fields.date'),
      sortable: true,
      render: (r) => <span className="tabular-nums text-xs">{r.date}</span>,
    },
    {
      key: 'universe',
      label: t('admin.fields.universe'),
      sortable: true,
      exportValue: (r) => t(`nav.${r.universe || 'skincare'}`),
      render: (r) => (
        <Badge tone={r.universe === 'makeup' ? 'accent' : 'success'}>
          {t(`nav.${r.universe || 'skincare'}`)}
        </Badge>
      ),
    },
    {
      key: 'status',
      label: t('admin.fields.status'),
      sortable: true,
      exportValue: (r) => t(`admin.status.${r.status}`),
      render: (r) => {
        const tone = statusTone(r.status);
        const bgColor =
          tone === 'success'
            ? 'rgba(78, 122, 81, 0.14)'
            : tone === 'danger'
              ? 'rgba(179, 18, 63, 0.14)'
              : tone === 'accent'
                ? 'var(--color-surface)'
                : 'transparent';
        const textColor =
          tone === 'success'
            ? 'var(--color-success)'
            : tone === 'danger'
              ? 'var(--color-danger)'
              : 'var(--color-text)';
        return (
          <select
            value={r.status}
            aria-label={`${t('admin.fields.status')} — ${r.reference}`}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleInlineStatusChange(r.id, e.target.value)}
            className="px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] font-medium border cursor-pointer focus:outline-none transition-colors"
            style={{
              backgroundColor: bgColor,
              color: textColor,
              borderColor: 'var(--color-border)',
            }}
          >
            {ORDER_STATUSES.map((s) => (
              <option
                key={s}
                value={s}
                style={{
                  backgroundColor: 'var(--color-surface-elevated)',
                  color: 'var(--color-text)',
                }}
              >
                {t(`admin.status.${s}`)}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      key: 'total',
      label: t('admin.fields.total'),
      sortable: true,
      align: 'end',
      render: (r) => <span className="tabular-nums font-semibold">{formatPrice(r.total)}</span>,
    },
  ];

  return (
    <AdminLayout
      title={t('admin.nav.orders')}
      subtitle={t('admin.entities.ordersSubtitle')}
      onDataReset={loadData}
    >
      <DataTable
        data={filtered}
        columns={columns}
        searchFields={['reference', 'city', (r) => clientMap.get(r.clientId)?.name]}
        defaultSort={{ key: 'date', direction: 'desc' }}
        filters={[
          {
            key: 'status',
            label: t('admin.filters.status'),
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: t('admin.filters.allStatuses') },
              ...ORDER_STATUSES.map((s) => ({ value: s, label: t(`admin.status.${s}`) })),
            ],
          },
          {
            key: 'period',
            label: t('admin.filters.period'),
            value: periodFilter,
            onChange: setPeriodFilter,
            options: [
              { value: 'all', label: t('admin.filters.periodAll') },
              { value: '30d', label: t('admin.filters.period30') },
              { value: '90d', label: t('admin.filters.period90') },
              { value: '365d', label: t('admin.filters.period365') },
            ],
          },
        ]}
        onClearFilters={() => {
          setStatusFilter('all');
          setPeriodFilter('all');
        }}
        onCreate={() => {
          setEditingItem(null);
          setModalOpen(true);
        }}
        onExportCsv={(rows) => exportToCsv('rosee-commandes.csv', columns, rows)}
        onView={(row) => navigate(`/admin/orders/${row.id}`)}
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
            ? `${t('admin.actions.edit')} — ${editingItem.reference}`
            : `${t('admin.actions.create')} — ${t('admin.entities.order')}`
        }
        fields={formFields}
        initialValues={initialValues}
        onSubmit={handleSave}
      />
    </AdminLayout>
  );
}
