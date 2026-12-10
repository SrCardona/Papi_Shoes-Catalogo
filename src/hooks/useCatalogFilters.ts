import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { FilterState, Sneaker, SneakerGender } from '../types';
import { DEFAULT_FILTERS } from '../types';
import { conPrecioVigente } from '../lib/temporada';

/**
 * Toda la lógica de filtrado y orden del catálogo, fuera de la vista.
 * Incluye los filtros de precio y género que en la versión anterior existían
 * en el tipo pero nunca se aplicaban.
 */
export function useCatalogFilters(
  base: Sneaker[],
  seed?: Partial<FilterState>,
  /** Los filtros con que arranca la vista, cuando se vuelve a ella con "atrás". */
  inicial?: FilterState,
) {
  /* Filtros, orden y topes del deslizador trabajan con el precio que rige hoy:
     en Black Friday, "menor precio" y el filtro de presupuesto tienen que ver
     los 164.900 que muestra la tarjeta, no el precio de lista. */
  const sneakers = useMemo(() => base.map(conPrecioVigente), [base]);
  /* Una vista guardada antes de que las tallas y las marcas fueran de varias
     a la vez trae `size` y `brand` sueltos: se mezcla con los valores por
     defecto para que los campos nuevos existan y los viejos se ignoren. */
  const [filters, setFilters] = useState<FilterState>(() =>
    inicial ? sanear({ ...DEFAULT_FILTERS, ...seed, ...inicial }) : { ...DEFAULT_FILTERS, ...seed },
  );

  /* La marca suelta y el grupo "Otras marcas" se excluyen, y la regla vive solo
     aquí: si cada pantalla tuviera que acordarse de limpiar el otro campo,
     bastaría un olvido para filtrar por una marca dentro de un grupo que no la
     contiene y dejar el catálogo en cero sin que se entienda por qué. */
  const updateFilters = useCallback((patch: Partial<FilterState>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if (patch.brands?.length) next.brandGroup = [];
      if (patch.brandGroup?.length) next.brands = [];
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS, ...seed });
  }, [seed]);

  /* Las opciones se calculan sobre la línea que se está viendo, no sobre el
     catálogo entero. En /originales ofrecer Adidas —que solo tiene pares de uso
     diario— llevaba a un filtro sin resultados, y hacía que el conteo del menú
     de marcas no cuadrara con lo que se ve al llegar. */
  const enLinea = useMemo(
    () =>
      filters.category === 'all'
        ? sneakers
        : sneakers.filter((s) => s.category === filters.category),
    [sneakers, filters.category],
  );

  const availableBrands = useMemo(
    () => [...new Set(enLinea.map((s) => s.brand))].sort(),
    [enLinea],
  );

  const availableSizes = useMemo(
    () =>
      [...new Set(enLinea.flatMap((s) => s.sizes ?? []))].sort(
        (a, b) => Number(a) - Number(b),
      ),
    [enLinea],
  );

  /* Los topes del precio salen de la línea que se está viendo, por lo mismo que
     las marcas y las tallas. Estaban fijos en el modelo —de 100.000 a
     3.000.000— y el par más caro del catálogo vale 450.000: de las cincuenta y
     nueve posiciones del deslizador, cincuenta y dos mostraban lo mismo y las
     dos primeras dejaban el catálogo en cero. Se redondea a la decena de mil
     para que los extremos no queden en una cifra rota. */
  const priceBounds = useMemo(() => {
    const precios = enLinea.map((s) => s.price);
    if (!precios.length) return { min: 0, max: DEFAULT_FILTERS.maxPrice };
    return {
      min: Math.floor(Math.min(...precios) / 10_000) * 10_000,
      max: Math.ceil(Math.max(...precios) / 10_000) * 10_000,
    };
  }, [enLinea]);

  /* El texto con el que se busca de verdad va un paso detrás del que se
     escribe: React pinta primero la letra en el campo y filtra después, y si
     llega otra letra a mitad de camino abandona el filtrado viejo. Sin esto,
     cada tecla esperaba a que se rehiciera el catálogo entero y en un celular
     escribir "tenis" se congelaba cuatro segundos. */
  const consulta = useDeferredValue(filters.searchQuery);

  /* El texto donde se busca, armado una sola vez por par y no en cada tecla. */
  const textoDe = useMemo(
    () =>
      new Map(
        sneakers.map((s) => [
          s.id,
          [
            s.name,
            s.brand,
            s.model,
            s.sku,
            s.details.colorway,
            s.description,
            ...(s.sizes ?? []).map(String),
          ]
            .join(' ')
            .toLowerCase(),
        ]),
      ),
    [sneakers],
  );

  /* Cada grupo del panel cuenta sus opciones sin aplicarse a sí mismo: con la
     talla 38 marcada, el 39 tiene que decir cuántos pares sumaría, no cero. */
  const pasa = useCallback(
    (s: Sneaker, sin?: 'talla' | 'marca' | 'horma') => {
      const query = consulta.trim().toLowerCase();
      if (filters.category !== 'all' && s.category !== filters.category) return false;
      if (sin !== 'horma' && !cabeEnHorma(s, filters.gender)) return false;
      if (sin !== 'marca') {
        const marca = s.brand.toLowerCase();
        if (filters.brands.length && !filters.brands.some((b) => b.toLowerCase() === marca))
          return false;
        if (
          filters.brandGroup.length &&
          !filters.brandGroup.some((b) => b.toLowerCase() === marca)
        )
          return false;
      }
      if (filters.status !== 'all' && s.status !== filters.status) return false;
      if (
        sin !== 'talla' &&
        filters.sizes.length &&
        !s.sizes?.some((sz) => filters.sizes.includes(String(sz)))
      )
        return false;
      if (s.price < filters.minPrice || s.price > filters.maxPrice) return false;
      if (query && !textoDe.get(s.id)?.includes(query)) return false;
      return true;
    },
    [
      consulta,
      textoDe,
      filters.category,
      filters.gender,
      filters.brands,
      filters.brandGroup,
      filters.status,
      filters.sizes,
      filters.minPrice,
      filters.maxPrice,
    ],
  );

  const conteos = useMemo(() => {
    const porTalla = new Map<string, number>();
    const porMarca = new Map<string, number>();
    const porHorma = { mujer: 0, hombre: 0, unisex: 0 } as Record<SneakerGender, number>;
    for (const s of sneakers) {
      if (pasa(s, 'talla'))
        for (const t of new Set((s.sizes ?? []).map(String)))
          porTalla.set(t, (porTalla.get(t) ?? 0) + 1);
      if (pasa(s, 'marca')) porMarca.set(s.brand, (porMarca.get(s.brand) ?? 0) + 1);
      if (pasa(s, 'horma'))
        for (const h of ['mujer', 'hombre', 'unisex'] as const)
          if (cabeEnHorma(s, h)) porHorma[h]++;
    }
    return { porTalla, porMarca, porHorma };
  }, [sneakers, pasa]);

  const results = useMemo(() => {
    const matched = sneakers.filter((s) => pasa(s));

    const byNewest = (a: Sneaker, b: Sneaker) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();

    const discount = (s: Sneaker) =>
      s.originalPrice && s.originalPrice > s.price
        ? (s.originalPrice - s.price) / s.originalPrice
        : 0;

    switch (filters.sortBy) {
      case 'price-asc':
        return [...matched].sort((a, b) => a.price - b.price);
      case 'price-desc':
        return [...matched].sort((a, b) => b.price - a.price);
      case 'newest':
        return [...matched].sort(byNewest);
      case 'discount':
        return [...matched].sort((a, b) => discount(b) - discount(a));
      default:
        return [...matched].sort((a, b) => {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          return byNewest(a, b);
        });
    }
  }, [sneakers, pasa, filters.sortBy]);

  const activeFilterCount = useMemo(() => {
    /* La búsqueda no cuenta: se ve escrita en su campo. Cada talla y cada marca
       cuentan por separado, igual que las pastillas que se pueden quitar. */
    let n = 0;
    n += filters.brands.length;
    if (filters.brandGroup.length) n++;
    n += filters.sizes.length;
    if (filters.gender !== 'all') n++;
    if (filters.status !== 'all') n++;
    if (filters.minPrice > priceBounds.min || filters.maxPrice < priceBounds.max)
      n++;
    return n;
  }, [filters, priceBounds]);

  return {
    filters,
    updateFilters,
    resetFilters,
    results,
    availableBrands,
    availableSizes,
    priceBounds,
    activeFilterCount,
    conteos,
    lineaTieneVariosEstados: new Set(enLinea.map((s) => s.status)).size > 1,
    lineaTieneVariosPrecios: new Set(enLinea.map((s) => s.price)).size > 3,
  };
}

/* Un par unisex le sirve a los dos: entra en Dama y en Hombre. "Unisex"
   muestra solo esos. Un par sin horma anotada cuenta como unisex. */
function cabeEnHorma(s: Sneaker, horma: FilterState['gender']) {
  if (horma === 'all') return true;
  const suya = s.gender ?? 'unisex';
  return horma === 'unisex' ? suya === 'unisex' : suya === horma || suya === 'unisex';
}

function sanear(f: FilterState): FilterState {
  const lista = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  return { ...f, brands: lista(f.brands), sizes: lista(f.sizes), brandGroup: lista(f.brandGroup) };
}
