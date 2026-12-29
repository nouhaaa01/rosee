import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { motion } from 'motion/react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  RadialLinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line, Pie, PolarArea } from 'react-chartjs-2';
import { useAuth } from '../../context/AuthContext.jsx';
import { useI18n } from '../../context/I18nContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  categoriesRepo,
  clientsRepo,
  ordersRepo,
  productsRepo,
} from '../../services/dataService.js';
import { AdminLayout } from '../../components/admin/AdminLayout.jsx';
import { KpiCard } from '../../components/admin/KpiCard.jsx';
import { Button } from '../../components/ui/Button.jsx';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  RadialLinearScale,
  Filler,
  Tooltip,
  Legend
);

const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];

/**
 * Tableau de bord analytique et interactif de l'atelier Rosée :
 * - Actions rapides, cartes KPI cliquables et 5 graphiques Chart.js dynamiques
 * - Suivi en direct des dernières commandes (changement de statut instantané)
 * - Alertes stock et réapprovisionnement en 1 clic
 */
export function AdminDashboardPage() {
  const { user } = useAuth();
  const { t, localize, formatPrice, lang } = useI18n();
  const { darkMode, reducedMotion } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const periodSelectId = useId();
  const universeSelectId = useId();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [clients, setClients] = useState([]);
  const [orders, setOrders] = useState([]);

  const [periodFilter, setPeriodFilter] = useState('all');
  const [universeFilter, setUniverseFilter] = useState('all');

  const loadAll = useCallback(() => {
    setProducts(productsRepo.getAll());
    setCategories(categoriesRepo.getAll());
    setClients(clientsRepo.getAll());
    setOrders(ordersRepo.getAll());
  }, []);

  useEffect(() => {
    loadAll();
    const handleReset = () => loadAll();
    window.addEventListener('rosee:data-reset', handleReset);
    return () => window.removeEventListener('rosee:data-reset', handleReset);
  }, [loadAll]);

  const referenceDate = useMemo(() => {
    if (!orders.length) return dayjs();
    const maxTs = Math.max(...orders.map((o) => dayjs(o.date).valueOf()).filter(Boolean));
    return Number.isFinite(maxTs) ? dayjs(maxTs) : dayjs();
  }, [orders]);

  const filteredProducts = useMemo(() => {
    if (universeFilter === 'all') return products;
    return products.filter((p) => p.universe === universeFilter);
  }, [products, universeFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (universeFilter !== 'all' && order.universe !== universeFilter) return false;
      if (periodFilter === 'all') return true;
      const daysMap = { day: 1, week: 7, month: 30, year: 365 };
      const days = daysMap[periodFilter] ?? 365;
      return dayjs(order.date).isAfter(referenceDate.subtract(days, 'day'));
    });
  }, [orders, universeFilter, periodFilter, referenceDate]);

  const validOrders = useMemo(
    () => filteredOrders.filter((o) => o.status !== 'cancelled'),
    [filteredOrders]
  );

  // Met à jour dynamiquement la liste des clients lorsque les filtres période ou univers sont actifs
  const filteredClients = useMemo(() => {
    if (periodFilter === 'all' && universeFilter === 'all') return clients;
    const activeClientIds = new Set(filteredOrders.map((o) => o.clientId));
    return clients.filter((c) => activeClientIds.has(c.id));
  }, [clients, filteredOrders, periodFilter, universeFilter]);

  const kpis = useMemo(() => {
    const totalRevenue = validOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
    const outOfStock = filteredProducts.filter((p) => Number(p.stock) <= 0).length;
    const avgBasket = validOrders.length > 0 ? totalRevenue / validOrders.length : 0;

    return {
      productsCount: filteredProducts.length,
      clientsCount: filteredClients.length,
      ordersCount: filteredOrders.length,
      totalRevenue,
      outOfStock,
      avgBasket,
    };
  }, [filteredProducts, filteredClients.length, filteredOrders.length, validOrders]);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  // 5 dernières commandes triées par date décroissante pour suivi en direct
  const recentOrders = useMemo(
    () => [...filteredOrders].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5),
    [filteredOrders]
  );

  // Produits avec stock faible (<= 10)
  const lowStockProducts = useMemo(
    () =>
      [...filteredProducts]
        .filter((p) => Number(p.stock) <= 10)
        .sort((a, b) => Number(a.stock) - Number(b.stock))
        .slice(0, 5),
    [filteredProducts]
  );

  const handleQuickOrderStatus = (orderId, nextStatus) => {
    ordersRepo.update(orderId, { status: nextStatus });
    loadAll();
    showToast(t('admin.interactive.statusUpdated'), 'success');
  };

  const handleQuickRestock = (product, amount) => {
    const nextStock = Math.max(0, Number(product.stock || 0) + amount);
    productsRepo.update(product.id, { stock: nextStock });
    loadAll();
    showToast(`${localize(product.name)} · ${t('admin.interactive.stockUpdated')} (${nextStock})`, 'success');
  };

  const chartColors = useMemo(
    () => ({
      text: darkMode ? '#EAE0DA' : '#211819',
      muted: darkMode ? '#B4A7A0' : '#6E5D5F',
      grid: darkMode ? 'rgba(246, 239, 234, 0.08)' : 'rgba(33, 24, 25, 0.08)',
      sage: '#7F9A7E',
      sageFill: darkMode ? 'rgba(169, 188, 168, 0.24)' : 'rgba(111, 136, 110, 0.18)',
      rose: '#D49A94',
      plum: '#B3123F',
      champagne: '#C89E6B',
      slate: '#7E8696',
    }),
    [darkMode]
  );

  const commonOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: chartColors.text,
            font: { family: lang === 'ar' ? 'Tajawal' : 'Manrope', size: 11 },
            boxWidth: 12,
          },
        },
        tooltip: {
          backgroundColor: darkMode ? '#2A2422' : '#FFFFFF',
          titleColor: darkMode ? '#F6EFEA' : '#211819',
          bodyColor: darkMode ? '#EAE0DA' : '#4A3D3F',
          borderColor: darkMode ? 'rgba(246,239,234,0.15)' : 'rgba(33,24,25,0.14)',
          borderWidth: 1,
        },
      },
      scales: {
        x: {
          ticks: { color: chartColors.muted, font: { size: 11 } },
          grid: { color: chartColors.grid },
        },
        y: {
          ticks: { color: chartColors.muted, font: { size: 11 } },
          grid: { color: chartColors.grid },
        },
      },
    }),
    [chartColors, darkMode, lang]
  );

  const monthlyRevenueData = useMemo(() => {
    const monthsMap = new Map();
    for (let m = 0; m < 12; m += 1) {
      const monthKey = dayjs(`2026-${String(m + 1).padStart(2, '0')}-01`).format('YYYY-MM');
      monthsMap.set(monthKey, 0);
    }

    validOrders.forEach((order) => {
      const key = dayjs(order.date).format('YYYY-MM');
      monthsMap.set(key, (monthsMap.get(key) || 0) + (Number(order.total) || 0));
    });

    const entries = Array.from(monthsMap.entries());
    const labels = entries.map(([ym]) => {
      const dateObj = dayjs(`${ym}-01`).toDate();
      return dateObj.toLocaleDateString(lang === 'ar' ? 'ar-MA' : lang === 'en' ? 'en-US' : 'fr-FR', {
        month: 'short',
      });
    });

    return {
      labels,
      values: entries.map(([, val]) => val),
      chartData: {
        labels,
        datasets: [
          {
            label: t('admin.dashboard.revenueLabel'),
            data: entries.map(([, val]) => val),
            borderColor: chartColors.sage,
            backgroundColor: chartColors.sageFill,
            fill: true,
            tension: 0.35,
            pointRadius: 3,
            pointBackgroundColor: chartColors.sage,
          },
        ],
      },
    };
  }, [validOrders, chartColors, lang, t]);

  const ordersStatusData = useMemo(() => {
    const counts = ORDER_STATUSES.map(
      (status) => filteredOrders.filter((order) => order.status === status).length
    );

    return {
      labels: ORDER_STATUSES.map((s) => t(`admin.status.${s}`)),
      datasets: [
        {
          data: counts,
          backgroundColor: [
            chartColors.slate,
            chartColors.rose,
            chartColors.champagne,
            chartColors.sage,
            chartColors.plum,
          ],
          borderWidth: 0,
        },
      ],
    };
  }, [filteredOrders, chartColors, t]);

  const categoryRevenueData = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const catTotals = new Map();

    categories
      .filter((c) => universeFilter === 'all' || c.universe === universeFilter)
      .forEach((cat) => catTotals.set(cat.id, 0));

    validOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const prod = productMap.get(item.productId);
        if (!prod) return;
        if (universeFilter !== 'all' && prod.universe !== universeFilter) return;
        const rev = (Number(item.qty) || 1) * (Number(item.unitPrice) || prod.price || 0);
        catTotals.set(prod.categoryId, (catTotals.get(prod.categoryId) || 0) + rev);
      });
    });

    const visibleCats = categories.filter((c) => catTotals.has(c.id));
    return {
      labels: visibleCats.map((c) => localize(c.name)),
      datasets: [
        {
          label: t('admin.dashboard.revenueLabel'),
          data: visibleCats.map((c) => catTotals.get(c.id) || 0),
          backgroundColor: visibleCats.map((c) =>
            c.universe === 'makeup' ? chartColors.plum : chartColors.sage
          ),
          borderRadius: 2,
        },
      ],
    };
  }, [categories, products, validOrders, universeFilter, localize, chartColors, t]);

  const topProductsData = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const qtyMap = new Map();

    validOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const prod = productMap.get(item.productId);
        if (!prod) return;
        if (universeFilter !== 'all' && prod.universe !== universeFilter) return;
        qtyMap.set(prod.id, (qtyMap.get(prod.id) || 0) + (Number(item.qty) || 1));
      });
    });

    const sorted = Array.from(qtyMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      labels: sorted.map(([id]) => localize(productMap.get(id)?.name) || id),
      datasets: [
        {
          label: t('admin.dashboard.unitsSold'),
          data: sorted.map(([, qty]) => qty),
          backgroundColor: [
            chartColors.champagne,
            chartColors.sage,
            chartColors.rose,
            chartColors.plum,
            chartColors.slate,
          ],
          borderWidth: 0,
        },
      ],
    };
  }, [products, validOrders, universeFilter, localize, chartColors, t]);

  const clientsCityData = useMemo(() => {
    const cityCounts = new Map();
    filteredClients.forEach((cli) => {
      const city = cli.city || t('common.other');
      cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
    });
    const sortedCities = Array.from(cityCounts.entries()).sort((a, b) => b[1] - a[1]);

    return {
      labels: sortedCities.map(([city]) => city),
      datasets: [
        {
          data: sortedCities.map(([, count]) => count),
          backgroundColor: [
            chartColors.sage,
            chartColors.champagne,
            chartColors.rose,
            chartColors.plum,
            chartColors.slate,
            '#967AA1',
            '#B8926A',
          ],
          borderWidth: 0,
        },
      ],
    };
  }, [filteredClients, chartColors, t]);

  return (
    <AdminLayout
      title={t('admin.dashboard.title')}
      subtitle={t('admin.dashboard.subtitle')}
      onDataReset={loadAll}
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor={periodSelectId} className="sr-only">
            {t('admin.filters.period')}
          </label>
          <select
            id={periodSelectId}
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="px-3 py-2 text-xs border outline-none"
            style={{
              backgroundColor: 'var(--color-surface-elevated)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <option value="all">{t('admin.filters.periodAll')}</option>
            <option value="day">{t('admin.filters.periodDay')}</option>
            <option value="week">{t('admin.filters.periodWeek')}</option>
            <option value="month">{t('admin.filters.periodMonth')}</option>
            <option value="year">{t('admin.filters.periodYear')}</option>
          </select>

          <label htmlFor={universeSelectId} className="sr-only">
            {t('admin.filters.universe')}
          </label>
          <select
            id={universeSelectId}
            value={universeFilter}
            onChange={(e) => setUniverseFilter(e.target.value)}
            className="px-3 py-2 text-xs border outline-none"
            style={{
              backgroundColor: 'var(--color-surface-elevated)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            <option value="all">{t('admin.filters.allUniverses')}</option>
            <option value="skincare">{t('nav.skincare')}</option>
            <option value="makeup">{t('nav.makeup')}</option>
          </select>
        </div>
      }
    >
      {/* Bandeau interactif d'accueil et actions rapides */}
      <motion.section
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="border p-5 sm:p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{
          borderColor: 'var(--color-border)',
          backgroundColor: 'var(--color-surface)',
        }}
      >
        <div>
          <span className="text-[11px] uppercase tracking-[0.18em]" style={{ color: 'var(--color-text-muted)' }}>
            {t('admin.interactive.welcome')}
          </span>
          <p className="font-display text-xl sm:text-2xl mt-1">
            {user?.name || t('admin.roleAdmin')} — {t('brand')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="sm" onClick={() => navigate('/admin/products?action=new')}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            {t('admin.interactive.newProduct')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/admin/orders?action=new')}>
            <i className="bi bi-bag-plus me-1" aria-hidden="true" />
            {t('admin.interactive.newOrder')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/catalog')}>
            <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" />
            {t('admin.interactive.openStorefront')}
          </Button>
        </div>
      </motion.section>

      {/* Grille des 6 KPI cliquables */}
      <section aria-label={t('admin.dashboard.kpiSection')} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
        <KpiCard
          label={t('admin.dashboard.kpiProducts')}
          value={kpis.productsCount}
          icon="bi-droplet"
          sparkline={[24, 26, 28, 30, 31, kpis.productsCount]}
          onClick={() => navigate('/admin/products')}
        />
        <KpiCard
          label={t('admin.dashboard.kpiClients')}
          value={kpis.clientsCount}
          icon="bi-people"
          sparkline={[18, 21, 24, 26, 29, kpis.clientsCount]}
          onClick={() => navigate('/admin/clients')}
        />
        <KpiCard
          label={t('admin.dashboard.kpiOrders')}
          value={kpis.ordersCount}
          icon="bi-bag-check"
          sparkline={[5, 8, 12, 10, 14, Math.max(2, kpis.ordersCount)]}
          onClick={() => navigate('/admin/orders')}
        />
        <KpiCard
          label={t('admin.dashboard.kpiRevenue')}
          value={kpis.totalRevenue}
          formatter={(val) => formatPrice(Math.round(val))}
          icon="bi-currency-exchange"
          tone="success"
          sparkline={monthlyRevenueData.values.slice(-6)}
          onClick={() => navigate('/admin/orders')}
        />
        <KpiCard
          label={t('admin.dashboard.kpiOutOfStock')}
          value={kpis.outOfStock}
          icon="bi-exclamation-triangle"
          tone={kpis.outOfStock > 0 ? 'danger' : 'success'}
          sparkline={[2, 1, 2, 0, 1, kpis.outOfStock]}
          onClick={() => navigate('/admin/products')}
        />
        <KpiCard
          label={t('admin.dashboard.kpiAvgBasket')}
          value={kpis.avgBasket}
          formatter={(val) => formatPrice(Math.round(val))}
          icon="bi-graph-up-arrow"
          sparkline={[480, 540, 510, 620, 590, Math.round(kpis.avgBasket)]}
          onClick={() => navigate('/admin/orders')}
        />
      </section>

      {/* Modules interactifs en direct : Suivi commandes & Réassort rapide */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8">
        {/* Dernières commandes avec changement de statut instantané */}
        <div
          className="lg:col-span-7 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg">{t('admin.interactive.recentOrders')}</h2>
            <button
              type="button"
              onClick={() => navigate('/admin/orders')}
              className="text-xs underline underline-offset-4 hover:opacity-70"
            >
              {t('common.view')}
            </button>
          </div>
          <div className="flex flex-col divide-y" style={{ borderColor: 'var(--color-border)' }}>
            {recentOrders.map((ord) => (
              <div
                key={ord.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b last:border-b-0"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <button
                  type="button"
                  onClick={() => navigate(`/admin/orders/${ord.id}`)}
                  className="text-start hover:opacity-75"
                >
                  <span className="font-mono text-xs font-semibold">{ord.reference}</span>
                  <span className="mx-2 opacity-40">·</span>
                  <span className="text-sm font-medium">{clientMap.get(ord.clientId)?.name || ord.clientId}</span>
                  <span className="block text-xs tabular-nums" style={{ color: 'var(--color-text-muted)' }}>
                    {ord.date} · {formatPrice(ord.total)}
                  </span>
                </button>

                <select
                  aria-label={`${t('admin.fields.status')} ${ord.reference}`}
                  value={ord.status}
                  onChange={(e) => handleQuickOrderStatus(ord.id, e.target.value)}
                  className="px-2.5 py-1.5 text-xs border outline-none shrink-0"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-text)',
                  }}
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`admin.status.${st}`)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Réassort stock en 1 clic */}
        <div
          className="lg:col-span-5 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg">{t('admin.interactive.lowStockTitle')}</h2>
            <button
              type="button"
              onClick={() => navigate('/admin/products')}
              className="text-xs underline underline-offset-4 hover:opacity-70"
            >
              {t('common.view')}
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: 'var(--color-text-muted)' }}>
              {t('admin.interactive.allStockHealthy')}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {lowStockProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="p-3 border flex items-center justify-between gap-3"
                  style={{
                    borderColor: 'var(--color-border)',
                    backgroundColor: 'var(--color-surface)',
                  }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{localize(prod.name)}</p>
                    <span
                      className="text-xs tabular-nums"
                      style={{ color: prod.stock <= 0 ? 'var(--color-danger)' : 'var(--color-text-muted)' }}
                    >
                      {t('admin.fields.stock')}: {prod.stock}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickRestock(prod, 5)}
                      className="px-2.5 py-1 border text-xs hover:opacity-80 tabular-nums"
                      style={{
                        borderColor: 'var(--color-border)',
                        backgroundColor: 'var(--color-surface-elevated)',
                      }}
                    >
                      {t('admin.interactive.restock5')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickRestock(prod, 10)}
                      className="px-2.5 py-1 border text-xs hover:opacity-80 tabular-nums"
                      style={{
                        borderColor: 'var(--color-accent)',
                        backgroundColor: 'var(--color-accent)',
                        color: 'var(--color-on-accent)',
                      }}
                    >
                      {t('admin.interactive.restock10')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Grille des 5 graphiques Chart.js */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className="lg:col-span-8 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-lg mb-4">{t('admin.dashboard.chartMonthlyRevenue')}</h2>
          <div className="h-[290px]">
            <Line
              data={monthlyRevenueData.chartData}
              options={{
                ...commonOptions,
                plugins: { ...commonOptions.plugins, legend: { display: false } },
              }}
            />
          </div>
        </div>

        <div
          className="lg:col-span-4 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-lg mb-4">{t('admin.dashboard.chartOrdersByStatus')}</h2>
          <div className="h-[290px]">
            <Doughnut
              data={ordersStatusData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                  ...commonOptions.plugins,
                  legend: {
                    ...commonOptions.plugins.legend,
                    position: 'bottom',
                  },
                },
              }}
            />
          </div>
        </div>

        <div
          className="lg:col-span-6 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-lg mb-4">{t('admin.dashboard.chartCategoryRevenue')}</h2>
          <div className="h-[280px]">
            <Bar
              data={categoryRevenueData}
              options={{
                ...commonOptions,
                plugins: { ...commonOptions.plugins, legend: { display: false } },
              }}
            />
          </div>
        </div>

        <div
          className="lg:col-span-6 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-lg mb-4">{t('admin.dashboard.chartTopProducts')}</h2>
          <div className="h-[280px]">
            <Pie
              data={topProductsData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  ...commonOptions.plugins,
                  legend: {
                    ...commonOptions.plugins.legend,
                    position: 'bottom',
                  },
                },
              }}
            />
          </div>
        </div>

        <div
          className="lg:col-span-12 border p-5 sm:p-6"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface-elevated)',
          }}
        >
          <h2 className="font-display text-lg mb-4">{t('admin.dashboard.chartClientsByCity')}</h2>
          <div className="h-[280px] max-w-2xl mx-auto">
            <PolarArea
              data={clientsCityData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  r: {
                    ticks: { color: chartColors.muted, backdropColor: 'transparent' },
                    grid: { color: chartColors.grid },
                  },
                },
                plugins: {
                  ...commonOptions.plugins,
                  legend: {
                    ...commonOptions.plugins.legend,
                    position: 'right',
                  },
                },
              }}
            />
          </div>
        </div>
      </section>
    </AdminLayout>
  );
}
