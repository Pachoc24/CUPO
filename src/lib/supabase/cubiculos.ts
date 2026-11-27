/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/cubiculos.ts
 * ENTIDAD: Cubiculo, Edificio, Piso y Disponibilidad
 * ACCIONES SEGÚN SPEC:
 *   1. GET /api/v1/zonas/disponibilidad (Screen 01)
 *   2. GET /api/v1/edificios/{edificioId}/pisos/{pisoId}/plano (Screen 02)
 * ============================================================================
 */

import { supabase, ValidationError, AppError, UUID_REGEX, timestampLima } from './client';

// ============================================================================
// INTERFACES DE ENTRADA Y SALIDA
// ============================================================================

export interface FiltrosDisponibilidadZonas {
  fecha: string; // Formato YYYY-MM-DD (ej. '2026-11-21')
  horaInicio: string; // Formato HH:mm:ss o HH:mm (ej. '15:00')
  horaFin: string; // Formato HH:mm:ss o HH:mm (ej. '17:00')
  personas: number; // 2, 3 o 4 personas
}

export interface ZonaDisponibilidadItem {
  edificioId: string;
  edificioCodigo: string;
  edificioNombre: string;
  pisoId: string;
  numeroPiso: number;
  nombrePlano: string;
  cubiculosLibres: number;
  totalCubiculos: number;
  proximoBloqueLibre?: string;
  detalle: string;
}

export interface CubiculoPlanoItem {
  id: string;
  numero: string;
  codigoPuerta: string;
  capacidad: number;
  equipamiento: string;
  estado: 'libre' | 'ocupado' | 'reservado' | 'revision' | 'disponible';
  ocupadoHasta?: string | null;
  reservaId?: string | null;
  nombre: string;
  codigo: string;
}

export type CubiculoPlano = CubiculoPlanoItem;

export interface PlanoPisoResponse {
  pisoId: string;
  edificioCodigo: string;
  numeroPiso: number;
  nombrePlano: string;
  mapaEsquemaUrl: string | null;
  cubiculos: CubiculoPlanoItem[];
}

// ============================================================================
// VALIDACIONES AUXILIARES
// ============================================================================

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 1: GET /api/v1/zonas/disponibilidad
 * ----------------------------------------------------------------------------
 * Propósito: Pantalla 01. Consultar resumen de cubículos libres agrupados por
 *            edificio y piso según filtros de fecha, bloque y cantidad de alumnos.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE. Puede resolverse mediante la consulta relacional con
 *    el SDK de Supabase o apoyándose en la vista `vista_resumen_disponibilidad_zonas`
 *    cruzando cubículos con reservas activas.
 *
 * 2. Validación de inputs previa:
 *    - `fecha`: YYYY-MM-DD válida.
 *    - `horaInicio` y `horaFin`: Formato de hora válido con `horaFin > horaInicio`.
 *    - `personas`: Entero entre 2 y 4 (capacidad permitida).
 *
 * 3. Manejo de errores esperados:
 *    - 400 Bad Request: Parámetros inválidos.
 *    - 500 Database Error: Falla de red o consulta en Supabase.
 */
export async function getDisponibilidadZonas(
  filtros: FiltrosDisponibilidadZonas
): Promise<ZonaDisponibilidadItem[]> {
  // Validación de inputs
  if (!filtros.fecha || !DATE_REGEX.test(filtros.fecha)) {
    throw new ValidationError('La fecha es requerida en formato YYYY-MM-DD.');
  }
  if (!filtros.horaInicio || !TIME_REGEX.test(filtros.horaInicio)) {
    throw new ValidationError('horaInicio debe tener formato HH:mm o HH:mm:ss.');
  }
  if (!filtros.horaFin || !TIME_REGEX.test(filtros.horaFin)) {
    throw new ValidationError('horaFin debe tener formato HH:mm o HH:mm:ss.');
  }
  if (filtros.horaFin <= filtros.horaInicio) {
    throw new ValidationError('horaFin debe ser estrictamente posterior a horaInicio.');
  }
  if (!filtros.personas || filtros.personas < 2 || filtros.personas > 4) {
    throw new ValidationError('La cantidad de personas debe estar entre 2 y 4 alumnos.');
  }

  // timestamptz con offset de Lima: sin offset PostgreSQL lo interpretaría en UTC (desfase de 5 h)
  const inicioTs = timestampLima(filtros.fecha, filtros.horaInicio);
  const finTs = timestampLima(filtros.fecha, filtros.horaFin);

  // 1. Obtener todos los edificios y pisos activos con sus cubículos operativos
  const { data: edificiosData, error: edificiosError } = await supabase
    .from('edificios')
    .select(`
      id,
      codigo,
      nombre,
      pisos (
        id,
        numero_piso,
        nombre_plano,
        activo,
        cubiculos (
          id,
          numero,
          codigo_puerta,
          capacidad_maxima,
          capacidad_minima,
          estado_operativo,
          activo
        )
      )
    `)
    .eq('activo', true)
    .eq('pisos.activo', true);

  if (edificiosError) {
    throw new AppError('Error al consultar edificios y cubículos.', 500, 'DATABASE_ERROR', edificiosError);
  }

  const inicioMs = new Date(inicioTs).getTime();
  const finMs = new Date(finTs).getTime();
  const solapa = (aIni: string, aFin: string, bIniMs: number, bFinMs: number) =>
    new Date(aIni).getTime() < bFinMs && new Date(aFin).getTime() > bIniMs;

  // 2. Reservas activas del día (se filtra el solape con la ventana en memoria; también sirve
  //    para calcular el próximo bloque libre cuando no hay cupo)
  const { data: reservasActivas, error: reservasError } = await supabase
    .from('reservas')
    .select('cubiculo_id, hora_inicio_programada, hora_fin_programada')
    .eq('fecha', filtros.fecha)
    .in('estado', ['CONFIRMADA', 'EN_USO']);

  if (reservasError) {
    throw new AppError('Error al consultar reservas existentes.', 500, 'DATABASE_ERROR', reservasError);
  }

  // 3. Mantenimientos técnicos que se cruzan con el día consultado
  const { data: mantenimientosAll, error: mantError } = await supabase
    .from('mantenimiento_cubiculos')
    .select('cubiculo_id, hora_inicio, hora_fin')
    .lt('hora_inicio', timestampLima(filtros.fecha, '23:59:59'))
    .gt('hora_fin', timestampLima(filtros.fecha, '00:00:00'));

  if (mantError) {
    throw new AppError('Error al consultar mantenimientos de cubículos.', 500, 'DATABASE_ERROR', mantError);
  }

  // 3b. Bloques estándar activos (para sugerir el próximo bloque libre)
  const { data: bloques } = await supabase
    .from('horarios_bloque')
    .select('hora_inicio, hora_fin')
    .eq('activo', true)
    .order('hora_inicio', { ascending: true });

  const idsNoDisponibles = new Set<string>([
    ...(reservasActivas ?? [])
      .filter((r) => solapa(r.hora_inicio_programada, r.hora_fin_programada, inicioMs, finMs))
      .map((r) => r.cubiculo_id),
    ...(mantenimientosAll ?? [])
      .filter((m) => solapa(m.hora_inicio, m.hora_fin, inicioMs, finMs))
      .map((m) => m.cubiculo_id),
  ]);

  // 4. Mapear y calcular disponibilidad por zona (edificio / piso)
  const resultado: ZonaDisponibilidadItem[] = [];

  for (const ed of edificiosData ?? []) {
    for (const p of ed.pisos ?? []) {
      const cubiculosValidos = (p.cubiculos ?? []).filter(
        (c) => c.activo && c.estado_operativo === 'OPERATIVO' && c.capacidad_maxima >= filtros.personas
      );

      const libres = cubiculosValidos.filter((c) => !idsNoDisponibles.has(c.id));
      const cubiculosLibresCount = libres.length;

      let detalleTexto = '';
      let proximoBloque: string | undefined = undefined;

      if (cubiculosLibresCount > 0) {
        const numeros = libres.map((c) => c.numero).join(' y ');
        detalleTexto = `Cubículo ${numeros} libre${cubiculosLibresCount > 1 ? 's' : ''}`;
      } else {
        detalleTexto = 'Sin cupo en el horario seleccionado';
        // Próximo bloque estándar (horarios_bloque) posterior al solicitado en el que
        // algún cubículo válido del piso no tenga reserva ni mantenimiento.
        const candidato = (bloques ?? []).find((b) => {
          const bi = new Date(timestampLima(filtros.fecha, b.hora_inicio)).getTime();
          const bf = new Date(timestampLima(filtros.fecha, b.hora_fin)).getTime();
          if (bi < finMs) return false; // solo bloques posteriores al solicitado
          return cubiculosValidos.some(
            (c) =>
              !(reservasActivas ?? []).some(
                (r) => r.cubiculo_id === c.id && solapa(r.hora_inicio_programada, r.hora_fin_programada, bi, bf)
              ) &&
              !(mantenimientosAll ?? []).some(
                (m) => m.cubiculo_id === c.id && solapa(m.hora_inicio, m.hora_fin, bi, bf)
              )
          );
        });
        if (candidato) {
          proximoBloque = `${candidato.hora_inicio.slice(0, 5)} a ${candidato.hora_fin.slice(0, 5)}`;
        }
      }

      resultado.push({
        edificioId: ed.id,
        edificioCodigo: ed.codigo,
        edificioNombre: ed.nombre,
        pisoId: p.id,
        numeroPiso: p.numero_piso,
        nombrePlano: p.nombre_plano,
        cubiculosLibres: cubiculosLibresCount,
        totalCubiculos: cubiculosValidos.length,
        proximoBloqueLibre: proximoBloque,
        detalle: detalleTexto,
      });
    }
  }

  return resultado;
}

/**
 * Token del QR adhesivo de la puerta de un cubículo. Solo sirve para el escaneo SIMULADO de la
 * Pantalla 06 (no hay cámara en el prototipo): en producción el token lo lee el lector de QR y
 * el cliente nunca debería poder consultarlo (restringir con RLS / vista).
 */
export async function obtenerQrTokenCubiculo(cubiculoId: string): Promise<string> {
  if (!UUID_REGEX.test(cubiculoId)) throw new ValidationError('cubiculoId debe ser un UUID válido.');
  const { data, error } = await supabase
    .from('cubiculos')
    .select('qr_token_hash')
    .eq('id', cubiculoId)
    .single();
  if (error || !data) throw new AppError('No se pudo leer el QR del cubículo.', 404, 'QR_NO_ENCONTRADO');
  return data.qr_token_hash;
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 2: GET /api/v1/edificios/{edificioId}/pisos/{pisoId}/plano
 * ----------------------------------------------------------------------------
 * Propósito: Pantalla 02. Obtener el estado en tiempo real de todos los
 *            cubículos de un piso específico para el plano arquitectónico.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE. Consulta directa relacional optimizada.
 *
 * 2. Validación de inputs previa:
 *    - `edificioId`, `pisoId`: Formato UUID válido.
 *    - `fecha`, `horaInicio`, `horaFin`: Formatos de tiempo válidos.
 *
 * 3. Manejo de errores esperados:
 *    - 400 Bad Request: UUIDs o formatos de hora inválidos.
 *    - 404 Not Found: Piso no existe o inactivo.
 */
export async function getPlanoPiso(normalized: {
  edificioId: string;
  pisoId: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
}): Promise<PlanoPisoResponse> {
  // Los IDs provienen de la zona elegida en la Pantalla 01 (consulta real); no se asumen IDs fijos.
  if (!normalized?.edificioId || !UUID_REGEX.test(normalized.edificioId)) {
    throw new ValidationError('edificioId debe ser un UUID válido.');
  }
  if (!normalized.pisoId || !UUID_REGEX.test(normalized.pisoId)) {
    throw new ValidationError('pisoId debe ser un UUID válido.');
  }
  if (!DATE_REGEX.test(normalized.fecha)) {
    throw new ValidationError('fecha debe tener formato YYYY-MM-DD.');
  }
  if (!TIME_REGEX.test(normalized.horaInicio) || !TIME_REGEX.test(normalized.horaFin)) {
    throw new ValidationError('horaInicio/horaFin deben tener formato HH:mm o HH:mm:ss.');
  }

  const inicioTs = timestampLima(normalized.fecha, normalized.horaInicio);
  const finTs = timestampLima(normalized.fecha, normalized.horaFin);

  // 1. Obtener detalles del piso y sus cubículos
  const { data: piso, error: pisoError } = await supabase
    .from('pisos')
    .select(`
      id,
      numero_piso,
      nombre_plano,
      mapa_esquema_url,
      edificios ( codigo ),
      cubiculos (
        id,
        numero,
        codigo_puerta,
        capacidad_maxima,
        equipamiento,
        estado_operativo,
        activo
      )
    `)
    .eq('id', normalized.pisoId)
    .eq('edificio_id', normalized.edificioId)
    .eq('activo', true)
    .single();

  if (pisoError || !piso) {
    throw new AppError('No se encontró el piso solicitado.', 404, 'PISO_NO_ENCONTRADO');
  }

  // 2. Obtener reservas activas en ese piso para el rango horario
  const { data: reservas, error: resError } = await supabase
    .from('reservas')
    .select('id, cubiculo_id, estado, hora_fin_programada')
    .eq('fecha', normalized.fecha)
    .in('estado', ['CONFIRMADA', 'EN_USO'])
    .lt('hora_inicio_programada', finTs)
    .gt('hora_fin_programada', inicioTs);

  if (resError) {
    throw new AppError('Error al sincronizar estado de reservas del piso.', 500, 'DATABASE_ERROR');
  }

  // 3. Obtener revisiones de mantenimiento en el rango
  const { data: mantenimientos, error: mantError } = await supabase
    .from('mantenimiento_cubiculos')
    .select('cubiculo_id, hora_fin, tipo')
    .lt('hora_inicio', finTs)
    .gt('hora_fin', inicioTs);

  if (mantError) {
    throw new AppError('Error al consultar mantenimientos del piso.', 500, 'DATABASE_ERROR');
  }

  const mapaReservas = new Map(reservas?.map((r) => [r.cubiculo_id, r]));
  const mapaMantenimientos = new Map(mantenimientos?.map((m) => [m.cubiculo_id, m]));

  // 4. Mapear estado en el plano para cada cubículo
  const cubiculosMapeados: CubiculoPlanoItem[] = (piso.cubiculos ?? [])
    .filter((c) => c.activo)
    .sort((a, b) => parseInt(a.numero, 10) - parseInt(b.numero, 10))
    .map((c) => {
      let estado: 'libre' | 'ocupado' | 'reservado' | 'revision' = 'libre';
      let ocupadoHasta: string | null = null;
      let reservaId: string | null = null;

      if (c.estado_operativo === 'EN_MANTENIMIENTO' || mapaMantenimientos.has(c.id)) {
        estado = 'revision';
        ocupadoHasta = mapaMantenimientos.get(c.id)?.hora_fin ?? null;
      } else if (mapaReservas.has(c.id)) {
        const res = mapaReservas.get(c.id)!;
        reservaId = res.id;
        ocupadoHasta = res.hora_fin_programada;
        estado = res.estado === 'EN_USO' ? 'ocupado' : 'reservado';
      }

      return {
        id: c.id,
        numero: c.numero,
        codigoPuerta: c.codigo_puerta,
        capacidad: c.capacidad_maxima,
        equipamiento: c.equipamiento,
        estado,
        ocupadoHasta,
        reservaId,
        nombre: `Cubículo ${c.numero}`,
        codigo: c.codigo_puerta,
      };
    });

  return {
    pisoId: piso.id,
    edificioCodigo: (piso as any).edificios?.codigo ?? '',
    numeroPiso: piso.numero_piso,
    nombrePlano: piso.nombre_plano,
    mapaEsquemaUrl: piso.mapa_esquema_url,
    cubiculos: cubiculosMapeados,
  };
}
