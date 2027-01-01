import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ordersRepo, productsRepo } from '../services/dataService.js';
import dayjs from 'dayjs';

const STORAGE_CART_KEY = 'rosee_cart';
const STORAGE_FAVORITES_KEY = 'rosee_favorites';

const CartContext = createContext(null);

/**
 * Gère le panier, les favoris, l'animation de vol vers le panier
 * et la validation de commande (création dans ordersRepo + décrément du stock).
 */
export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CART_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FAVORITES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [flyEvent, setFlyEvent] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(items));
    } catch {
      // Ignorer
    }
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignorer
    }
  }, [favorites]);

  /**
   * Ajoute un produit au panier et déclenche l'animation vers l'icône panier.
   */
  const addToCart = useCallback((product, shade, quantity = 1, sourceRect = null) => {
    if (!product || product.stock <= 0) return false;

    const shadeName = shade?.name || product.shades?.[0]?.name || 'Standard';
    const shadeHex = shade?.hex || product.shades?.[0]?.hex || '#E8C4C0';

    setItems((prev) => {
      const idx = prev.findIndex(
        (entry) => entry.productId === product.id && entry.shade === shadeName
      );
      if (idx > -1) {
        const next = [...prev];
        // Réutilise la ligne produit/teinte et empêche le panier de dépasser le stock connu.
        const nextQty = Math.min(product.stock, next[idx].qty + quantity);
        next[idx] = { ...next[idx], qty: nextQty };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          posterImage: product.posterImage,
          universe: product.universe,
          shade: shadeName,
          shadeHex,
          qty: Math.min(product.stock, quantity),
          maxStock: product.stock,
        },
      ];
    });

    if (sourceRect) {
      setFlyEvent({
        id: Date.now(),
        image: product.posterImage,
        from: {
          x: sourceRect.left + sourceRect.width / 2,
          y: sourceRect.top + sourceRect.height / 2,
        },
      });
    }

    return true;
  }, []);

  /** Ajuste une quantité, la borne au stock disponible et retire la ligne si elle tombe à zéro. */
  const updateQuantity = useCallback((productId, shade, delta) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.shade === shade) {
            const nextQty = Math.min(item.maxStock || 99, item.qty + delta);
            return nextQty > 0 ? { ...item, qty: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  }, []);

  /** Identifie une ligne par produit et nuance pour ne pas retirer les autres variantes. */
  const removeFromCart = useCallback((productId, shade) => {
    setItems((prev) =>
      prev.filter((item) => !(item.productId === productId && item.shade === shade))
    );
  }, []);

  /** Vide l'état du panier; l'effet de persistance supprime ensuite son contenu local. */
  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  /** Bascule un favori et renvoie au composant l'action effectuée pour adapter son toast. */
  const toggleFavorite = useCallback((productId) => {
    // Le booléen indique au composant appelant si ce clic ajoute ou retire le favori.
    let added = false;
    setFavorites((prev) => {
      if (prev.includes(productId)) {
        added = false;
        return prev.filter((id) => id !== productId);
      }
      added = true;
      return [...prev, productId];
    });
    return added;
  }, []);

  const isFavorite = useCallback(
    (productId) => favorites.includes(productId),
    [favorites]
  );

  /**
   * Valide la commande : crée une entrée dans ordersRepo et met à jour les stocks.
   */
  const placeOrder = useCallback(
    (shippingInfo, user) => {
      try {
        if (items.length === 0) {
          throw new Error('Panier vide');
        }
        const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
        const primaryUniverse = items[0]?.universe || 'skincare';
        const reference = `ROS-${Math.floor(1000 + Math.random() * 9000)}`;

        const newOrder = ordersRepo.create({
          id: `ord-${Date.now()}`,
          reference,
          clientId: user?.clientId || 'cli-01',
          customerName: shippingInfo.fullName,
          phone: shippingInfo.phone,
          address: shippingInfo.address,
          city: shippingInfo.city,
          date: dayjs().format('YYYY-MM-DD'),
          status: 'pending',
          universe: primaryUniverse,
          items: items.map((item) => ({
            productId: item.productId,
            qty: item.qty,
            unitPrice: item.price,
            shade: item.shade,
          })),
          total: subtotal,
        });

        // Le panier et les stocks partagent les dépôts locaux : chaque ligne commande met le stock à jour.
        items.forEach((cartItem) => {
          const current = productsRepo.getById(cartItem.productId);
          if (current) {
            const nextStock = Math.max(0, Number(current.stock) - cartItem.qty);
            productsRepo.update(current.id, { stock: nextStock });
          }
        });

        clearCart();
        return newOrder;
      } catch (error) {
        console.error('Erreur lors de la validation de commande:', error);
        throw error;
      }
    },
    [items, clearCart]
  );

  const totalCount = items.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        subtotal,
        favorites,
        isDrawerOpen,
        setIsDrawerOpen,
        flyEvent,
        clearFlyEvent: () => setFlyEvent(null),
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        toggleFavorite,
        isFavorite,
        placeOrder,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

/** Lit le panier partagé et exige que le composant soit sous CartProvider. */
export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart doit être utilisé dans un CartProvider');
  }
  return ctx;
}
