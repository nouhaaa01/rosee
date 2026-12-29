import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import Lenis from 'lenis';
import { I18nProvider } from './context/I18nContext.jsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { initializeStoreData } from './services/dataService.js';
import { Preloader } from './components/layout/Preloader.jsx';
import { CustomCursor } from './components/layout/CustomCursor.jsx';
import { FlyToCartLayer } from './components/layout/FlyToCartLayer.jsx';
import { Navbar } from './components/layout/Navbar.jsx';
import { CartDrawer } from './components/layout/CartDrawer.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { ProductDetailPage } from './pages/ProductDetailPage.jsx';
import { AccountPage } from './pages/AccountPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { ProductsAdminPage } from './pages/admin/ProductsAdminPage.jsx';
import { CategoriesAdminPage } from './pages/admin/CategoriesAdminPage.jsx';
import { BrandsAdminPage } from './pages/admin/BrandsAdminPage.jsx';
import { ClientsAdminPage } from './pages/admin/ClientsAdminPage.jsx';
import { OrdersAdminPage } from './pages/admin/OrdersAdminPage.jsx';
import { ApisAdminPage } from './pages/admin/ApisAdminPage.jsx';

/**
 * Enveloppe chaque page avec une transition fluide (fondu + glissement)
 * à l'entrée comme à la sortie via AnimatePresence.
 */
function AnimatedPage({ children }) {
  const { reducedMotion } = useTheme();
  return (
    <motion.div
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -10 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Gère les routes de l'application avec transitions AnimatePresence
 * entre les vues boutique et navigation fluide dans l'administration.
 */
function AppRoutes() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const routeKey = isAdminRoute ? location.pathname : location.pathname;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={routeKey}>
        <Route
          path="/"
          element={
            <AnimatedPage>
              <HomePage />
            </AnimatedPage>
          }
        />
        <Route
          path="/catalog"
          element={
            <AnimatedPage>
              <CatalogPage />
            </AnimatedPage>
          }
        />
        <Route
          path="/product/:id"
          element={
            <AnimatedPage>
              <ProductDetailPage />
            </AnimatedPage>
          }
        />
        <Route
          path="/login"
          element={
            <AnimatedPage>
              <LoginPage />
            </AnimatedPage>
          }
        />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <AnimatedPage>
                <AccountPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <AdminDashboardPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/products"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <ProductsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/products/:id"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <ProductsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/categories"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <CategoriesAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/categories/:id"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <CategoriesAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/brands"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <BrandsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/brands/:id"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <BrandsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/clients"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <ClientsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/clients/:id"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <ClientsAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <OrdersAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders/:id"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <OrdersAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/apis"
          element={
            <ProtectedRoute requiredRole="admin">
              <AnimatedPage>
                <ApisAdminPage />
              </AnimatedPage>
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={
            <AnimatedPage>
              <HomePage />
            </AnimatedPage>
          }
        />
      </Routes>
    </AnimatePresence>
  );
}

/**
 * Adapte le chrome (Navbar & Footer boutique) en masquant la barre boutique
 * sur les routes de l'atelier d'administration (/admin/*), et désactive Lenis
 * dans l'admin afin de préserver le défilement natif des modales et tableaux.
 */
function LayoutChrome({ dataReady }) {
  const location = useLocation();
  const { reducedMotion } = useTheme();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (reducedMotion || isAdminRoute) return undefined;
    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });
    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [reducedMotion, isAdminRoute]);

  return (
    <>
      {!isAdminRoute && <Navbar />}
      {!isAdminRoute && <CartDrawer />}
      {dataReady && <AppRoutes />}
      {!isAdminRoute && <Footer />}
    </>
  );
}

/**
 * Coquille applicative avec chargement initial asynchrone des fichiers JSON.
 */
function AppShell() {
  const [dataReady, setDataReady] = useState(false);

  // Charge les 5 collections JSON dans localStorage au démarrage
  useEffect(() => {
    let active = true;
    initializeStoreData().finally(() => {
      if (active) setDataReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <BrowserRouter>
      <Preloader ready={dataReady} />
      <CustomCursor />
      <FlyToCartLayer />
      <LayoutChrome dataReady={dataReady} />
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
              <AppShell />
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
