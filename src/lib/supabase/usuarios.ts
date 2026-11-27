/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/usuarios.ts
 * ENTIDAD: Usuario y CuotaUsuario
 * ACCIONES SEGÚN SPEC:
 *   1. GET /api/v1/usuarios/me
 *   2. GET /api/v1/usuarios/me/sanciones
 *   3. GET /api/v1/usuarios/me/cuota
 * ============================================================================
 */

import { supabase, NotFoundError, AppError, getSessionUser, fechaHoyLima } from './client';

export interface PerfilUsuarioResponse {
  id: string;
  codigoPucp: string;
  correoPucp: string;
  nombres: string;
  apellidos: string;
  rol: 'ESTUDIANTE' | 'ADMIN';
  estadoSancion: 'ACTIVO' | 'BLOQUEADO_TEMPORAL';
  finBloqueoSancion: string | null;
  cicloAcademicoActual: string;
  horas_usadas_hoy_minutos: number;
  horas_restantes_hoy_minutos: number;
  cuotas: {
    maxHoyMinutos: number;
    maxSemanaMinutos: number;
    disponibleHoyMinutos: number;
    disponibleSemanaMinutos: number;
    usadoHoyMinutos: number;
    usadoSemanaMinutos: number;
    faltasCiclo: number;
  };
}

export type UsuarioPerfil = PerfilUsuarioResponse;

export interface SancionesResponse {
  faltasAcumuladas: number;
  maxFaltasPermitidas: number;
  estadoSancion: 'ACTIVO' | 'BLOQUEADO_TEMPORAL';
  finBloqueoSancion: string | null;
  inasistencias_ciclo: number;
  historial: {
    id: string;
    numeroFaltaEnCiclo: number;
    motivo: string;
    fechaHoraRegistro: string;
    aplicoBloqueo: boolean;
    reservaId: string;
  }[];
}

export type UsuarioSanciones = SancionesResponse;

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 1: GET /api/v1/usuarios/me
 * ----------------------------------------------------------------------------
 * Propósito: Obtener el perfil consolidado del usuario en sesión, su estado de
 *            sanción disciplinaria y su saldo disponible de cuota (hoy y semana).
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE. Las políticas RLS garantizan que el usuario
 *    autenticado solo puede consultar sus propios registros (auth.uid() = id).
 *
 * 2. Validación de inputs:
 *    Se valida que exista una sesión activa con JWT válido en Supabase Auth.
 *
 * 3. Manejo de errores esperados:
 *    - 401 Unauthorized: Si no existe sesión activa o token caducó.
 *    - 404 Not Found: Si el perfil del estudiante no ha sido inicializado en DB.
 *    - 500 Internal Error: Error imprevisto de consulta en Supabase.
 */
export async function getUsuarioMe(): Promise<PerfilUsuarioResponse> {
  // 1. Validación de sesión activa
  const user = await getSessionUser();

  // 2. Query con Supabase SDK (join de usuario y cuota del ciclo vigente)
  const { data: usuario, error: userError } = await supabase
    .from('usuarios')
    .select(`
      id,
      codigo_pucp,
      correo_pucp,
      nombres,
      apellidos,
      rol,
      estado_sancion,
      fin_bloqueo_sancion,
      ciclo_academico_actual,
      cuotas_usuario (
        ciclo_academico,
        cuota_diaria_max_minutos,
        cuota_semanal_max_minutos,
        minutos_usados_hoy,
        minutos_usados_semana,
        fecha_ultimo_reinicio_diario,
        fecha_ultimo_reinicio_semanal
      )
    `)
    .eq('id', user.id)
    .single();

  if (userError || !usuario) {
    throw new NotFoundError('No se encontró el registro institucional del usuario.');
  }

  // 3. Obtener el conteo de faltas en el ciclo vigente
  const { count: faltasCount, error: faltasError } = await supabase
    .from('faltas')
    .select('*', { count: 'exact', head: true })
    .eq('usuario_id', user.id)
    .eq('ciclo_academico', usuario.ciclo_academico_actual);

  if (faltasError) {
    throw new AppError('Error al sincronizar el historial de faltas.', 500, 'DATABASE_ERROR');
  }

  // 4. Formatear y calcular saldos en minutos
  // Cuota del ciclo vigente (puede haber una fila por ciclo)
  const cuotas = Array.isArray(usuario.cuotas_usuario) ? usuario.cuotas_usuario : [usuario.cuotas_usuario];
  const cuota = cuotas.find((c: any) => c?.ciclo_academico === usuario.ciclo_academico_actual) ?? cuotas[0];
  const maxHoy = cuota?.cuota_diaria_max_minutos ?? 1800;
  const maxSemana = cuota?.cuota_semanal_max_minutos ?? 1800;

  // Si el reinicio programado (cron) aún no corrió, el consumo de un día/semana anterior no cuenta para hoy
  const hoy = fechaHoyLima();
  const dow = (new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7; // lunes = 0
  const lunes = new Date(new Date(`${hoy}T00:00:00Z`).getTime() - dow * 86400000).toISOString().slice(0, 10);
  const usadoHoy = cuota && cuota.fecha_ultimo_reinicio_diario >= hoy ? cuota.minutos_usados_hoy : 0;
  const usadoSemana = cuota && cuota.fecha_ultimo_reinicio_semanal >= lunes ? cuota.minutos_usados_semana : 0;

  const horasRestantes = Math.max(0, maxHoy - usadoHoy);

  return {
    id: usuario.id,
    codigoPucp: usuario.codigo_pucp,
    correoPucp: usuario.correo_pucp,
    nombres: usuario.nombres,
    apellidos: usuario.apellidos,
    rol: usuario.rol,
    estadoSancion: usuario.estado_sancion,
    finBloqueoSancion: usuario.fin_bloqueo_sancion,
    cicloAcademicoActual: usuario.ciclo_academico_actual,
    horas_usadas_hoy_minutos: usadoHoy,
    horas_restantes_hoy_minutos: horasRestantes,
    cuotas: {
      maxHoyMinutos: maxHoy,
      maxSemanaMinutos: maxSemana,
      disponibleHoyMinutos: horasRestantes,
      disponibleSemanaMinutos: Math.max(0, maxSemana - usadoSemana),
      usadoHoyMinutos: usadoHoy,
      usadoSemanaMinutos: usadoSemana,
      faltasCiclo: faltasCount ?? 0,
    },
  };
}

/**
 * ----------------------------------------------------------------------------
 * ACCIÓN 2: GET /api/v1/usuarios/me/sanciones
 * ----------------------------------------------------------------------------
 * Propósito: Consultar el historial de inasistencias y faltas disciplinarias
 *            del ciclo académico vigente (Pantallas 11, 18).
 *
 * 1. ¿Necesita Edge Function o basta con el cliente?:
 *    BASTA CON EL CLIENTE. Lectura directa mediante SDK con filtro por usuario.
 *
 * 2. Validación de inputs:
 *    Autenticación activa del estudiante.
 *
 * 3. Manejo de errores:
 *    - 401 Unauthorized: Sin sesión.
 *    - 404 Not Found: Usuario inexistente.
 */
export async function getUsuarioSanciones(): Promise<SancionesResponse> {
  const user = await getSessionUser();

  // Obtener ciclo actual del usuario
  const { data: usuario, error: userError } = await supabase
    .from('usuarios')
    .select('id, estado_sancion, fin_bloqueo_sancion, ciclo_academico_actual')
    .eq('id', user.id)
    .single();

  if (userError || !usuario) {
    throw new NotFoundError('Usuario no encontrado.');
  }

  // Consultar historial de faltas del ciclo
  const { data: faltas, error: faltasError } = await supabase
    .from('faltas')
    .select('id, numero_falta_en_ciclo, motivo, fecha_hora_registro, aplico_bloqueo, reserva_id')
    .eq('usuario_id', user.id)
    .eq('ciclo_academico', usuario.ciclo_academico_actual)
    .order('fecha_hora_registro', { ascending: false });

  if (faltasError) {
    throw new AppError('Error al obtener faltas disciplinarias.', 500, 'DATABASE_ERROR');
  }

  return {
    faltasAcumuladas: faltas?.length ?? 0,
    maxFaltasPermitidas: 3,
    estadoSancion: usuario.estado_sancion,
    finBloqueoSancion: usuario.fin_bloqueo_sancion,
    inasistencias_ciclo: faltas?.length ?? 0,
    historial: (faltas ?? []).map((f) => ({
      id: f.id,
      numeroFaltaEnCiclo: f.numero_falta_en_ciclo,
      motivo: f.motivo,
      fechaHoraRegistro: f.fecha_hora_registro,
      aplicoBloqueo: f.aplico_bloqueo,
      reservaId: f.reserva_id,
    })),
  };
}
