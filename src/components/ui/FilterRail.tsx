import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownUp, Check, Search, SlidersHorizontal, X } from 'lucide-react';
import type { FilterState, SneakerGender, SneakerStatus } from '../../types';
import { useStore } from '../../context/StoreContext';
import { useOcultarAlBajar } from '../../hooks/useOcultarAlBajar';
import { cx, formatPrice } from '../../lib/utils';

/* Mismo corte que `lg` de Tailwind: desde ahí los filtros van en la columna. */
const ESCRITORIO = '(min-width: 1024px)';

function useEsEscritorio() {
  const [es, setEs] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(ESCRITORIO).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(ESCRITORIO);
    const cambio = () => setEs(mq.matches);
    mq.addEventListener('change', cambio);
    return () => mq.removeEventListener('change', cambio);
  }, []);
  return es;
}

export interface Conteos {
  porTalla: Map<string, number>;
  porMarca: Map<string, number>;
  porHorma: Record<SneakerGender, number>;
}

export interface FiltrosProps {
  filters: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
  brands: string[];
  sizes: (number | string)[];
  resultCount: number;
  /** Precio del par más barato y del más caro de la línea que se está viendo. */
  priceBounds: { min: number; max: number };
  activeCount: number;
  conteos: Conteos;
  /** Oculta el selector de línea en las vistas que ya fijan una. */
  lockCategory?: boolean;
  /** El precio y la disponibilidad solo se ofrecen si en la línea filtran algo. */
  mostrarPrecio: boolean;
  mostrarEstado: boolean;
}

const SORT_OPTIONS: { value: FilterState['sortBy']; label: string }[] = [
  { value: 'featured', label: 'Destacados' },
  { value: 'newest', label: 'Más recientes' },
  { value: 'price-asc', label: 'Precio: menor a mayor' },
  { value: 'price-desc', label: 'Precio: mayor a menor' },
  { value: 'discount', label: 'Mayor descuento' },
];

const HORMAS: { value: SneakerGender; label: string }[] = [
  { value: 'mujer', label: 'Dama' },
  { value: 'hombre', label: 'Hombre' },
  { value: 'unisex', label: 'Unisex' },
];

const ESTADOS: { value: SneakerStatus; label: string }[] = [
  { value: 'disponible', label: 'Entrega inmediata' },
  { value: 'bajo_encargo', label: 'Bajo encargo' },
];

const LINEAS = [
  { value: 'all', label: 'Todo' },
  { value: 'originales', label: 'Originales' },
  { value: 'general', label: 'Sneakers' },
] as const;

/** Marcas a la vista antes de "Ver todas": las que más pares tienen. */
const MARCAS_A_LA_VISTA = 8;

const alternar = (lista: string[], valor: string) =>
  lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

const pares = (n: number) => `${n} ${n === 1 ? 'par' : 'pares'}`;

/* ─────────────────────────────────────────────────────────────────────────
   Barra superior, botón fijo de abajo y hojas.

   La barra lleva el buscador y lo que está filtrado, a la vista y con salida.
   Los filtros en sí viven en una hoja que sube desde abajo, donde llega el
   pulgar, y en escritorio en la columna de la izquierda (`PanelFiltros`).
   ───────────────────────────────────────────────────────────────────────── */
export function FilterRail(props: FiltrosProps) {
  const { filters, onChange, onReset, activeCount, resultCount } = props;
  const [hoja, setHoja] = useState<'filtros' | 'orden' | null>(null);
  const [buscadorEnfocado, setBuscadorEnfocado] = useState(false);
  const [ordenEnfocado, setOrdenEnfocado] = useState(false);

  /* La barra se aparta al bajar para que el catálogo empiece antes, pero no
     mientras el visitante la está usando: con una hoja abierta, el cursor en el
     buscador o el selector de orden desplegado (un `select` nativo no avisa
     cuándo abre; mientras está abierto conserva el foco, y alcanza). */
  /* En escritorio la barra no se mueve nunca: va quieta arriba del catálogo y
     los filtros, en la columna de la izquierda. Que se escondiera y volviera
     con cada giro de la rueda movía todo lo que el visitante estaba usando. */
  const escritorio = useEsEscritorio();
  const oculta = useOcultarAlBajar(
    escritorio || hoja !== null || buscadorEnfocado || ordenEnfocado,
  );

  const pastillas = usePastillas(props);
  const ordenActual = SORT_OPTIONS.find((o) => o.value === filters.sortBy);

  return (
    <>
      {/* `translateY(-100%)` la mete detrás de la barra de navegación (z-40,
          68 px). Al ser `sticky` no reserva espacio donde está pegada, así que
          moverla no recoloca nada y el catálogo no salta bajo el dedo. */}
      <div
        className={cx(
          'border-y border-white/8 bg-basalt/40 sticky top-[68px] z-30 backdrop-blur-lg lg:static lg:z-auto lg:backdrop-blur-none',
          'transition-transform duration-200 ease-out will-change-transform',
          oculta && '-translate-y-full',
        )}
        inert={oculta || undefined}
      >
        <div className="max-w-[1400px] mx-auto px-5 lg:px-8 py-3 sm:py-3.5">
          <div className="flex items-center gap-3">
            <div className="relative flex-1 min-w-0 lg:max-w-md">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-marble/40" />
              {/* 16 px en el celular: Safari en iPhone hace zoom al enfocar un
                  campo más chico y deja la página descuadrada. */}
              <input
                type="search"
                enterKeyHint="search"
                value={filters.searchQuery}
                onChange={(e) => onChange({ searchQuery: e.target.value })}
                placeholder="Buscar modelo o marca"
                aria-label="Buscar"
                onFocus={() => setBuscadorEnfocado(true)}
                onBlur={() => setBuscadorEnfocado(false)}
                className="w-full rounded-full bg-obsidian border border-white/12 py-2.5 pl-11 pr-10 text-[16px] sm:text-lectura text-marble placeholder:text-terciario focus:outline-none focus:border-silver/45 transition-colors [&::-webkit-search-cancel-button]:hidden"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => onChange({ searchQuery: '' })}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-terciario hover:text-marble"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* En escritorio el orden queda arriba a la derecha; en el celular
                va en el botón de abajo. */}
            <label className="hidden lg:flex items-center gap-2.5 ml-auto shrink-0 rounded-full border border-white/12 pl-4 pr-2 text-secundario focus-within:border-silver/45 transition-colors">
              <ArrowDownUp className="w-4 h-4" aria-hidden />
              <span className="sr-only">Ordenar por</span>
              <select
                value={filters.sortBy}
                onChange={(e) => onChange({ sortBy: e.target.value as FilterState['sortBy'] })}
                onFocus={() => setOrdenEnfocado(true)}
                onBlur={() => setOrdenEnfocado(false)}
                className="bg-transparent py-2.5 pr-2 text-lectura font-semibold text-marble focus:outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value} className="bg-obsidian">
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {pastillas.length > 0 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar mt-3 -mx-5 px-5 lg:mx-0 lg:px-0 lg:flex-wrap">
              {pastillas.map((p) => (
                <button
                  key={p.clave}
                  type="button"
                  onClick={p.quitar}
                  aria-label={`Quitar ${p.texto}`}
                  className="chip chip-on shrink-0 !py-2 !px-3.5"
                >
                  {p.texto}
                  <X className="w-3.5 h-3.5 opacity-55" aria-hidden />
                </button>
              ))}
              {pastillas.length > 1 && (
                <button
                  type="button"
                  onClick={onReset}
                  className="chip shrink-0 !py-2 !px-3.5"
                >
                  Borrar todo
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Botón fijo de abajo, solo en celular y tableta. Va al lado del de
          WhatsApp (56 px a la derecha) y a su misma altura, sin taparlo.
          Se pinta en `body` porque la barra de arriba se mueve con `transform`,
          y un `fixed` dentro de algo transformado deja de ser fijo. */}
      {createPortal(
        <div
          className="lg:hidden fixed z-40 left-[calc(1rem+env(safe-area-inset-left))] right-[calc(1rem+3.5rem+0.75rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:left-5 sm:bottom-5 sm:right-auto sm:w-80 flex h-14 rounded-full bg-marble text-obsidian shadow-[0_10px_30px_rgb(0_0_0/0.55)]"
          inert={hoja !== null || undefined}
        >
          <button
            type="button"
            onClick={() => setHoja('filtros')}
            className="dock-boton flex-1 flex items-center justify-center gap-2 rounded-l-full"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden />
            Filtrar
            {activeCount > 0 && (
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-lapis text-white text-[12px] grid place-items-center tabular-nums">
                {activeCount}
              </span>
            )}
          </button>
          <span aria-hidden className="w-px my-3 bg-obsidian/15" />
          <button
            type="button"
            onClick={() => setHoja('orden')}
            aria-label={`Ordenar. Ahora: ${ordenActual?.label}`}
            className="dock-boton flex-1 flex items-center justify-center gap-2 rounded-r-full"
          >
            <ArrowDownUp className="w-4 h-4" aria-hidden />
            Ordenar
          </button>
        </div>,
        document.body,
      )}

      {hoja === 'filtros' && (
        <Hoja
          titulo="Filtrar"
          onCerrar={() => setHoja(null)}
          accion={
            activeCount > 0 ? (
              <button
                type="button"
                onClick={onReset}
                className="text-lectura font-semibold text-secundario underline underline-offset-4 hover:text-marble"
              >
                Borrar todo
              </button>
            ) : null
          }
          pie={
            <button
              type="button"
              onClick={() => setHoja(null)}
              className="btn btn-primary w-full"
            >
              {resultCount > 0 ? `Ver ${pares(resultCount)}` : 'Ningún par coincide'}
            </button>
          }
        >
          <PanelFiltros {...props} variante="hoja" />
        </Hoja>
      )}

      {hoja === 'orden' && (
        <Hoja titulo="Ordenar" onCerrar={() => setHoja(null)}>
          <div role="radiogroup" aria-label="Ordenar por" className="pb-2">
            {SORT_OPTIONS.map((o) => {
              const activo = filters.sortBy === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => {
                    onChange({ sortBy: o.value });
                    setHoja(null);
                  }}
                  className={cx(
                    'w-full flex items-center justify-between gap-4 py-4 border-b border-white/8 text-base font-semibold text-left transition-colors',
                    activo ? 'text-marble' : 'text-secundario',
                  )}
                >
                  {o.label}
                  {activo && <Check className="w-5 h-5" aria-hidden />}
                </button>
              );
            })}
          </div>
        </Hoja>
      )}
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Los grupos de filtros. Los mismos en la hoja del celular y en la columna
   de escritorio; cambia solo cómo se presentan las marcas.

   Todo se aplica al tocarlo y el catálogo de atrás ya cambia: el botón de la
   hoja solo la cierra y dice cuántos pares quedaron.
   ───────────────────────────────────────────────────────────────────────── */
export function PanelFiltros({
  filters,
  onChange,
  brands,
  sizes,
  priceBounds,
  conteos,
  lockCategory = false,
  mostrarPrecio,
  mostrarEstado,
  variante,
}: FiltrosProps & { variante: 'hoja' | 'lateral' }) {
  const { settings } = useStore();
  const [todasLasMarcas, setTodasLasMarcas] = useState(false);

  /* Marcas por cantidad de pares con lo demás que está filtrado. Las que se
     quedaron en cero se esconden, salvo que estén marcadas: si no, no habría
     cómo desmarcarlas. */
  const marcas = brands
    .map((b) => ({ marca: b, n: conteos.porMarca.get(b) ?? 0 }))
    .filter((m) => m.n > 0 || filters.brands.includes(m.marca))
    .sort((a, b) => b.n - a.n || a.marca.localeCompare(b.marca));
  const marcasVisibles = todasLasMarcas ? marcas : marcas.slice(0, MARCAS_A_LA_VISTA);

  const precioMostrado = Math.min(Math.max(filters.maxPrice, priceBounds.min), priceBounds.max);

  return (
    <div className={cx(variante === 'lateral' && 'text-lectura')}>
      {!lockCategory && (
        <Grupo titulo="Línea">
          <Segmentado
            opciones={LINEAS.map((l) => ({ value: l.value, label: l.label }))}
            valor={filters.category}
            onElegir={(v) => onChange({ category: v as FilterState['category'] })}
          />
        </Grupo>
      )}

      <Grupo titulo="Talla" nota={variante === 'hoja' ? 'Puedes marcar varias' : undefined}>
        <div className={cx('grid gap-2', variante === 'hoja' ? 'grid-cols-6' : 'grid-cols-5')}>
          {sizes.map((s) => {
            const talla = String(s);
            const activa = filters.sizes.includes(talla);
            const n = conteos.porTalla.get(talla) ?? 0;
            const agotada = n === 0 && !activa;
            return (
              <button
                key={talla}
                type="button"
                aria-pressed={activa}
                disabled={agotada}
                onClick={() => onChange({ sizes: alternar(filters.sizes, talla) })}
                title={agotada ? 'Sin pares con los otros filtros' : pares(n)}
                className={cx(
                  'talla-boton tabular-nums',
                  variante === 'hoja' ? 'h-12 text-base' : 'h-10 text-lectura',
                  activa && 'talla-on',
                )}
              >
                {talla}
              </button>
            );
          })}
        </div>
      </Grupo>

      <Grupo titulo="Horma">
        <Segmentado
          opciones={HORMAS.map((h) => ({
            value: h.value,
            label: h.label,
            n: conteos.porHorma[h.value],
          }))}
          valor={filters.gender}
          /* Tocar la horma marcada la quita: sin "Todos" en la fila, es la única
             forma de volver a ver las tres. */
          onElegir={(v) =>
            onChange({ gender: filters.gender === v ? 'all' : (v as SneakerGender) })
          }
        />
      </Grupo>

      <Grupo titulo="Marca" nota={variante === 'hoja' ? 'Puedes marcar varias' : undefined}>
        {filters.brandGroup.length > 0 && (
          <p className="mb-3 text-lectura text-terciario">
            Viendo Otras marcas. Marca una para cambiar.
          </p>
        )}
        {variante === 'hoja' ? (
          <div className="flex flex-wrap gap-2">
            {marcasVisibles.map(({ marca, n }) => {
              const activa = filters.brands.includes(marca);
              return (
                <button
                  key={marca}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => onChange({ brands: alternar(filters.brands, marca) })}
                  className={cx('chip', activa && 'chip-on')}
                >
                  {marca}
                  <span className="font-normal opacity-60 tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="-mx-2">
            {marcasVisibles.map(({ marca, n }) => {
              const activa = filters.brands.includes(marca);
              return (
                <button
                  key={marca}
                  type="button"
                  role="checkbox"
                  aria-checked={activa}
                  onClick={() => onChange({ brands: alternar(filters.brands, marca) })}
                  className={cx(
                    'w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left font-semibold transition-colors hover:bg-white/5',
                    activa ? 'text-marble' : 'text-secundario',
                  )}
                >
                  <span
                    aria-hidden
                    className={cx(
                      'w-[18px] h-[18px] shrink-0 rounded-md border grid place-items-center',
                      activa ? 'bg-marble border-marble text-obsidian' : 'border-white/30',
                    )}
                  >
                    {activa && <Check className="w-3 h-3" strokeWidth={3.5} />}
                  </span>
                  {marca}
                  <span className="ml-auto font-normal text-terciario tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
        )}
        {marcas.length > MARCAS_A_LA_VISTA && (
          <button
            type="button"
            onClick={() => setTodasLasMarcas((v) => !v)}
            className="mt-3 font-semibold text-lapis-texto hover:text-marble transition-colors"
          >
            {todasLasMarcas ? 'Ver menos marcas' : `Ver las ${marcas.length} marcas`}
          </button>
        )}
      </Grupo>

      {mostrarEstado && (
        <Grupo titulo="Disponibilidad">
          <Segmentado
            opciones={ESTADOS}
            valor={filters.status}
            onElegir={(v) =>
              onChange({ status: filters.status === v ? 'all' : (v as SneakerStatus) })
            }
          />
        </Grupo>
      )}

      {mostrarPrecio && (
        <Grupo
          titulo="Precio máximo"
          nota={
            precioMostrado >= priceBounds.max
              ? 'Todos'
              : formatPrice(precioMostrado, settings.currency, settings.currencySymbol)
          }
        >
          <input
            type="range"
            aria-label="Precio máximo"
            min={priceBounds.min}
            max={priceBounds.max}
            step={10_000}
            value={precioMostrado}
            onChange={(e) => onChange({ maxPrice: Number(e.target.value) })}
            className="w-full accent-lapis-texto cursor-pointer"
          />
        </Grupo>
      )}
    </div>
  );
}

function Grupo({
  titulo,
  nota,
  children,
}: {
  titulo: string;
  nota?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="py-5 border-t border-white/8 first:border-t-0 first:pt-4">
      <legend className="contents">
        <span className="flex items-baseline justify-between gap-3 mb-3.5">
          <span className="font-semibold text-base text-marble">{titulo}</span>
          {nota && <span className="text-lectura text-terciario tabular-nums">{nota}</span>}
        </span>
      </legend>
      {children}
    </fieldset>
  );
}

function Segmentado({
  opciones,
  valor,
  onElegir,
}: {
  opciones: { value: string; label: string; n?: number }[];
  valor: string;
  onElegir: (v: string) => void;
}) {
  return (
    <div
      className="grid gap-1 rounded-full border border-white/16 p-1"
      style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}
    >
      {opciones.map((o) => {
        const activo = valor === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={activo}
            onClick={() => onElegir(o.value)}
            className={cx(
              'segmento rounded-full py-2 px-1 font-semibold leading-tight',
              activo ? 'bg-marble text-obsidian' : 'text-secundario',
            )}
          >
            {o.label}
            {o.n !== undefined && (
              <span className="block text-[11px] font-medium opacity-65 tabular-nums">{o.n}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* Lo filtrado, como pastillas que se quitan de un toque. */
function usePastillas({ filters, onChange, priceBounds, mostrarPrecio }: FiltrosProps) {
  const { settings } = useStore();
  const lista: { clave: string; texto: string; quitar: () => void }[] = [];
  const horma = HORMAS.find((h) => h.value === filters.gender);
  if (horma)
    lista.push({ clave: 'horma', texto: horma.label, quitar: () => onChange({ gender: 'all' }) });
  for (const t of filters.sizes)
    lista.push({
      clave: `t-${t}`,
      texto: `Talla ${t}`,
      quitar: () => onChange({ sizes: filters.sizes.filter((v) => v !== t) }),
    });
  for (const m of filters.brands)
    lista.push({
      clave: `m-${m}`,
      texto: m,
      quitar: () => onChange({ brands: filters.brands.filter((v) => v !== m) }),
    });
  if (filters.brandGroup.length)
    lista.push({ clave: 'grupo', texto: 'Otras marcas', quitar: () => onChange({ brandGroup: [] }) });
  const estado = ESTADOS.find((e) => e.value === filters.status);
  if (estado)
    lista.push({ clave: 'estado', texto: estado.label, quitar: () => onChange({ status: 'all' }) });
  if (mostrarPrecio && filters.maxPrice < priceBounds.max)
    lista.push({
      clave: 'precio',
      texto: `Hasta ${formatPrice(Math.max(filters.maxPrice, priceBounds.min), settings.currency, settings.currencySymbol)}`,
      quitar: () => onChange({ maxPrice: priceBounds.max }),
    });
  return lista;
}

/* ─────────────────────────────────────────────────────────────────────────
   Hoja que sube desde abajo. Se cierra tocando el fondo, con Escape, con el
   botón de su pie o arrastrándola hacia abajo desde la parte de arriba.
   ───────────────────────────────────────────────────────────────────────── */
function Hoja({
  titulo,
  onCerrar,
  accion,
  pie,
  children,
}: {
  titulo: string;
  onCerrar: () => void;
  accion?: ReactNode;
  pie?: ReactNode;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ y0: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    /* La página de atrás no se mueve mientras la hoja está abierta. */
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', tecla);
    return () => {
      html.style.overflow = overflow;
      window.removeEventListener('keydown', tecla);
      previo?.focus?.();
    };
  }, [onCerrar]);

  const empezar = (e: React.PointerEvent) => {
    arrastre.current = { y0: e.clientY, dy: 0 };
    setArrastrando(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const mover = (e: React.PointerEvent) => {
    if (!arrastre.current) return;
    const d = Math.max(0, e.clientY - arrastre.current.y0);
    arrastre.current.dy = d;
    setDy(d);
  };
  const soltar = () => {
    const d = arrastre.current?.dy ?? 0;
    arrastre.current = null;
    setArrastrando(false);
    if (d > 90) onCerrar();
    else setDy(0);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="absolute inset-0 bg-black/60 animate-fade"
        onClick={onCerrar}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        className="hoja absolute inset-x-0 bottom-0 max-h-[88dvh] flex flex-col rounded-t-[1.875rem] bg-basalt border-t border-white/12 focus:outline-none"
        style={{
          transform: dy ? `translateY(${dy}px)` : undefined,
          transition: arrastrando ? 'none' : undefined,
        }}
      >
        <div
          className="shrink-0 touch-none cursor-grab"
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <div aria-hidden className="w-10 h-[5px] rounded-full bg-white/25 mx-auto mt-2.5 mb-1" />
          <div className="flex items-baseline justify-between gap-4 px-6 pt-2 pb-3">
            <h2 className="font-display text-3xl text-marble">{titulo}</h2>
            <div onPointerDown={(e) => e.stopPropagation()}>
              {accion ?? (
                <button
                  type="button"
                  onClick={onCerrar}
                  aria-label="Cerrar"
                  className="p-2 -mr-2 text-terciario hover:text-marble"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 border-t border-white/8">
          {children}
        </div>
        {pie && (
          <div className="shrink-0 px-6 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-white/10">
            {pie}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
