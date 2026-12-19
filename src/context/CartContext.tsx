import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { MenuItem, Restaurant } from '@shared/types';

export interface CartItem {
  menuItemId: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
}

interface CartContextValue {
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartItem[];
  totalCount: number;
  subtotalMinor: number;
  addItem: (restaurant: Pick<Restaurant, 'id' | 'name'>, item: MenuItem) => void;
  updateQty: (menuItemId: string, quantity: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = useCallback((restaurant: Pick<Restaurant, 'id' | 'name'>, item: MenuItem) => {
    setItems((prev) => {
      // Single-restaurant cart rule (conservative batching alignment)
      if (restaurantId && restaurantId !== restaurant.id) {
        setRestaurantId(restaurant.id);
        setRestaurantName(restaurant.name);
        return [
          {
            menuItemId: item.id,
            name: item.name,
            unitPriceMinor: item.priceMinor,
            quantity: 1,
          },
        ];
      }
      setRestaurantId(restaurant.id);
      setRestaurantName(restaurant.name);
      const existing = prev.find((i) => i.menuItemId === item.id);
      if (existing) {
        return prev.map((i) =>
          i.menuItemId === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          unitPriceMinor: item.priceMinor,
          quantity: 1,
        },
      ];
    });
  }, [restaurantId]);

  const updateQty = useCallback((menuItemId: string, quantity: number) => {
    setItems((prev) => {
      const next =
        quantity <= 0
          ? prev.filter((i) => i.menuItemId !== menuItemId)
          : prev.map((i) => (i.menuItemId === menuItemId ? { ...i, quantity } : i));
      if (next.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
      }
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setRestaurantId(null);
    setRestaurantName(null);
    setItems([]);
  }, []);

  const value = useMemo(() => {
    const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotalMinor = items.reduce((sum, i) => sum + i.unitPriceMinor * i.quantity, 0);
    return {
      restaurantId,
      restaurantName,
      items,
      totalCount,
      subtotalMinor,
      addItem,
      updateQty,
      clearCart,
    };
  }, [restaurantId, restaurantName, items, addItem, updateQty, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
