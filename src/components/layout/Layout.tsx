import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { FloatingWhatsApp } from '../ui/FloatingWhatsApp';
import { useStore } from '../../context/StoreContext';
import { Nieve } from '../navidad/Nieve';
import { NAVIDAD } from '../../lib/temporada';
import { cx } from '../../lib/utils';
import { paginaFija, ponMetadatos } from '../../lib/meta';
import { marcarNavegacion } from '../../lib/vistaCatalogo';

/* Las vistas del catálogo devuelven solas su scroll al volver con "atrás"
   (`CatalogPage`); aquí no se les sube la página encima. */
const RUTAS_CON_VISTA = new Set(['/catalogo', '/originales', '/sneakers']);

/**
 * Devuelve el scroll al inicio en cada cambio de vista.
 *
 * El cuerpo del efecto va entre llaves a propósito: una flecha sin llaves
 * devuelve el resultado de `window.scrollTo`, y React toma ese valor de retorno
 * como la función de limpieza del efecto. Si no es una función, revienta con
 * "destroy is not a function" al cambiar de ruta.
 */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const tipoNavegacion = useNavigationType();
  const primeraRuta = useRef(true);

  /* El navegador también intenta devolver el scroll al volver, pero lo hace
     antes de que las tarjetas existan y deja la página en cualquier lado. */
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);

  /* Desde el primer cambio de ruta, un "POP" ya es un "atrás" de verdad y no
     la carga de la página (ver `vistaCatalogo`). */
  useEffect(() => {
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    marcarNavegacion();
  }, [pathname]);

  useEffect(() => {
    if (tipoNavegacion === 'POP' && !hash && RUTAS_CON_VISTA.has(pathname)) return;
    // Con ancla (por ejemplo /nosotros#entregas) mandamos el scroll a la
    // sección. Se aplaza un frame porque el destino todavía no está montado
    // en el momento en que cambia la ruta.
    if (hash) {
      const id = hash.slice(1);
      const frame = requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      });
      return () => cancelAnimationFrame(frame);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash, tipoNavegacion]);

  return null;
}

/**
 * Título, descripción y dirección canónica de cada sección, al navegar sin
 * recargar. El HTML estático de cada ruta ya los trae (los escribe
 * `scripts/generar-fichas.mjs`); esto evita que, al pasar de una sección a
 * otra, quede puesto el de la anterior.
 *
 * La ficha de producto pone los suyos, y aquí se respeta: los efectos de los
 * hijos corren antes que los del padre, así que sin esta guarda este efecto le
 * pisaría el título a la ficha.
 */
function MetadatosDeRuta() {
  const { settings } = useStore();
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname.startsWith('/producto/')) return;
    const pagina = paginaFija(pathname);
    if (pagina) {
      ponMetadatos({ titulo: pagina.titulo, descripcion: pagina.descripcion, ruta: pagina.ruta });
      return;
    }
    document.title = settings.tagline
      ? `${settings.storeName} — ${settings.tagline}`
      : settings.storeName;
  }, [pathname, settings.storeName, settings.tagline]);

  return null;
}

export function Layout() {
  /* El panel es la herramienta de la tienda, no la vitrina: sin nieve ni
     guirnalda encima de los formularios. */
  const { pathname } = useLocation();
  const decorada = NAVIDAD && !pathname.startsWith('/admin');

  return (
    <div className={cx('min-h-screen flex flex-col', decorada && 'navidad')}>
      <ScrollToTop />
      <MetadatosDeRuta />
      {decorada && <Nieve />}
      <Navbar navidad={decorada} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer navidad={decorada} />
      <FloatingWhatsApp />
    </div>
  );
}
