import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import type { FilterState, Sneaker, SneakerCategory } from '../types';
import { guardarVista, leerVista, vieneDeNavegar } from '../lib/vistaCatalogo';
import { cx } from '../lib/utils';
import { useStore } from '../context/StoreContext';
import { useCatalogFilters } from '../hooks/useCatalogFilters';
import { useGrupoOtras } from '../hooks/useMarcasPorLinea';
import { NO_ES_MARCA, esGrupoOtras, marcasVisiblesDelGrupo } from '../lib/marcas';
import { Colonnade } from '../components/ui/SneakerColumn';
import { FilterRail, PanelFiltros } from '../components/ui/FilterRail';
import type { FiltrosProps } from '../components/ui/FilterRail';
import { EmptyState } from '../components/ui/EmptyState';
import { SectionHeader } from '../components/ui/SectionHeader';
import { Tag } from 'lucide-react';
import { esBlackFriday } from '../lib/temporada';
import { CuentaRegresivaCorta } from '../components/blackfriday/CuentaRegresiva';

/* Tarjetas por tanda: múltiplo de 2, 3 y 4 para que cada tanda cierre filas
   completas en el celular, la tableta y el escritorio. */
const PASO = 24;

const HORMAS: { value: FilterState['gender']; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'mujer', label: 'Dama' },
  { value: 'hombre', label: 'Hombre' },
  { value: 'unisex', label: 'Unisex' },
];

/**
 * La columnata del catálogo, montada por tandas.
 *
 * Montar las 1.305 tarjetas de una vez —cada una con dos fotos— le costaba a
 * un celular segundos de pantalla congelada, al abrir la página y en cada
 * cambio de filtro o de búsqueda. Ahora se montan 24 y, cuando el visitante se
 * acerca al final (1.500 px antes), las siguientes 24. Un cambio de resultados
 * vuelve a la primera tanda. El botón de abajo hace lo mismo a mano, por si el
 * navegador no avisa del desplazamiento, y sirve a quien navega con teclado.
 */
function ColumnataPorTandas({
  pares,
  lineaUnica,
  inicial = PASO,
  visiblesRef,
}: {
  pares: Sneaker[];
  lineaUnica: boolean;
  /** Tarjetas montadas al arrancar: al volver con "atrás", las que había. */
  inicial?: number;
  /** Dónde la página lee cuántas hay montadas, para guardarlo al salir. */
  visiblesRef: MutableRefObject<number>;
}) {
  const [visibles, setVisibles] = useState(inicial);
  const [paresPrevios, setParesPrevios] = useState(pares);
  const centinela = useRef<HTMLDivElement>(null);

  // Ajustar el estado durante el render y no en un efecto: así la primera
  // pintada con resultados nuevos ya sale recortada, sin montar los 1.305.
  if (paresPrevios !== pares) {
    setParesPrevios(pares);
    setVisibles(PASO);
  }

  useEffect(() => {
    visiblesRef.current = visibles;
  }, [visibles, visiblesRef]);

  const quedan = pares.length - visibles;

  useEffect(() => {
    const nodo = centinela.current;
    if (!nodo || quedan <= 0 || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) setVisibles((v) => v + PASO);
      },
      { rootMargin: '1500px 0px' },
    );
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [quedan, visibles]);

  return (
    <>
      <Colonnade sneakers={pares.slice(0, visibles)} lineaUnica={lineaUnica} conLateral />
      {quedan > 0 && (
        /* Sin anclaje de desplazamiento aquí ni en el pie (`Footer`): si el
           navegador se anclara a ellos, al crecer la lista los mantendría en
           pantalla, el centinela seguiría a la vista y las tandas se
           encadenarían hasta montar el catálogo entero. */
        <div ref={centinela} className="mt-10 flex justify-center [overflow-anchor:none]">
          <button
            type="button"
            onClick={() => setVisibles((v) => v + PASO)}
            className="btn btn-ghost"
          >
            Ver más pares ({quedan})
          </button>
        </div>
      )}
    </>
  );
}

interface CatalogPageProps {
  /** Fija la línea: las vistas /originales y /sneakers reusan esta página. */
  category?: SneakerCategory;
  eyebrow?: string;
  title?: string;
  description?: string;
}

export function CatalogPage({
  category,
  eyebrow = 'Catálogo',
  title = 'Todo el templo',
  description = 'Originales y sneakers en una sola vista. Filtra por talla, marca o presupuesto.',
}: CatalogPageProps) {
  const { sneakers } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  /* El mismo reparto que arma el desplegable. Filtrar por "Otras marcas" no es
     filtrar por una marca sino por un conjunto, y ese conjunto tiene que salir
     de aquí: recalcularlo en esta pantalla es justo lo que haría que el conteo
     del menú y el del catálogo dejaran de coincidir. */
  const grupoOtras = useGrupoOtras(category);

  /* Memorizado porque `useCatalogFilters` lo usa de dependencia: un objeto
     nuevo en cada render dejaba a `resetFilters` cambiando de identidad todo el
     tiempo, y el `useCallback` que lo envuelve no memorizaba nada. */
  const seed = useMemo(
    () => (category ? { category } : undefined),
    [category],
  );

  /* Al volver de una ficha con "atrás", la vista arranca como se dejó:
     filtros, tarjetas montadas y scroll. Antes volvía al principio y sin
     filtros, y quien iba por el par 200 de los Nike talla 40 empezaba de cero.
     Solo con "atrás" (POP): entrar por el menú es empezar una vista nueva. */
  const location = useLocation();
  const tipoNavegacion = useNavigationType();
  const [vistaGuardada] = useState(() =>
    tipoNavegacion === 'POP' && vieneDeNavegar() ? leerVista(location.key) : null,
  );

  const {
    filters,
    updateFilters,
    resetFilters,
    results,
    availableBrands,
    availableSizes,
    priceBounds,
    activeFilterCount,
    conteos,
    lineaTieneVariosEstados,
    lineaTieneVariosPrecios,
  } = useCatalogFilters(sneakers, seed, vistaGuardada?.filtros);

  const filtrosRef = useRef<FilterState>(filters);
  const visiblesRef = useRef(vistaGuardada?.visibles ?? PASO);
  useEffect(() => {
    filtrosRef.current = filters;
  }, [filters]);

  /* El scroll se anota mientras se baja y no al salir: cuando el catálogo se
     desmonta, la ficha ya está pintada y el navegador recortó el scroll a su
     altura (en la prueba, 7.303 px quedaban guardados como 3.125). */
  const scrollRef = useRef(vistaGuardada?.scrollY ?? 0);
  useEffect(() => {
    const anotar = () => {
      scrollRef.current = window.scrollY;
    };
    window.addEventListener('scroll', anotar, { passive: true });
    return () => window.removeEventListener('scroll', anotar);
  }, []);

  /* Se guarda al desmontar, que es cuando se abre una ficha. */
  useEffect(() => {
    const clave = location.key;
    return () =>
      guardarVista(clave, {
        filtros: filtrosRef.current,
        // Se quieren los valores del momento de salir, no los de cuando se montó.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        visibles: visiblesRef.current,
        scrollY: scrollRef.current,
      });
  }, [location.key]);

  /* El scroll se devuelve cuando las tarjetas ya están montadas. Se repite un
     cuadro después porque las tarjetas fuera de pantalla arrancan con una altura
     estimada (`content-visibility`) y al pintarse se ajusta unos píxeles. */
  useEffect(() => {
    if (!vistaGuardada) return;
    const y = vistaGuardada.scrollY;
    const ir = () => window.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
    const uno = requestAnimationFrame(() => {
      ir();
      requestAnimationFrame(ir);
    });
    return () => cancelAnimationFrame(uno);
  }, [vistaGuardada]);

  // La búsqueda del encabezado llega por querystring: /catalogo?q=jordan.
  // También se acepta /catalogo?marca=Adidas, que es el enlace directo a la
  // sección de una marca. Se consumen una sola vez y se limpia la URL, para
  // que al recargar no se vuelva a aplicar un filtro que el usuario ya quitó.
  const queryParam = searchParams.get('q') ?? '';
  const brandParam = searchParams.get('marca') ?? '';
  /* `?marca=` vacío es el "Ver todos" del menú, y significa quitar el filtro.
     Hay que distinguirlo de que no venga el parámetro: estando ya en la línea,
     un enlace a la ruta pelada no cambiaría la URL, React Router no navegaría
     y la marca se quedaría filtrada. */
  const limpiaMarca = searchParams.has('marca') && !brandParam;
  /* `?marca=otras` no nombra una marca, nombra al grupo. Se resuelve contra la
     línea que se está viendo, porque el umbral se evalúa por línea: la misma
     marca puede tener apartado propio en una y caer en el grupo en la otra. */
  const pideGrupo = esGrupoOtras(brandParam) && Boolean(grupoOtras?.count);
  const marcasDelGrupo = grupoOtras?.brands;
  /* Un `?marca=otras` que llega sin línea —`/catalogo`, que mezcla las dos— no
     tiene grupo al que apuntar, porque el umbral se evalúa por línea. En vez de
     dejar "otras" en minúsculas encabezando la vista, cae en la etiqueta
     literal del generador, que es lo más parecido a lo que el enlace pedía. */
  const marcaNormalizada = esGrupoOtras(brandParam) ? NO_ES_MARCA : brandParam;

  useEffect(() => {
    if (!queryParam && !brandParam && !limpiaMarca) return;
    updateFilters({
      ...(queryParam ? { searchQuery: queryParam } : {}),
      ...(pideGrupo
        ? { brandGroup: marcasDelGrupo }
        : brandParam || limpiaMarca
          ? { brands: marcaNormalizada ? [marcaNormalizada] : [], brandGroup: [] }
          : {}),
    });
    setSearchParams({}, { replace: true });
  }, [
    queryParam,
    brandParam,
    limpiaMarca,
    pideGrupo,
    marcasDelGrupo,
    marcaNormalizada,
    updateFilters,
    setSearchParams,
  ]);

  const scopedTotal = category
    ? sneakers.filter((s) => s.category === category).length
    : sneakers.length;

  const propsFiltros: FiltrosProps = {
    filters,
    onChange: updateFilters,
    onReset: resetFilters,
    brands: availableBrands,
    sizes: availableSizes,
    resultCount: results.length,
    priceBounds,
    activeCount: activeFilterCount,
    conteos,
    lockCategory: Boolean(category),
    mostrarPrecio: lineaTieneVariosPrecios,
    mostrarEstado: lineaTieneVariosEstados,
  };

  const pares = (n: number) => `${n} ${n === 1 ? 'par' : 'pares'}`;
  const enLaLinea = category ? `la línea ${title}` : 'todo el catálogo';

  /* Con una marca filtrada el encabezado lo dice, para que ver 37 pares donde
     antes había 497 no parezca que se perdió medio catálogo. */
  const marcaActiva = filters.brands.length === 1 ? filters.brands[0] : '';
  const grupoActivo = filters.brandGroup.length > 0;

  /* Quién está dentro del grupo, para el renglón bajo el título. Ver quince
     pares revueltos sin saber de qué marcas son no le sirve a nadie: la entrada
     del menú promete un cajón y hay que decir qué tiene adentro. */
  const contenidoDelGrupo = grupoOtras
    ? marcasVisiblesDelGrupo(grupoOtras)
    : null;
  const incluye = contenidoDelGrupo
    ? [
        ...contenidoDelGrupo.nombres,
        ...(contenidoDelGrupo.restoSinMarca ? ['marcas sueltas'] : []),
      ].join(', ')
    : '';

  const encabezado = grupoActivo
    ? {
        eyebrow,
        title: `${title} · Otras marcas`,
        description: `${pares(results.length)} de marcas con pocas referencias en ${enLaLinea}. Quita el filtro para ver los ${scopedTotal}.`,
      }
    : marcaActiva
      ? {
          eyebrow,
          title: `${title} · ${marcaActiva}`,
          description: `${pares(results.length)} de ${marcaActiva} en ${enLaLinea}. Quita el filtro de marca para ver los ${scopedTotal}.`,
        }
      : { eyebrow, title, description };

  return (
    <>
      <section className="max-w-[1400px] mx-auto px-5 lg:px-8 pt-14 pb-9">
        <SectionHeader
          nivel="h1"
          eyebrow={encabezado.eyebrow}
          title={encabezado.title}
          description={encabezado.description}
        />
        {/* La campaña, dicha donde se compra. No en Originales: esa línea
            conserva su precio y la franja ahí haría creer lo contrario. */}
        {esBlackFriday() && category !== 'originales' && (
          <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-x-5 gap-y-2 rounded-tarjeta border border-lapis-texto/30 bg-lapis/15 px-5 py-4">
            <p className="flex items-center gap-2.5 font-display text-2xl sm:text-3xl text-marble">
              <Tag aria-hidden className="w-5 h-5 shrink-0 text-lapis-texto" />
              Black Friday
            </p>
            <p className="text-lectura text-secundario">
              {category ? 'Toda la línea' : 'Toda la línea Sneakers'} a{' '}
              <span className="font-semibold text-marble">$164.900</span>. Termina en{' '}
              <CuentaRegresivaCorta className="font-semibold text-marble" />.
            </p>
          </div>
        )}
        {/* La horma a la vista, sin abrir el panel de filtros: es lo primero que
            descarta un cliente. Dama y Hombre incluyen los unisex (ver
            `useCatalogFilters`), así que nadie se pierde un par que le sirve. */}
        <div className="mt-7 flex flex-wrap gap-2.5" role="group" aria-label="Horma">
          {HORMAS.map((h) => (
            <button
              key={h.value}
              type="button"
              aria-pressed={filters.gender === h.value}
              onClick={() => updateFilters({ gender: h.value })}
              className={cx('chip', filters.gender === h.value && 'chip-on')}
            >
              {h.label}
            </button>
          ))}
        </div>
        {grupoActivo && incluye && (
          <p className="mt-4 text-lectura text-terciario max-w-xl">
            <span className="uppercase tracking-[0.2em] text-terciario">
              Incluye
            </span>{' '}
            {incluye}
          </p>
        )}
      </section>

      <FilterRail {...propsFiltros} />

      {/* En escritorio los filtros quedan siempre a la vista, a la izquierda.
          En el celular viven en la hoja que abre el botón de abajo. */}
      <section className="max-w-[1400px] mx-auto px-5 lg:px-8 py-10 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
        <aside
          aria-label="Filtros"
          className="hidden lg:block self-start sticky top-[148px] max-h-[calc(100dvh-168px)] overflow-y-auto overscroll-contain no-scrollbar pb-6"
        >
          <PanelFiltros {...propsFiltros} variante="lateral" />
        </aside>
        <div>
          {results.length > 0 ? (
            <>
              <p className="text-rotulo uppercase tracking-[0.22em] text-terciario mb-5 tabular-nums">
                {results.length} {results.length === 1 ? 'par' : 'pares'}
              </p>
              <ColumnataPorTandas
                pares={results}
                lineaUnica={Boolean(category)}
                inicial={vistaGuardada?.visibles}
                visiblesRef={visiblesRef}
              />
            </>
          ) : (
            <EmptyState query={filters.searchQuery} onReset={resetFilters} />
          )}
        </div>
      </section>
    </>
  );
}

export function OriginalsPage() {
  return (
    <CatalogPage
      category="originales"
      eyebrow="Línea de marca"
      title="Originales"
      description="Tenis originales de las marcas que mueven la cultura, escogidos par por par. Muchos se traen bajo encargo."
    />
  );
}

export function SneakersPage() {
  return (
    <CatalogPage
      category="general"
      eyebrow="Línea de uso diario"
      title="Sneakers"
      description="Las siluetas que se están usando ahora, con acabados premium y precio de uso diario. No se venden como originales y lo decimos en cada ficha."
    />
  );
}
