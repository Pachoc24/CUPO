/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/workers.ts
 * ENTIDAD: Workers / Tareas Programadas en Background (Cron Jobs)
 * ACCIONES SEGÚN SPEC:
 *   1. JOB /cron/verificar-tolerancia-checkin (Cada 30-60 seg)
 *   2. JOB /cron/reinicio-cuotas-diarias (Todos los días a las 00:00:00)
 *   3. JOB /cron/reinicio-cuotas-semanales (Todos los lunes a las 00:00:00)
 *   4. JOB /cron/desbloqueo-sanciones-expiradas (Cada hora)
 * ============================================================================
 */

import { supabase, AppError, fechaHoyLima } from './client';

export interface ToleranciaCronResult {
  reservaAnuladaId: string;
  titularUsuarioId: string;
  faltasAcumuladas: number;
  usuarioBloqueado: boolean;
}

/**
 * ----------------------------------------------------------------------------
 * TRABAJO 1: JOB /cron/verificar-tolerancia-checkin
 * ----------------------------------------------------------------------------
 * Frecuencia: Cada 30 a 60 segundos.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE SUPABASE EDGE FUNCTION / PG_CRON EN EL SERVIDOR.
 *    Motivo: Es una tarea desatendida de misión crítica. Si un alumno cierra la
 *    aplicación móvil a las 15:02, a las 15:10:00 en punto el sistema DEBE
 *    anular la reserva, liberar el cubículo para otros alumnos, restituir las
 *    horas al saldo del alumno y asentar la falta disciplinaria en su historial.
 *    No puede jamás depender de la presencia del cliente.
 *
 * 2. Lógica ejecutada:
 *    Invoca la función de base de datos `fn_cron_anular_reservas_expiradas()`.
 */
export async function ejecutarVerificacionToleranciaCheckin(): Promise<{
  procesados: number;
  detalles: ToleranciaCronResult[];
}> {
  const { data, error } = await supabase.rpc('fn_cron_anular_reservas_expiradas');

  if (error) {
    throw new AppError('Error al ejecutar el worker de tolerancia de check-in.', 500, 'CRON_ERROR', error);
  }

  const filas = (data ?? []) as any[];

  return {
    procesados: filas.length,
    detalles: filas.map((f) => ({
      reservaAnuladaId: f.reserva_anulada_id,
      titularUsuarioId: f.titular_usuario_id,
      faltasAcumuladas: f.faltas_acumuladas,
      usuarioBloqueado: f.usuario_bloqueado,
    })),
  };
}

/**
 * ----------------------------------------------------------------------------
 * TRABAJO 2: JOB /cron/reinicio-cuotas-diarias
 * ----------------------------------------------------------------------------
 * Frecuencia: Todos los días a las 00:00:00 (Medianoche).
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o PG_CRON.
 *
 * 2. Lógica ejecutada:
 *    Reinicia `minutos_usados_hoy = 0` y actualiza `fecha_ultimo_reinicio_diario = CURRENT_DATE`.
 */
export async function ejecutarReinicioCuotasDiarias(): Promise<{ actualizados: number }> {
  const { data, error } = await supabase
    .from('cuotas_usuario')
    .update({
      minutos_usados_hoy: 0,
      fecha_ultimo_reinicio_diario: fechaHoyLima(),
    })
    .neq('minutos_usados_hoy', 0)
    .select('id');

  if (error) {
    throw new AppError('Error al reiniciar cuotas diarias.', 500, 'CRON_ERROR', error);
  }

  return { actualizados: data?.length ?? 0 };
}

/**
 * ----------------------------------------------------------------------------
 * TRABAJO 3: JOB /cron/reinicio-cuotas-semanales
 * ----------------------------------------------------------------------------
 * Frecuencia: Todos los lunes a las 00:00:00.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o PG_CRON.
 *
 * 2. Lógica ejecutada:
 *    Reinicia `minutos_usados_semana = 0` y actualiza `fecha_ultimo_reinicio_semanal = CURRENT_DATE`.
 */
export async function ejecutarReinicioCuotasSemanales(): Promise<{ actualizados: number }> {
  const { data, error } = await supabase
    .from('cuotas_usuario')
    .update({
      minutos_usados_semana: 0,
      fecha_ultimo_reinicio_semanal: fechaHoyLima(),
    })
    .neq('minutos_usados_semana', 0)
    .select('id');

  if (error) {
    throw new AppError('Error al reiniciar cuotas semanales.', 500, 'CRON_ERROR', error);
  }

  return { actualizados: data?.length ?? 0 };
}

/**
 * ----------------------------------------------------------------------------
 * TRABAJO 4: JOB /cron/desbloqueo-sanciones-expiradas
 * ----------------------------------------------------------------------------
 * Frecuencia: Cada hora.
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    REQUIERE EDGE FUNCTION o PG_CRON.
 *
 * 2. Lógica ejecutada:
 *    Busca usuarios en `BLOQUEADO_TEMPORAL` con `fin_bloqueo_sancion <= NOW()`,
 *    restaura su estado a `ACTIVO` y limpia el campo `fin_bloqueo_sancion`.
 */
export async function ejecutarDesbloqueoSancionesExpiradas(): Promise<{ desbloqueados: number }> {
  const ahora = new Date().toISOString();

  const { data, error } = await supabase
    .from('usuarios')
    .update({
      estado_sancion: 'ACTIVO',
      fin_bloqueo_sancion: null,
    })
    .eq('estado_sancion', 'BLOQUEADO_TEMPORAL')
    .lte('fin_bloqueo_sancion', ahora)
    .select('id');

  if (error) {
    throw new AppError('Error al procesar desbloqueo de sanciones expiradas.', 500, 'CRON_ERROR', error);
  }

  return { desbloqueados: data?.length ?? 0 };
}
