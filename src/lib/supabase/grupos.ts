/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/grupos.ts
 * ENTIDAD: ReservaIntegrante (Grupos Colaborativos con Código Compartido)
 * ACCIONES SEGÚN SPEC:
 *   1. POST /api/v1/grupos/unirme (Screen 13 -> 14)
 * ============================================================================
 */

import {
  supabase,
  ValidationError,
  NotFoundError,
  ConflictError,
  AppError,
  getSessionUser,
} from './client';

export interface UnirmeAGrupoResponse {
  reservaId: string;
  cubiculoNumero: string;
  puerta: string;
  edificioNombre: string;
  pisoNombre: string;
  horaInicio: string;
  horaFin: string;
  /** RESPONSABLE cuando quien ingresa el código es la titular de esa misma reserva. */
  rol: 'ACOMPANANTE' | 'RESPONSABLE';
  cuotaPersonalDescontada: 0;
  integrantesActuales: number;
  aforoMaximo: number;
  mensaje: string;
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN: POST /api/v1/grupos/unirme (Pantalla 13 -> 14)
 * ----------------------------------------------------------------------------
 * Propósito: Flujo para los estudiantes acompañantes que llegan al cubículo y
 *            registran su presencia mediante el PIN de 4 dígitos proporcionado
 *            por la responsable (ej. '4827').
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o RPC ALMACENADA CON BLOQUEO TRANSACCIONAL.
 *    Motivo: Para evitar condiciones de carrera donde múltiples acompañantes
 *    ingresen el código casi en paralelo y superen el aforo máximo de 4 alumnos
 *    (HTTP 409 Conflict), la comprobación del conteo de integrantes y el INSERT
 *    en `reserva_integrantes` deben ser atómicos.
 *
 * 2. Validación de inputs previa:
 *    - `codigoGrupo`: Debe ser exactamente una cadena numérica de 4 dígitos (^[0-9]{4}$).
 *    - Sesión activa en Supabase Auth.
 *
 * 3. Manejo de errores esperados:
 *    - 400 Bad Request: Código no tiene 4 dígitos.
 *    - 401 Unauthorized: Alumno no autenticado.
 *    - 404 Not Found: Código no coincide con ninguna reserva activa en uso.
 *    - 409 Conflict: El cubículo ya alcanzó el aforo máximo de 4 integrantes.
 */
export async function unirmeAGrupo(codigoGrupo: string): Promise<UnirmeAGrupoResponse> {
  const pinLimpio = codigoGrupo?.trim();

  // 1. Validación de formato de 4 dígitos
  if (!pinLimpio || !/^[0-9]{4}$/.test(pinLimpio)) {
    throw new ValidationError('El código de grupo debe tener exactamente 4 dígitos numéricos.');
  }

  // 2. Validación de autenticación
  const user = await getSessionUser();

  // 3. Invocación de la función RPC transaccional que valida aforo y agrega al acompañante
  const { data, error } = await supabase.rpc('fn_unirme_a_grupo' as any, {
    p_codigo_grupo: pinLimpio,
    p_usuario_id: user.id,
  });

  if (error) {
    // Solo si la función RPC no está instalada (PGRST202 / 42883) se usa la lógica equivalente vía SDK.
    // Un error de negocio (código inexistente, aforo) nunca debe caer en este camino.
    if (error.code === 'PGRST202' || error.code === '42883') {
      return await unirmeAGrupoFallback(pinLimpio, user.id);
    }

    if (error.code === '404' || error.message?.includes('NO_ENCONTRADA')) {
      throw new NotFoundError('No reconocimos ese código. Pídele de nuevo el código a la responsable del grupo.');
    }
    if (error.code === '409' || error.message?.includes('AFORO_MAXIMO')) {
      throw new ConflictError('El cubículo ya alcanzó el aforo máximo permitido de 4 integrantes.');
    }
    throw new AppError(error.message || 'No pudimos unirte al grupo. Inténtalo de nuevo.', 400, 'ERROR_UNIRME_GRUPO');
  }

  return data as UnirmeAGrupoResponse;
}

/** Avance de asistencia de un grupo (para la Pantalla 14 y para refrescarlo sin depender de la reserva propia). */
export async function getEstadoGrupo(
  reservaId: string
): Promise<{ integrantesRegistrados: number; totalProgramados: number }> {
  const { data, error } = await supabase
    .from('reservas')
    .select('cantidad_personas_programadas, reserva_integrantes ( estado_check_in )')
    .eq('id', reservaId)
    .single();

  if (error || !data) {
    throw new NotFoundError('No pudimos cargar el estado de tu grupo.');
  }

  const integrantes: any[] = (data as any).reserva_integrantes ?? [];
  return {
    integrantesRegistrados: integrantes.filter((i) => i.estado_check_in === 'REGISTRADO_PRESENTE').length,
    totalProgramados: (data as any).cantidad_personas_programadas,
  };
}

/**
 * Lógica de fallback para unirse al grupo si la función RPC aún no está creada en DB.
 */
async function unirmeAGrupoFallback(codigoGrupo: string, usuarioId: string): Promise<UnirmeAGrupoResponse> {
  // 1. Buscar reserva activa con ese código
  const { data: reserva, error: resError } = await supabase
    .from('reservas')
    .select(`
      id,
      responsable_usuario_id,
      hora_inicio_programada,
      hora_fin_programada,
      estado,
      cubiculos (
        numero,
        codigo_puerta,
        pisos (
          nombre_plano,
          edificios (nombre)
        )
      ),
      reserva_integrantes (
        id,
        usuario_id,
        estado_check_in
      )
    `)
    .eq('codigo_grupo', codigoGrupo)
    .in('estado', ['CONFIRMADA', 'EN_USO'])
    .single();

  if (resError || !reserva) {
    throw new NotFoundError('No reconocimos ese código. Pídele de nuevo el código a la responsable del grupo.');
  }

  // 2. Comprobar aforo máximo (máximo 4 personas)
  const integrantesActuales = reserva.reserva_integrantes ?? [];
  const yaRegistrado = integrantesActuales.some((i) => i.usuario_id === usuarioId);

  if (!yaRegistrado && integrantesActuales.length >= 4) {
    throw new ConflictError('El cubículo ya alcanzó el aforo máximo permitido de 4 personas.');
  }

  // 3. Si no estaba registrado, insertarlo como acompañante
  if (!yaRegistrado) {
    const { error: insertError } = await supabase.from('reserva_integrantes').insert({
      reserva_id: reserva.id,
      usuario_id: usuarioId,
      rol: 'ACOMPANANTE',
      estado_check_in: 'REGISTRADO_PRESENTE',
      hora_registro_check_in: new Date().toISOString(),
    });

    if (insertError) {
      throw new AppError('Error al registrar tu asistencia en el grupo.', 500, 'DATABASE_ERROR');
    }

    // 4. Crear notificación interna para la responsable informando que un compañero se unió
    await supabase.from('notificaciones').insert({
      emisor_usuario_id: usuarioId,
      receptor_usuario_id: reserva.responsable_usuario_id,
      reserva_id: reserva.id,
      tipo: 'CONFIRMACION_ASISTENCIA',
      mensaje: 'Un integrante se unió a tu reserva con el código de grupo.',
      leido: false,
    });
  }

  const cub: any = reserva.cubiculos;

  return {
    reservaId: reserva.id,
    cubiculoNumero: cub?.numero ?? '',
    puerta: cub?.codigo_puerta ?? '',
    edificioNombre: cub?.pisos?.edificios?.nombre ?? '',
    pisoNombre: cub?.pisos?.nombre_plano ?? '',
    horaInicio: reserva.hora_inicio_programada,
    horaFin: reserva.hora_fin_programada,
    rol: reserva.responsable_usuario_id === usuarioId ? 'RESPONSABLE' : 'ACOMPANANTE',
    cuotaPersonalDescontada: 0,
    integrantesActuales: yaRegistrado ? integrantesActuales.length : integrantesActuales.length + 1,
    aforoMaximo: 4,
    mensaje: '¡Te uniste al grupo! Tu cuota personal está protegida (no se descuentan horas).',
  };
}
