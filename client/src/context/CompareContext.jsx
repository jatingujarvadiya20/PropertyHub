import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CompareContext = createContext(null);
const KEY = 'propertyhub.compare';

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function CompareProvider({ children }) {
  const [items, setItems] = useState(read);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  const toggle = useCallback((property) => {
    setItems((list) => {
      const exists = list.some((p) => p._id === property._id);
      if (exists) return list.filter((p) => p._id !== property._id);
      if (list.length >= 4) return list;
      return [
        ...list,
        {
          _id: property._id,
          title: property.title,
          slug: property.slug,
          category: property.category,
          type: property.type,
          rent: property.rent,
          price: property.price,
          bedrooms: property.bedrooms,
          bathrooms: property.bathrooms,
          area: property.area,
          furnishing: property.furnishing,
          address: property.address,
          images: property.images,
          amenities: property.amenities,
          rating: property.rating,
        },
      ];
    });
  }, []);

  const remove = useCallback((id) => setItems((list) => list.filter((p) => p._id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  const has = useCallback((id) => items.some((p) => p._id === id), [items]);

  const value = useMemo(() => ({ items, toggle, remove, clear, has }), [items, toggle, remove, clear, has]);
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}

export default CompareContext;
