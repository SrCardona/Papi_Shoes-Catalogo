import { cx } from '../../lib/utils';

/* Un arco de guirnalda mide 240 de ancho en su propio dibujo y cuelga de
   dos puntas a 8 del borde de arriba. Cuánto baja en el centro lo dice
   `caida`: 38 en los arcos del altar, menos bajo el tenis del hero. */
const ANCHO = 240;
const ARRIBA = 8;

/** Número fijo en vez de `Math.random`: el dibujo sale igual en cada render. */
function azar(i: number) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Punto del arco en `t` (0 a 1): una parábola entre las dos puntas. */
function punto(t: number, caida: number) {
  return { x: t * ANCHO, y: ARRIBA + caida * 4 * t * (1 - t) };
}

const VERDES = ['#123d27', '#1a5535', 'var(--color-navidad-verde)'];

/* Ramas de pino: manojos de agujas cortas a lo largo del arco, en tres verdes
   del más oscuro al más claro para que tenga volumen y no se lea como un
   trazo plano. */
function agujas(caida: number) {
  return Array.from({ length: 240 }, (_, i) => {
    const t = (i + azar(i)) / 240;
    const { x, y } = punto(t, caida);
    const capa = i % 3;
    const angulo = azar(i + 500) * 360;
    const largo = 9 + azar(i + 900) * 7 - capa;
    const dy = (azar(i + 300) - 0.5) * 12;
    return { x, y: y + dy, angulo, largo, color: VERDES[capa], capa };
  }).sort((a, b) => a.capa - b.capa);
}

/* Se calculan una vez por forma, no en cada render. */
const CAIDA_ALTAR = 38;
const CAIDA_HERO = 16;
const AGUJAS: Record<number, ReturnType<typeof agujas>> = {
  [CAIDA_ALTAR]: agujas(CAIDA_ALTAR),
  [CAIDA_HERO]: agujas(CAIDA_HERO),
};

const ESFERAS = [
  { t: 0.2, r: 5, color: 'var(--color-navidad-rojo)', cuelga: 7 },
  { t: 0.37, r: 4, color: 'var(--color-navidad-oro)', cuelga: 4 },
  { t: 0.5, r: 6, color: 'var(--color-navidad-rojo)', cuelga: 10 },
  { t: 0.63, r: 4, color: 'var(--color-navidad-oro)', cuelga: 4 },
  { t: 0.8, r: 5, color: 'var(--color-navidad-rojo)', cuelga: 7 },
];

const BOMBILLOS = [0.1, 0.28, 0.44, 0.56, 0.72, 0.9];

function Arco({ caida = CAIDA_ALTAR }: { caida?: number }) {
  return (
    <svg viewBox={`0 0 ${ANCHO} ${caida + 42}`} className="block w-full h-auto overflow-visible">
      {AGUJAS[caida].map((a, i) => (
        <line
          key={i}
          x1={a.x}
          y1={a.y}
          x2={a.x + Math.cos((a.angulo * Math.PI) / 180) * a.largo}
          y2={a.y + Math.sin((a.angulo * Math.PI) / 180) * a.largo}
          stroke={a.color}
          strokeWidth={a.capa === 2 ? 1.6 : 2.4}
          strokeLinecap="round"
        />
      ))}
      {BOMBILLOS.map((t, i) => {
        const { x, y } = punto(t, caida);
        return <circle key={t} cx={x} cy={y + (i % 2 ? 3 : -3)} r={2} className="bombillo" />;
      })}
      {ESFERAS.map((e) => {
        const { x, y } = punto(e.t, caida);
        const cy = y + e.cuelga + e.r;
        return (
          <g key={e.t}>
            <line x1={x} y1={y} x2={x} y2={cy - e.r} stroke="var(--color-navidad-oro)" strokeWidth={0.6} />
            <circle cx={x} cy={cy} r={e.r} fill={e.color} />
            {/* Reflejo: sin él la esfera se lee como un punto plano. */}
            <circle cx={x - e.r * 0.35} cy={cy - e.r * 0.35} r={e.r * 0.3} fill="#fff" opacity={0.55} />
          </g>
        );
      })}
    </svg>
  );
}

/** Moño de donde cuelgan dos arcos. */
function Lazo() {
  return (
    <svg viewBox="-18 -12 36 34" className="block w-full h-auto">
      <path d="M-2 3 L-9 20 L-5 18 L-3 22 L3 4 Z" fill="#9e0c24" />
      <path d="M2 3 L9 20 L5 18 L3 22 L-3 4 Z" fill="#b30e29" />
      <path d="M0 0 C-7 -11 -18 -9 -17 -1 C-16 7 -6 5 0 0 Z" fill="var(--color-navidad-rojo)" />
      <path d="M0 0 C7 -11 18 -9 17 -1 C16 7 6 5 0 0 Z" fill="var(--color-navidad-rojo)" />
      <ellipse cx="0" cy="0" rx="4" ry="3.5" fill="#9e0c24" />
    </svg>
  );
}

/**
 * Guirnalda de pino que cuelga en arcos, con esferas, luces y un moño en cada
 * punta. Dos arcos en el teléfono y cuatro desde tableta: más arcos en 375 px
 * dejan las esferas del tamaño de un punto.
 */
export function Guirnalda({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx('guirnalda pointer-events-none relative', className)}>
      <div className="flex">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cx('flex-1 min-w-0', i > 1 && 'hidden sm:block')}>
            <Arco />
          </div>
        ))}
      </div>
      {/* Los moños van encima de las uniones: en el borde izquierdo, entre
          arcos y en el borde derecho. */}
      {[
        { cel: 'left-0', tab: 'sm:left-0' },
        { cel: 'hidden', tab: 'sm:block sm:left-1/4' },
        { cel: 'left-1/2', tab: 'sm:left-1/2' },
        { cel: 'hidden', tab: 'sm:block sm:left-3/4' },
        { cel: 'left-full', tab: 'sm:left-full' },
      ].map(({ cel, tab }, i) => (
        <div key={i} className={cx('absolute top-0 w-7 sm:w-9 -translate-x-1/2 -translate-y-1/3', cel, tab)}>
          <Lazo />
        </div>
      ))}
    </div>
  );
}

/**
 * La misma guirnalda en un solo arco, para el tenis del hero: cuelga bajo la
 * suela de punta a punta, con un moño en cada extremo, como si el par
 * descansara sobre ella.
 */
export function GuirnaldaHero({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx('guirnalda pointer-events-none relative', className)}>
      <Arco caida={CAIDA_HERO} />
      <div className="absolute z-[2] left-0 top-0 w-8 sm:w-10 -translate-x-1/3 -translate-y-1/3">
        <Lazo />
      </div>
      <div className="absolute z-[2] right-0 top-0 w-8 sm:w-10 translate-x-1/3 -translate-y-1/3">
        <Lazo />
      </div>
    </div>
  );
}
