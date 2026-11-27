/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/notificaciones.ts
 * ENTIDAD: Notificacion (Alertas y Comunicación entre Estudiantes)
 * ACCIONES SEGÚN SPEC:
 *   1. POST /api/v1/reservas/{id}/notificar-responsable (Screen 19)
 *   2. GET /api/v1/notificaciones (Buzón de notificaciones del estudiante)
 *   3. PATCH /api/v1/notificaciones/{id}/leer (Marcar como leída)
 * ============================================================================
 */

import {
  supabase,
  ValidationError,
  NotFoundError,
  AppError,
  UUID_REGEX,
  getSessionUser,
} from './client';

export interface NotificarResponsablePayload {
  reservaId: string;
  tipo?: 'SOLICITUD_LIBERACION' | 'RECORDATORIO_CHECKIN' | 'CONFIRMACION_ASISTENCIA';
  mensaje?: string;
}

export interface NotificarResponsableResponse {
  exito: boolean;
  mensaje: string;
  timestamp: string;
}

export interface NotificacionItem {
  id: string;
  tipo: 'SOLICITUD_LIBERACION' | 'RECORDATORIO_CHECKIN' | 'CONFIRMACION_ASISTENCIA';
  mensaje: string;
  leido: boolean;
  fecha: string;
  emisorNombre: string;
  reservaId: string;
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 1: POST /api/v1/reservas/{id}/notificar-responsable (Pantalla 19)
 * ----------------------------------------------------------------------------
 * Propósito: Cuando un estudiante acompañante no tiene potestad para liberar el
 *            cubículo, despacha una solicitud asíncrona a la titular recordándole
 *            que libere el espacio para que recupere sus horas no utilizadas.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE. Las políticas RLS permiten insertar notificaciones
 *    siempre que el emisor sea el usuario autenticado (`auth.uid() = emisor_usuario_id`).
 *
 * 2. Validación de inputs previa:
 *    - `reservaId`: Formato UUID válido.
 *    - Sesión activa en Supabase Auth.
 *
 * 3. Manejo de errores esperados:
 *    - 400 Bad Request: ID inválido.
 *    - 401 Unauthorized: No autenticado.
 *    - 404 Not Found: Reserva inexistente.
 */
export async function notificarResponsable(
  payload: NotificarResponsablePayload
): Promise<NotificarResponsableResponse> {
  if (!UUID_REGEX.test(payload.reservaId)) {
    throw new ValidationError('reservaId debe ser un UUID válido.');
  }

  const user = await getSessionUser();

  // 1. Obtener la reserva para conocer al titular responsable
  const { data: reserva, error: resError } = await supabase
    .from('reservas')
    .select('id, responsable_usuario_id, estado')
    .eq('id', payload.reservaId)
    .single();

  if (resError || !reserva) {
    throw new NotFoundError('No se encontró la reserva indicada.');
  }

  const tipo = payload.tipo || 'SOLICITUD_LIBERACION';
  const mensaje = payload.mensaje || 'Un integrante del grupo solicita liberar el cubículo para aprovechar el reintegro de cuota.';
  const ahora = new Date().toISOString();

  // 2. Insertar notificación en la base de datos
  const { error: insertError } = await supabase.from('notificaciones').insert({
    emisor_usuario_id: user.id,
    receptor_usuario_id: reserva.responsable_usuario_id,
    reserva_id: reserva.id,
    tipo,
    mensaje,
    leido: false,
  });

  if (insertError) {
    throw new AppError('Error al despachar el aviso a la responsable.', 500, 'DATABASE_ERROR');
  }

  return {
    exito: true,
    mensaje: 'Aviso enviado a la responsable con éxito.',
    timestamp: ahora,
  };
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 2: GET /api/v1/notificaciones
 * ----------------------------------------------------------------------------
 * Propósito: Listar el buzón de notificaciones del estudiante en sesión.
 */
export async function getNotificacionesUsuario(): Promise<NotificacionItem[]> {
  const user = await getSessionUser();

  const { data, error } = await supabase
    .from('notificaciones')
    .select(`
      id,
      tipo,
      mensaje,
      leido,
      created_at,
      reserva_id,
      usuarios!notificaciones_emisor_usuario_id_fkey (
        nombres,
        apellidos
      )
    `)
    .eq('receptor_usuario_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    throw new AppError('Error al obtener las notificaciones.', 500, 'DATABASE_ERROR');
  }

  return (data ?? []).map((n: any) => ({
    id: n.id,
    tipo: n.tipo,
    mensaje: n.mensaje,
    leido: n.leido,
    fecha: n.created_at,
    emisorNombre: n.usuarios ? `${n.usuarios.nombres} ${n.usuarios.apellidos}` : 'Compañero de grupo',
    reservaId: n.reserva_id,
  }));
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 3: PATCH /api/v1/notificaciones/{id}/leer
 * ----------------------------------------------------------------------------
 * Propósito: Marcar como leída una notificación recibida.
 */
export async function marcarNotificacionLeida(notificacionId: string): Promise<boolean> {
  if (!UUID_REGEX.test(notificacionId)) throw new ValidationError('ID de notificación inválido.');

  const user = await getSessionUser();

  const { error } = await supabase
    .from('notificaciones')
    .update({ leido: true })
    .eq('id', notificacionId)
    .eq('receptor_usuario_id', user.id);

  if (error) throw new AppError('Error al actualizar notificación.', 500, 'DATABASE_ERROR');
  return true;
}
