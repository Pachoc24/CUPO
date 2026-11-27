/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/reservas.ts
 * ENTIDAD: Reserva (Transacción central del sistema)
 * ACCIONES SEGÚN SPEC:
 *   1. POST /api/v1/reservas (Screen 03 -> 04)
 *   2. GET /api/v1/reservas/activa (Screen 05, 08)
 *   3. DELETE /api/v1/reservas/{id}/cancelar (Screen 05)
 *   4. POST /api/v1/reservas/{id}/check-in-qr (Screen 06)
 *   5. POST /api/v1/reservas/{id}/check-in-codigo-puerta (Screen 06, 17)
 *   6. POST /api/v1/reservas/{id}/pre-liberar-calculo (Screen 09)
 *   7. POST /api/v1/reservas/{id}/liberar (Screen 09 -> 10)
 *   8. GET /api/v1/reservas/historial (Screen 11)
 *   9. GET /api/v1/reservas/{id}/detalle-devolucion (Screen 12)
 * ============================================================================
 */

import {
  supabase,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  QuotaExceededError,
  GoneError,
  AppError,
  UUID_REGEX,
  getSessionUser,
  horaLima,
} from './client';

// ============================================================================
// ACCIÓN 1: POST /api/v1/reservas (Pantalla 03 -> 04)
// ============================================================================
export interface CrearReservaPayload {
  cubiculoId: string;
  fecha: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm:ss o HH:mm
  horaFin: string; // HH:mm:ss o HH:mm
  cantidadPersonas: number; // 2 a 4
}

export interface CrearReservaResponse {
  reservaId: string;
  codigoGrupo: string;
  estado: 'CONFIRMADA';
  codigoPuerta: string;
  horaInicio: string;
  horaFin: string;
  toleranciaLimite: string;
  cuotaDescontadaMinutos: number;
  cuotaLibreRestanteHoyMinutos: number;
}

/**
 * Crea y confirma formalmente una nueva reserva.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o RPC ALMACENADA CON AISLAMIENTO TRANSACCIONAL.
 *    Motivo: Debe ejecutarse con bloqueo pesimista (SELECT FOR UPDATE) sobre el
 *    cubículo para evitar colisiones concurrentes (HTTP 409 Conflict - Screen 16),
 *    validar que el usuario no esté sancionado (HTTP 403), comprobar saldo de cuota
 *    (HTTP 422 - Screen 15) y debitar los minutos de manera atómica con el libro mayor.
 */
export async function crearReserva(payload: CrearReservaPayload): Promise<CrearReservaResponse> {
  // Validación de inputs
  if (!UUID_REGEX.test(payload.cubiculoId)) {
    throw new ValidationError('cubiculoId debe ser un UUID válido.');
  }
  if (!payload.fecha || !/^\d{4}-\d{2}-\d{2}$/.test(payload.fecha)) {
    throw new ValidationError('La fecha debe tener formato YYYY-MM-DD.');
  }
  if (!payload.horaInicio || !payload.horaFin || payload.horaFin <= payload.horaInicio) {
    throw new ValidationError('Horario de inicio y fin inválido.');
  }
  if (payload.cantidadPersonas < 2 || payload.cantidadPersonas > 4) {
    throw new ValidationError('El aforo del grupo debe ser de 2 a 4 personas.');
  }

  const user = await getSessionUser();

  // Se invoca la función RPC / Edge Function transaccional que implementa el bloqueo pesimista
  const { data, error } = await supabase.rpc('fn_crear_reserva_transaccional' as any, {
    p_cubiculo_id: payload.cubiculoId,
    p_usuario_id: user.id,
    p_fecha: payload.fecha,
    p_hora_inicio: payload.horaInicio,
    p_hora_fin: payload.horaFin,
    p_cantidad_personas: payload.cantidadPersonas,
  });

  if (error) {
    const msg = error.message ?? '';
    if (msg.includes('CONFLICTO_CONCURRENCIA') || msg.includes('CUBICULO_NO_DISPONIBLE')) {
      throw new ConflictError('El cubículo ya no está disponible en ese horario.');
    }
    if (msg.includes('USUARIO_BLOQUEADO')) {
      const hasta = msg.match(/(\d{4}-\d{2}-\d{2})/)?.[1];
      throw new ForbiddenError(
        `Tu cuenta está suspendida por acumular 3 faltas${hasta ? ` (hasta el ${hasta})` : ''}. Podrás reservar de nuevo al terminar la suspensión. Como esta es una app de prueba, podrás continuar realizando las reservas.`
      );
    }
    if (msg.includes('CUOTA_INSUFICIENTE')) {
      throw new QuotaExceededError('No te alcanza la cuota para reservar este bloque.');
    }
    if (msg.includes('HORARIO_PASADO')) {
      throw new AppError(
        'El horario que elegiste ya empezó hace más de 10 minutos. Actualizamos el bloque para que reserves desde ahora.',
        400,
        'HORARIO_PASADO',
        error
      );
    }
    if (msg.includes('RESERVA_ACTIVA_EXISTENTE')) {
      throw new AppError(
        'Ya tienes una reserva activa que se cruza con este horario. Revísala en «Mis reservas» antes de reservar otra.',
        400,
        'RESERVA_ACTIVA_EXISTENTE',
        error
      );
    }
    if (msg.includes('USUARIO_NO_ENCONTRADO') || msg.includes('NO_AUTORIZADO')) {
      throw new AppError(
        'No pudimos validar tu cuenta institucional. Vuelve a abrir la aplicación e inténtalo de nuevo.',
        401,
        'UNAUTHORIZED',
        error
      );
    }
    if (error.code === 'PGRST202' || error.code === '42883') {
      throw new AppError(
        'Falta instalar la función fn_crear_reserva_transaccional en Supabase (ejecuta sql/04_functions_reservas.sql).',
        500,
        'RPC_NO_INSTALADA',
        error
      );
    }
    throw new AppError(error.message, 400, 'ERROR_CREAR_RESERVA', error);
  }

  return data as CrearReservaResponse;
}

// ============================================================================
// ACCIÓN 2: GET /api/v1/reservas/activa (Pantallas 05, 08)
// ============================================================================
export interface ReservaDetalle {
  id: string;
  cubiculoId: string;
  numeroCubiculo: string;
  codigoPuerta: string;
  edificioNombre: string;
  pisoNombre: string;
  horaInicio: string;
  horaFin: string;
  toleranciaLimiteCheckIn: string;
  horaCheckInReal: string | null;
  codigoGrupo: string;
  estado: 'CONFIRMADA' | 'EN_USO';
  esTitularResponsable: boolean;
  segundosRestantesTolerancia: number;
  integrantesRegistrados: number;
  totalIntegrantesProgramados: number;
  tiempoUsadoMinutos: number;
  tiempoRecuperableMinutos: number;
  /** Hora (ISO) en que el usuario en sesión registró su presencia (responsable: check-in; acompañante: PIN). */
  miHoraCheckIn: string | null;
  // Aliases for compatibility with screens
  pin_grupo: string;
  hora_inicio: string;
  hora_fin: string;
  integrantes_total: number;
  integrantes_registrados: number;
  check_in_at: string | null;
  cubiculo_nombre: string;
  cubiculo_codigo: string;
}

export interface ReservaActivaResponse {
  tieneReservaActiva: boolean;
  reserva?: ReservaDetalle;
  id?: string;
  cubiculoId?: string;
  numeroCubiculo?: string;
  codigoPuerta?: string;
  edificioNombre?: string;
  pisoNombre?: string;
  horaInicio?: string;
  horaFin?: string;
  toleranciaLimiteCheckIn?: string;
  horaCheckInReal?: string | null;
  codigoGrupo?: string;
  estado?: 'CONFIRMADA' | 'EN_USO';
  esTitularResponsable?: boolean;
  segundosRestantesTolerancia?: number;
  integrantesRegistrados?: number;
  totalIntegrantesProgramados?: number;
  tiempoUsadoMinutos?: number;
  tiempoRecuperableMinutos?: number;
  pin_grupo?: string;
  hora_inicio?: string;
  hora_fin?: string;
  integrantes_total?: number;
  integrantes_registrados?: number;
  check_in_at?: string | null;
  cubiculo_nombre?: string;
  cubiculo_codigo?: string;
}

/**
 * Obtiene la reserva activa actual del estudiante en sesión (como titular o acompañante).
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE mediante consulta relacional con Supabase JS SDK.
 */
export async function getReservaActiva(
  opciones: { preferirEstado?: 'CONFIRMADA' | 'EN_USO' } = {}
): Promise<ReservaActivaResponse> {
  const user = await getSessionUser();

  const ahora = new Date();

  // Reservas donde el usuario figura como integrante (acompañante o responsable)
  const { data: membresias, error: memError } = await supabase
    .from('reserva_integrantes')
    .select('reserva_id')
    .eq('usuario_id', user.id);

  if (memError) {
    throw new AppError('Error al consultar reserva activa.', 500, 'DATABASE_ERROR');
  }

  const idsMiembro = (membresias ?? []).map((m) => m.reserva_id);
  // También cuenta como propia toda reserva de la que es responsable (aunque falte su fila de integrante)
  const filtroPropias =
    idsMiembro.length > 0
      ? `responsable_usuario_id.eq.${user.id},id.in.(${idsMiembro.join(',')})`
      : `responsable_usuario_id.eq.${user.id}`;

  // Buscar reservas en estado CONFIRMADA o EN_USO del usuario (el filtro por usuario es imprescindible:
  // sin él se tomaba la última reserva activa de CUALQUIER usuario y luego se descartaba)
  const { data: reservas, error } = await supabase
    .from('reservas')
    .select(`
      id,
      cubiculo_id,
      responsable_usuario_id,
      fecha,
      hora_inicio_programada,
      hora_fin_programada,
      tolerancia_limite_check_in,
      hora_check_in_real,
      codigo_grupo,
      cantidad_personas_programadas,
      estado,
      minutos_reservados_original,
      cubiculos (
        numero,
        codigo_puerta,
        pisos (
          nombre_plano,
          edificios (nombre)
        )
      ),
      reserva_integrantes (
        usuario_id,
        rol,
        estado_check_in,
        hora_registro_check_in
      )
    `)
    .in('estado', ['CONFIRMADA', 'EN_USO'])
    .or(filtroPropias)
    .order('hora_inicio_programada', { ascending: false })
    .limit(10);

  if (error) {
    throw new AppError('No pudimos cargar tu reserva. Inténtalo de nuevo.', 500, 'DATABASE_ERROR');
  }

  if (!reservas || reservas.length === 0) {
    return { tieneReservaActiva: false };
  }

  // Una persona puede ser responsable de una reserva y, a la vez, acompañante de otra del grupo de un amigo.
  // Cada pantalla pide el estado que le corresponde (CONFIRMADA: check-in; EN_USO: sesión en curso); si no hay
  // de ese estado, se toma la más reciente. Con el mismo estado, gana la reserva propia sobre la ajena.
  const prioridad = (x: (typeof reservas)[number]) =>
    (opciones.preferirEstado && x.estado === opciones.preferirEstado ? 2 : 0) +
    (x.responsable_usuario_id === user.id ? 1 : 0);
  const r = [...reservas].sort(
    (a, b) =>
      prioridad(b) - prioridad(a) ||
      new Date(b.hora_inicio_programada).getTime() - new Date(a.hora_inicio_programada).getTime()
  )[0];
  const esTitular = r.responsable_usuario_id === user.id;

  // Cálculos dinámicos de tolerancia y minutos recuperables
  const toleranciaTs = new Date(r.tolerancia_limite_check_in).getTime();
  const finProgramadoTs = new Date(r.hora_fin_programada).getTime();
  const ahoraTs = ahora.getTime();

  const segundosRestantes = Math.max(0, Math.floor((toleranciaTs - ahoraTs) / 1000));

  let tiempoUsadoMinutos = 0;
  let tiempoRecuperableMinutos = 0;

  if (r.estado === 'EN_USO' && r.hora_check_in_real) {
    // Misma base que fn_liberar_reserva (BR-05): usado = reservado − (fin − ahora)
    const inicioRealTs = new Date(r.hora_inicio_programada).getTime();
    tiempoUsadoMinutos = Math.min(
      r.minutos_reservados_original,
      Math.max(0, Math.floor((ahoraTs - inicioRealTs) / 60000))
    );
    tiempoRecuperableMinutos = Math.min(
      r.minutos_reservados_original,
      Math.max(0, Math.floor((finProgramadoTs - ahoraTs) / 60000))
    );
  } else {
    tiempoRecuperableMinutos = r.minutos_reservados_original;
  }

  const integrantesPresentes = (r.reserva_integrantes ?? []).filter(
    (i) => i.estado_check_in === 'REGISTRADO_PRESENTE'
  ).length;

  const cubiculoData = r.cubiculos as any;
  const miFila = (r.reserva_integrantes ?? []).find((i) => i.usuario_id === user.id);

  const reservaDetalle: ReservaDetalle = {
    id: r.id,
    cubiculoId: r.cubiculo_id,
    numeroCubiculo: cubiculoData?.numero ?? '',
    codigoPuerta: cubiculoData?.codigo_puerta ?? '',
    edificioNombre: cubiculoData?.pisos?.edificios?.nombre ?? '',
    pisoNombre: cubiculoData?.pisos?.nombre_plano ?? '',
    horaInicio: r.hora_inicio_programada,
    horaFin: r.hora_fin_programada,
    toleranciaLimiteCheckIn: r.tolerancia_limite_check_in,
    horaCheckInReal: r.hora_check_in_real,
    codigoGrupo: r.codigo_grupo,
    estado: r.estado as 'CONFIRMADA' | 'EN_USO',
    esTitularResponsable: esTitular,
    segundosRestantesTolerancia: segundosRestantes,
    integrantesRegistrados: integrantesPresentes,
    totalIntegrantesProgramados: r.cantidad_personas_programadas,
    tiempoUsadoMinutos,
    tiempoRecuperableMinutos,
    miHoraCheckIn: miFila?.hora_registro_check_in ?? null,
    pin_grupo: r.codigo_grupo,
    // Alias para las pantallas: "HH:mm" en hora de Lima (antes era el ISO completo y
    // `.slice(0, 5)` en las pantallas mostraba "2026-")
    hora_inicio: horaLima(r.hora_inicio_programada),
    hora_fin: horaLima(r.hora_fin_programada),
    integrantes_total: r.cantidad_personas_programadas,
    integrantes_registrados: integrantesPresentes,
    check_in_at: r.hora_check_in_real,
    cubiculo_nombre: `Cubículo ${cubiculoData?.numero ?? ''}`.trim(),
    cubiculo_codigo: cubiculoData?.codigo_puerta ?? '',
  };

  return {
    tieneReservaActiva: true,
    reserva: reservaDetalle,
    ...reservaDetalle,
  };
}

// ============================================================================
// ACCIÓN 3: DELETE /api/v1/reservas/{id}/cancelar (Pantalla 05)
// ============================================================================
export interface CancelarReservaResponse {
  mensaje: string;
  cuotaReintegradaMinutos: number;
  saldoHoyMinutos: number;
  cubiculoLiberado: boolean;
}

/**
 * Cancelación voluntaria antes del check-in. Devuelve el 100% de la cuota sin falta.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o RPC ALMACENADA para asegurar la restitución íntegra
 *    atómica de la cuota y registro en transacciones_cuota.
 */
export async function cancelarReserva(reservaId: string, motivo?: string): Promise<CancelarReservaResponse> {
  if (!UUID_REGEX.test(reservaId)) {
    throw new ValidationError('ID de reserva inválido.');
  }

  const user = await getSessionUser();

  const { data, error } = await supabase.rpc('fn_cancelar_reserva_voluntaria' as any, {
    p_reserva_id: reservaId,
    p_usuario_id: user.id,
    p_motivo: motivo || 'Cancelación voluntaria por el estudiante antes del check-in',
  });

  if (error) {
    if (error.message?.includes('NO_AUTORIZADO')) {
      throw new ForbiddenError('Solo la responsable que creó la reserva puede cancelarla.');
    }
    if (error.message?.includes('ESTADO_INVALIDO')) {
      throw new ConflictError('Esta reserva ya no se puede cancelar (ya inició o fue anulada).');
    }
    if (error.code === 'PGRST202' || error.code === '42883') {
      throw new AppError(
        'Falta instalar la función fn_cancelar_reserva_voluntaria en Supabase (ejecuta sql/04_functions_reservas.sql).',
        500,
        'RPC_NO_INSTALADA',
        error
      );
    }
    throw new AppError(error.message, 400, 'ERROR_CANCELAR_RESERVA', error);
  }

  // Sin valores inventados: el reintegro y el saldo salen de la transacción en base de datos
  return data as CancelarReservaResponse;
}

// ============================================================================
// ACCIONES 4 & 5: CHECK-IN CON QR O CÓDIGO MANUAL (Pantallas 06, 17)
// ============================================================================
export interface CheckInResponse {
  success: boolean;
  estado: 'EN_USO';
  horaCheckInReal: string;
  codigoGrupo: string;
  codigoPuerta: string;
  message: string;
}

/**
 * Check-in presencial validando el token QR escaneado en puerta o digitado manual.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE FUNCIÓN RPC ALMACENADA (fn_check_in_reserva).
 *    Motivo: Valida la ventana de 10 min en el reloj del servidor PostgreSQL (evita
 *    manipulación del reloj del dispositivo móvil) y verifica el hash criptográfico.
 */
export async function checkInQR(reservaId: string, qrToken: string): Promise<CheckInResponse> {
  if (!UUID_REGEX.test(reservaId)) throw new ValidationError('reservaId inválido.');
  if (!qrToken?.trim()) throw new ValidationError('El token del código QR es requerido.');

  const user = await getSessionUser();

  const { data, error } = await supabase.rpc('fn_check_in_reserva', {
    p_reserva_id: reservaId,
    p_usuario_id: user.id,
    p_codigo_puerta: null,
    p_qr_token_hash: qrToken,
  });

  if (error) {
    throw new AppError(error.message, 500, 'DATABASE_ERROR');
  }

  const res = data as any;
  if (!res.success) {
    if (res.error_code === 'TOLERANCIA_EXPIRADA') {
      throw new GoneError('La tolerancia de 10 minutos ha expirado. La reserva fue anulada.');
    }
    if (res.error_code === 'QR_INVALIDO') {
      throw new AppError('Este código QR pertenece a otro cubículo.', 400, 'QR_OTRO_AMBIENTE');
    }
    if (res.error_code === 'NO_AUTORIZADO') {
      throw new ForbiddenError('Solo la responsable que hizo la reserva puede hacer el check-in. Si eres acompañante, usa el código del grupo.');
    }
    throw errorCheckIn(res);
  }

  return res as CheckInResponse;
}

/** Traduce los rechazos de fn_check_in_reserva a mensajes comprensibles. */
function errorCheckIn(res: { error_code?: string; message?: string }): AppError {
  switch (res.error_code) {
    case 'ESTADO_INVALIDO':
      return new AppError('Esta reserva ya no está pendiente de check-in (ya la usaste o fue anulada).', 409, 'ESTADO_INVALIDO');
    case 'CHECKIN_PREMATURO':
      return new AppError('Aún no empieza tu bloque. El check-in se habilita a la hora de inicio.', 400, 'CHECKIN_PREMATURO');
    case 'RESERVA_NO_ENCONTRADA':
      return new AppError('No encontramos esa reserva. Vuelve a «Mis reservas» e inténtalo de nuevo.', 404, 'RESERVA_NO_ENCONTRADA');
    default:
      return new AppError(res.message || 'No pudimos registrar tu check-in. Inténtalo de nuevo.', 400, res.error_code || 'CHECKIN_ERROR');
  }
}

export async function checkInCodigoPuerta(
  reservaId: string,
  codigoPuerta: string
): Promise<CheckInResponse> {
  if (!UUID_REGEX.test(reservaId)) throw new ValidationError('reservaId inválido.');
  if (!codigoPuerta?.trim()) throw new ValidationError('El código de puerta es requerido.');

  const user = await getSessionUser();

  const { data, error } = await supabase.rpc('fn_check_in_reserva', {
    p_reserva_id: reservaId,
    p_usuario_id: user.id,
    p_codigo_puerta: codigoPuerta.trim().toUpperCase(),
    p_qr_token_hash: null,
  });

  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

  const res = data as any;
  if (!res.success) {
    if (res.error_code === 'CODIGO_PUERTA_INCORRECTO') {
      throw new AppError('No reconocimos ese código para este cubículo.', 400, 'CODIGO_PUERTA_INCORRECTO');
    }
    if (res.error_code === 'TOLERANCIA_EXPIRADA') {
      throw new GoneError('La tolerancia de 10 minutos ha expirado.');
    }
    if (res.error_code === 'NO_AUTORIZADO') {
      throw new ForbiddenError('Solo la responsable que hizo la reserva puede hacer el check-in. Si eres acompañante, usa el código del grupo.');
    }
    throw errorCheckIn(res);
  }

  return res as CheckInResponse;
}

// ============================================================================
// ACCIÓN 6: POST /api/v1/reservas/{id}/pre-liberar-calculo (Pantalla 09)
// ============================================================================
export interface PreLiberarCalculoResponse {
  horaLiberacionProyectada: string;
  tiempoUsadoMinutos: number;
  minutosADevolver: number;
  textoHumano: string;
  minutosConsumidos: number;
  minutosReintegrables: number;
}

/**
 * Calcula con precisión de servidor los minutos que serán reintegrados al liberar ahora.
 */
export async function preLiberarCalculo(reservaId: string): Promise<PreLiberarCalculoResponse> {
  if (!UUID_REGEX.test(reservaId)) throw new ValidationError('reservaId inválido.');

  const { data: reserva, error } = await supabase
    .from('reservas')
    .select('hora_inicio_programada, hora_fin_programada, minutos_reservados_original, estado')
    .eq('id', reservaId)
    .single();

  if (error || !reserva) throw new NotFoundError('Reserva no encontrada.');

  if (reserva.estado !== 'EN_USO') {
    throw new ConflictError('Solo se puede liberar una reserva que está en uso.');
  }

  const ahora = new Date();
  const finProgramado = new Date(reserva.hora_fin_programada);

  // Misma fórmula que fn_liberar_reserva (BR-05): devuelto = floor(fin − ahora), usado = reservado − devuelto
  const msRestantes = Math.max(0, finProgramado.getTime() - ahora.getTime());
  const minutosADevolver = Math.min(reserva.minutos_reservados_original, Math.floor(msRestantes / 60000));
  const tiempoUsado = reserva.minutos_reservados_original - minutosADevolver;

  const horas = Math.floor(minutosADevolver / 60);
  const mins = minutosADevolver % 60;
  const textoHumano = horas > 0 ? `+${horas} h ${mins} min devueltos a tu cuota` : `+${mins} min devueltos a tu cuota`;

  return {
    horaLiberacionProyectada: ahora.toISOString(),
    tiempoUsadoMinutos: tiempoUsado,
    minutosADevolver,
    textoHumano,
    minutosConsumidos: tiempoUsado,
    minutosReintegrables: minutosADevolver,
  };
}

// ============================================================================
// ACCIÓN 7: POST /api/v1/reservas/{id}/liberar (Pantallas 09 -> 10)
// ============================================================================
export interface LiberarReservaResponse {
  success: boolean;
  estado: 'LIBERADA';
  horaLiberacionReal: string;
  minutosEfectivamenteUsados: number;
  minutosReintegrados: number;
  saldoDisponibleHoyMinutos: number;
  saldoDisponibleSemanaMinutos: number;
  message: string;
}

/**
 * Confirma la liberación anticipada.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE FUNCIÓN RPC ALMACENADA (fn_liberar_reserva).
 *    Motivo: Quien libera debe ser estrictamente la titular (BR-04; si un acompañante
 *    intenta, recibe 403 Forbidden -> Pantalla 19). Reintegra atómicamente la cuota
 *    al saldo diario y semanal, emite la transacción contable y libera el cubículo.
 */
export async function liberarReserva(reservaId: string): Promise<LiberarReservaResponse> {
  if (!UUID_REGEX.test(reservaId)) throw new ValidationError('reservaId inválido.');

  const user = await getSessionUser();

  const { data, error } = await supabase.rpc('fn_liberar_reserva', {
    p_reserva_id: reservaId,
    p_usuario_id: user.id,
  });

  if (error) {
    throw new AppError(error.message, 500, 'DATABASE_ERROR');
  }

  const res = data as any;
  if (!res.success) {
    if (res.error_code === 'NO_AUTORIZADO') {
      throw new ForbiddenError('No puedes liberar este cubículo. Solo la responsable que hizo la reserva con su cuota puede liberarlo.');
    }
    if (res.error_code === 'ESTADO_INVALIDO') {
      throw new ConflictError('Este cubículo ya no está en uso, así que no hay nada que liberar.');
    }
    throw new AppError(res.message || 'No pudimos liberar el cubículo. Inténtalo de nuevo.', 400, res.error_code);
  }

  return res as LiberarReservaResponse;
}

// ============================================================================
// ACCIÓN 8: GET /api/v1/reservas/historial (Pantalla 11)
// ============================================================================
export interface HistorialReservaItem {
  id: string;
  fecha: string;
  cubiculoTexto: string;
  bloqueTexto: string;
  estado: string;
  minutosDevueltos: number;
  minutos_devueltos: number;
  horaLiberacion: string | null;
  minutosUsados: number | null;
  minutosReservados: number;
  // Datos estructurados (HH:mm en hora de Lima) para atajos como "Reservar de nuevo"
  cubiculoNumero: string;
  edificioCodigo: string;
  pisoNumero: number;
  horaInicio: string;
  horaFin: string;
  cantidadPersonas: number;
}

export type HistorialItem = HistorialReservaItem;

export async function getHistorialReservas(page: number = 1, limit: number = 10): Promise<{ total: number; reservas: HistorialReservaItem[] }> {
  const user = await getSessionUser();

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, error, count } = await supabase
    .from('reservas')
    .select(`
      id,
      fecha,
      hora_inicio_programada,
      hora_fin_programada,
      hora_liberacion_real,
      minutos_reintegrados_cuota,
      minutos_efectivamente_usados,
      minutos_reservados_original,
      cantidad_personas_programadas,
      estado,
      cubiculos (
        numero,
        pisos (
          numero_piso,
          nombre_plano,
          edificios (codigo)
        )
      )
    `, { count: 'exact' })
    .eq('responsable_usuario_id', user.id)
    .order('hora_inicio_programada', { ascending: false })
    .range(from, to);

  if (error) throw new AppError('Error al obtener historial.', 500, 'DATABASE_ERROR');

  const reservasFormateadas: HistorialReservaItem[] = (data ?? []).map((r: any) => {
    const cub = r.cubiculos;
    const edificio = cub?.pisos?.edificios?.codigo ?? '';
    const piso = cub?.pisos?.nombre_plano ?? '';
    const num = cub?.numero ?? '';
    const minDevueltos = r.minutos_reintegrados_cuota ?? 0;
    const horaIni = horaLima(r.hora_inicio_programada);
    const horaFinTxt = horaLima(r.hora_fin_programada);

    return {
      id: r.id,
      fecha: r.fecha,
      cubiculoTexto: `Cubículo ${num} · ${edificio} ${piso}`.trim(),
      bloqueTexto: `${horaIni} a ${horaFinTxt}`,
      estado: r.estado,
      minutosDevueltos: minDevueltos,
      minutos_devueltos: minDevueltos,
      horaLiberacion: r.hora_liberacion_real ? horaLima(r.hora_liberacion_real) : null,
      minutosUsados: r.minutos_efectivamente_usados ?? null,
      minutosReservados: r.minutos_reservados_original ?? 0,
      cubiculoNumero: num,
      edificioCodigo: edificio,
      pisoNumero: cub?.pisos?.numero_piso ?? 0,
      horaInicio: horaIni,
      horaFin: horaFinTxt,
      cantidadPersonas: r.cantidad_personas_programadas ?? 2,
    };
  });

  return { total: count ?? 0, reservas: reservasFormateadas };
}

// ============================================================================
// ACCIÓN 9: GET /api/v1/reservas/{id}/detalle-devolucion (Pantalla 12)
// ============================================================================
export interface DetalleDevolucionResponse {
  reservaId: string;
  cubiculoPuerta: string;
  bloquePactado: string;
  horaCheckIn: string;
  horaLiberacion: string;
  tiempoUsado: string;
  cuotaDevuelta: string;
  // Valores numéricos (Supabase) para las barras y rótulos de la pantalla
  cubiculoNumero: string;
  estado: string;
  horaFin: string;
  minutosUsados: number;
  minutosDevueltos: number;
  minutosReservados: number;
  revisionMantenimiento?: {
    registrada: boolean;
    horario: string;
    sinCargo: boolean;
  };
}

export async function getDetalleDevolucion(reservaId: string): Promise<DetalleDevolucionResponse> {
  if (!UUID_REGEX.test(reservaId)) throw new ValidationError('reservaId inválido.');

  const { data: reserva, error } = await supabase
    .from('reservas')
    .select(`
      id,
      cubiculo_id,
      hora_inicio_programada,
      hora_fin_programada,
      hora_check_in_real,
      hora_liberacion_real,
      minutos_efectivamente_usados,
      minutos_reintegrados_cuota,
      minutos_reservados_original,
      estado,
      cubiculos (
        numero,
        codigo_puerta,
        mantenimiento_cubiculos (
          hora_inicio,
          hora_fin,
          es_sin_cargo
        )
      )
    `)
    .eq('id', reservaId)
    .single();

  if (error || !reserva) throw new NotFoundError('Reserva no encontrada.');

  const cub: any = reserva.cubiculos;
  const minsDevueltos = reserva.minutos_reintegrados_cuota ?? 0;
  const horas = Math.floor(minsDevueltos / 60);
  const mins = minsDevueltos % 60;
  const cuotaDevueltaTexto = horas > 0 ? `+${horas} h ${mins} min a tu favor` : `+${mins} min a tu favor`;

  // Primer mantenimiento posterior a la liberación (el más cercano en el tiempo)
  const mantenimientos: any[] = [...(cub?.mantenimiento_cubiculos ?? [])].sort(
    (a, b) => new Date(a.hora_inicio).getTime() - new Date(b.hora_inicio).getTime()
  );
  const mantPosterior = mantenimientos.find((m) => {
    return reserva.hora_liberacion_real && new Date(m.hora_inicio) >= new Date(reserva.hora_liberacion_real);
  });

  return {
    reservaId: reserva.id,
    cubiculoPuerta: cub?.codigo_puerta ?? '',
    bloquePactado: `${horaLima(reserva.hora_inicio_programada)} a ${horaLima(reserva.hora_fin_programada)}`,
    horaCheckIn: reserva.hora_check_in_real ? `${horaLima(reserva.hora_check_in_real)} (a tiempo)` : 'No registrado',
    horaLiberacion: reserva.hora_liberacion_real ? horaLima(reserva.hora_liberacion_real) : 'No liberada',
    tiempoUsado: `${reserva.minutos_efectivamente_usados ?? 0} min`,
    cuotaDevuelta: cuotaDevueltaTexto,
    cubiculoNumero: cub?.numero ?? '',
    estado: reserva.estado,
    horaFin: horaLima(reserva.hora_fin_programada),
    minutosUsados: reserva.minutos_efectivamente_usados ?? 0,
    minutosDevueltos: minsDevueltos,
    minutosReservados: reserva.minutos_reservados_original ?? 0,
    revisionMantenimiento: mantPosterior ? {
      registrada: true,
      horario: `${horaLima(mantPosterior.hora_inicio)} a ${horaLima(mantPosterior.hora_fin)}`,
      sinCargo: mantPosterior.es_sin_cargo ?? true,
    } : undefined,
  };
}
