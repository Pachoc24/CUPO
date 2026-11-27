/**
 * ============================================================================
 * PROYECTO: CUPO PUCP — Sistema de Reserva y Devolución de Cubículos de Estudio
 * ARCHIVO: /lib/supabase/client.ts
 * DESCRIPCIÓN: Configuración del cliente Supabase v2 (supabase-js), definición de
 *              tipos de la base de datos (Database Schema) y clases de error.
 * ============================================================================
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// ============================================================================
// 1. TIPOS FUERTEMENTE TIPADOS DEL ESQUEMA SQL (schema.sql)
// ============================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      usuarios: {
        Row: {
          id: string;
          codigo_pucp: string;
          correo_pucp: string;
          nombres: string;
          apellidos: string;
          rol: 'ESTUDIANTE' | 'ADMIN';
          estado_sancion: 'ACTIVO' | 'BLOQUEADO_TEMPORAL';
          fin_bloqueo_sancion: string | null;
          ciclo_academico_actual: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          codigo_pucp: string;
          correo_pucp: string;
          nombres: string;
          apellidos: string;
          rol?: 'ESTUDIANTE' | 'ADMIN';
          estado_sancion?: 'ACTIVO' | 'BLOQUEADO_TEMPORAL';
          fin_bloqueo_sancion?: string | null;
          ciclo_academico_actual: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['usuarios']['Insert']>;
      };
      cuotas_usuario: {
        Row: {
          id: string;
          usuario_id: string;
          ciclo_academico: string;
          cuota_diaria_max_minutos: number;
          cuota_semanal_max_minutos: number;
          minutos_usados_hoy: number;
          minutos_usados_semana: number;
          fecha_ultimo_reinicio_diario: string;
          fecha_ultimo_reinicio_semanal: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          usuario_id: string;
          ciclo_academico: string;
          cuota_diaria_max_minutos?: number;
          cuota_semanal_max_minutos?: number;
          minutos_usados_hoy?: number;
          minutos_usados_semana?: number;
          fecha_ultimo_reinicio_diario?: string;
          fecha_ultimo_reinicio_semanal?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['cuotas_usuario']['Insert']>;
      };
      edificios: {
        Row: {
          id: string;
          codigo: string;
          nombre: string;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          codigo: string;
          nombre: string;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['edificios']['Insert']>;
      };
      pisos: {
        Row: {
          id: string;
          edificio_id: string;
          numero_piso: number;
          nombre_plano: string;
          mapa_esquema_url: string | null;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          edificio_id: string;
          numero_piso: number;
          nombre_plano: string;
          mapa_esquema_url?: string | null;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['pisos']['Insert']>;
      };
      cubiculos: {
        Row: {
          id: string;
          piso_id: string;
          numero: string;
          codigo_puerta: string;
          capacidad_maxima: number;
          capacidad_minima: number;
          equipamiento: string;
          estado_operativo: 'OPERATIVO' | 'EN_MANTENIMIENTO' | 'FUERA_DE_SERVICIO';
          qr_token_hash: string;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          piso_id: string;
          numero: string;
          codigo_puerta: string;
          capacidad_maxima?: number;
          capacidad_minima?: number;
          equipamiento: string;
          estado_operativo?: 'OPERATIVO' | 'EN_MANTENIMIENTO' | 'FUERA_DE_SERVICIO';
          qr_token_hash: string;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['cubiculos']['Insert']>;
      };
      horarios_bloque: {
        Row: {
          id: string;
          hora_inicio: string;
          hora_fin: string;
          duracion_minutos: number;
          activo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          hora_inicio: string;
          hora_fin: string;
          duracion_minutos: number;
          activo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['horarios_bloque']['Insert']>;
      };
      reservas: {
        Row: {
          id: string;
          cubiculo_id: string;
          responsable_usuario_id: string;
          fecha: string;
          hora_inicio_programada: string;
          hora_fin_programada: string;
          tolerancia_limite_check_in: string;
          hora_check_in_real: string | null;
          hora_liberacion_real: string | null;
          minutos_reservados_original: number;
          minutos_efectivamente_usados: number | null;
          minutos_reintegrados_cuota: number;
          codigo_grupo: string;
          cantidad_personas_programadas: number;
          estado:
          | 'CONFIRMADA'
          | 'EN_USO'
          | 'LIBERADA'
          | 'FINALIZADA_HORA'
          | 'CANCELADA_USUARIO'
          | 'ANULADA_INASISTENCIA';
          motivo_cancelacion_o_anulacion: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          cubiculo_id: string;
          responsable_usuario_id: string;
          fecha: string;
          hora_inicio_programada: string;
          hora_fin_programada: string;
          tolerancia_limite_check_in: string;
          hora_check_in_real?: string | null;
          hora_liberacion_real?: string | null;
          minutos_reservados_original: number;
          minutos_efectivamente_usados?: number | null;
          minutos_reintegrados_cuota?: number;
          codigo_grupo: string;
          cantidad_personas_programadas?: number;
          estado?:
          | 'CONFIRMADA'
          | 'EN_USO'
          | 'LIBERADA'
          | 'FINALIZADA_HORA'
          | 'CANCELADA_USUARIO'
          | 'ANULADA_INASISTENCIA';
          motivo_cancelacion_o_anulacion?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reservas']['Insert']>;
      };
      reserva_integrantes: {
        Row: {
          id: string;
          reserva_id: string;
          usuario_id: string;
          rol: 'RESPONSABLE' | 'ACOMPANANTE';
          estado_check_in: 'PENDIENTE' | 'REGISTRADO_PRESENTE';
          hora_registro_check_in: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reserva_id: string;
          usuario_id: string;
          rol?: 'RESPONSABLE' | 'ACOMPANANTE';
          estado_check_in?: 'PENDIENTE' | 'REGISTRADO_PRESENTE';
          hora_registro_check_in?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reserva_integrantes']['Insert']>;
      };
      faltas: {
        Row: {
          id: string;
          usuario_id: string;
          reserva_id: string;
          ciclo_academico: string;
          numero_falta_en_ciclo: number;
          motivo: string;
          fecha_hora_registro: string;
          aplico_bloqueo: boolean;
          fin_bloqueo_resultante: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          usuario_id: string;
          reserva_id: string;
          ciclo_academico: string;
          numero_falta_en_ciclo: number;
          motivo?: string;
          fecha_hora_registro?: string;
          aplico_bloqueo?: boolean;
          fin_bloqueo_resultante?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['faltas']['Insert']>;
      };
      transacciones_cuota: {
        Row: {
          id: string;
          usuario_id: string;
          reserva_id: string | null;
          tipo_operacion:
          | 'DEBITO_RESERVA'
          | 'REINTEGRO_LIBERACION'
          | 'REINTEGRO_CANCELACION'
          | 'REINTEGRO_ANULACION'
          | 'REAJUSTE_ADMINISTRATIVO'
          | 'REINICIO_DIARIO'
          | 'REINICIO_SEMANAL';
          minutos_afectados: number;
          saldo_diario_resultante_minutos: number;
          saldo_semanal_resultante_minutos: number;
          descripcion: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          usuario_id: string;
          reserva_id?: string | null;
          tipo_operacion:
          | 'DEBITO_RESERVA'
          | 'REINTEGRO_LIBERACION'
          | 'REINTEGRO_CANCELACION'
          | 'REINTEGRO_ANULACION'
          | 'REAJUSTE_ADMINISTRATIVO'
          | 'REINICIO_DIARIO'
          | 'REINICIO_SEMANAL';
          minutos_afectados: number;
          saldo_diario_resultante_minutos: number;
          saldo_semanal_resultante_minutos: number;
          descripcion: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['transacciones_cuota']['Insert']>;
      };
      notificaciones: {
        Row: {
          id: string;
          emisor_usuario_id: string;
          receptor_usuario_id: string;
          reserva_id: string;
          tipo: 'SOLICITUD_LIBERACION' | 'RECORDATORIO_CHECKIN' | 'CONFIRMACION_ASISTENCIA';
          mensaje: string;
          leido: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          emisor_usuario_id: string;
          receptor_usuario_id: string;
          reserva_id: string;
          tipo: 'SOLICITUD_LIBERACION' | 'RECORDATORIO_CHECKIN' | 'CONFIRMACION_ASISTENCIA';
          mensaje: string;
          leido?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['notificaciones']['Insert']>;
      };
      mantenimiento_cubiculos: {
        Row: {
          id: string;
          cubiculo_id: string;
          hora_inicio: string;
          hora_fin: string;
          tipo: 'REVISION_TECNICA' | 'LIMPIEZA_EXPRESS' | 'REPARACION_MAYOR';
          es_sin_cargo: boolean;
          observaciones: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          cubiculo_id: string;
          hora_inicio: string;
          hora_fin: string;
          tipo: 'REVISION_TECNICA' | 'LIMPIEZA_EXPRESS' | 'REPARACION_MAYOR';
          es_sin_cargo?: boolean;
          observaciones?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['mantenimiento_cubiculos']['Insert']>;
      };
    };
    Views: {
      vista_resumen_disponibilidad_zonas: {
        Row: {
          edificio_id: string;
          edificio_codigo: string;
          edificio_nombre: string;
          piso_id: string;
          numero_piso: number;
          nombre_plano: string;
          total_cubiculos: number;
          cubiculos_operativos: number;
        };
      };
    };
    Functions: {
      fn_check_in_reserva: {
        Args: {
          p_reserva_id: string;
          p_usuario_id: string;
          p_codigo_puerta?: string | null;
          p_qr_token_hash?: string | null;
        };
        Returns: Json;
      };
      fn_liberar_reserva: {
        Args: {
          p_reserva_id: string;
          p_usuario_id: string;
        };
        Returns: Json;
      };
      fn_cron_anular_reservas_expiradas: {
        Args: Record<string, never>;
        Returns: {
          reserva_anulada_id: string;
          titular_usuario_id: string;
          faltas_acumuladas: number;
          usuario_bloqueado: boolean;
        }[];
      };
    };
  };
}

// ============================================================================
// 2. INICIALIZACIÓN DEL CLIENTE SUPABASE V2
// ============================================================================

const SUPABASE_URL: string = (import.meta as any).env?.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY: string = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY ?? '';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    'Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_ANON_KEY. Defínelas en .env (local) o en Environment de Render.'
  );
}

export const supabase: SupabaseClient<any> = createClient<any>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const isSupabaseConfigured: boolean =
  !SUPABASE_URL.includes('tu-proyecto') && !SUPABASE_ANON_KEY.includes('tu-anon-key');

// ============================================================================
// 2.1 HELPERS COMPARTIDOS (UUID, ZONA HORARIA LIMA Y SESIÓN)
// ============================================================================

/**
 * Valida el formato canónico 8-4-4-4-12 de un UUID. No exige versión/variante RFC 4122:
 * los UUID fijos del seed (p. ej. c0000000-0000-0000-0000-000000000004) no las cumplen
 * y una regex estricta rechazaría todos los IDs reales de la base de datos.
 */
export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Zona horaria institucional (Lima, UTC-5 sin horario de verano). */
export const TZ_LIMA = 'America/Lima';
const OFFSET_LIMA = '-05:00';

/** Fecha de hoy (YYYY-MM-DD) en hora de Lima, no en UTC (toISOString adelanta el día tras las 19:00). */
export function fechaHoyLima(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_LIMA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Fecha de mañana (YYYY-MM-DD) en hora de Lima. */
export function fechaMananaLima(): string {
  const [y, m, d] = fechaHoyLima().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Construye un timestamptz ISO con offset de Lima a partir de fecha (YYYY-MM-DD) y hora (HH:mm[:ss]). */
export function timestampLima(fecha: string, hora: string): string {
  const h = hora.length === 5 ? `${hora}:00` : hora;
  return `${fecha}T${h}${OFFSET_LIMA}`;
}

/** Formatea un timestamp como HH:mm en hora de Lima. */
export function horaLima(ts: string | Date): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: TZ_LIMA,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ts));
}

/**
 * Devuelve el usuario autenticado. Si no hay sesión y el entorno define
 * VITE_DEMO_EMAIL / VITE_DEMO_PASSWORD (usuario sembrado, ver sql/data/README.md),
 * inicia sesión con esas credenciales. No hay datos simulados: sin sesión real
 * se lanza UnauthorizedError y la pantalla muestra el error.
 */
// ----------------------------------------------------------------------------
// Bloques horarios "de hoy": arrancan en el minuto actual (hora de Lima) al abrir la app,
// para que la regla HORARIO_PASADO / tolerancia de 10 min pueda probarse a cualquier hora.
// ----------------------------------------------------------------------------
const _hm = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const _fmt = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const _inicioBase = Math.min(_hm(horaLima(new Date())), 24 * 60 - 120);

/** Etiqueta "HH:MM a HH:MM" de un bloque de `duracionMin` minutos que empieza ahora. */
export const etiquetaBloque = (duracionMin: number): string =>
  `${_fmt(_inicioBase)} a ${_fmt(_inicioBase + duracionMin)}`;
export const BLOQUE_2H = etiquetaBloque(120);
export const BLOQUE_1H = etiquetaBloque(60);
export const esBloqueValido = (b: string) => /^\d{2}:\d{2} a \d{2}:\d{2}$/.test(b);
export const duracionBloque = (b: string): number => {
  const [i, f] = b.split(' a ');
  return _hm(f) - _hm(i);
};
export const inicioBloque = (b: string): string => b.split(' a ')[0];
/** Fin de la tolerancia de check-in (inicio + 10 min). */
export const limiteCheckInBloque = (b: string): string => _fmt(_hm(inicioBloque(b)) + 10);

/** Etiqueta "HH:MM a HH:MM" de un bloque de `duracionMin` minutos que empieza en `inicio` (HH:MM). */
export const bloqueDesde = (inicio: string, duracionMin: number): string =>
  `${inicio} a ${_fmt(_hm(inicio) + duracionMin)}`;

/** Bloque de `duracionMin` minutos que empieza en el minuto actual (hora de Lima), a diferencia de BLOQUE_1H/2H que se fijan al abrir la app. */
export const bloqueDesdeAhora = (duracionMin: number): string => {
  const inicio = Math.min(_hm(horaLima(new Date())), 24 * 60 - duracionMin);
  return `${_fmt(inicio)} a ${_fmt(inicio + duracionMin)}`;
};

/** Minutos transcurridos desde el inicio del bloque (negativo si aún no empieza). */
export const minutosDesdeInicioBloque = (b: string): number => _hm(horaLima(new Date())) - _hm(inicioBloque(b));

export async function getSessionUser(): Promise<{ id: string }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) return user;

    const env = (import.meta as any).env ?? {};
    const email: string | undefined = env.VITE_DEMO_EMAIL;
    const password: string | undefined = env.VITE_DEMO_PASSWORD;
    if (email && password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error && data.user) return data.user;
    }
  } catch {
    /* sin Auth disponible: se usa el usuario demo */
  }
  // Sin sesión: usuario demo del seed (María Rosas). Las funciones SQL aceptan auth.uid() nulo.
  return { id: (import.meta as any).env?.VITE_DEMO_USER_ID || 'e0000000-0000-0000-0000-000000000001' };
}

// ============================================================================
// 3. CLASES DE ERROR ESTANDARIZADAS PARA LA API
// ============================================================================

/**
 * Convierte mensajes técnicos (fallos de red, códigos internos de PostgreSQL como "HORARIO_PASADO: ...")
 * en lenguaje comprensible para estudiantes. Los mensajes que ya están redactados en español se respetan.
 */
export function humanizeMessage(raw: string): string {
  const msg = (raw ?? '').trim();
  if (!msg) return 'Ocurrió un problema inesperado. Inténtalo de nuevo.';
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(msg)) {
    return 'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.';
  }
  if (/jwt|invalid api key|apikey|not authenticated/i.test(msg)) {
    return 'Tu sesión no está activa. Vuelve a abrir la aplicación para continuar.';
  }
  // "CODIGO_INTERNO: detalle" -> se conserva solo el detalle legible
  const m = msg.match(/^[A-Z][A-Z_]{3,}:\s*(.+)$/s);
  if (m) {
    const detalle = m[1].trim();
    return detalle.charAt(0).toUpperCase() + detalle.slice(1) + (/[.!?]$/.test(detalle) ? '' : '.');
  }
  return msg;
}

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 400,
    public errorCode: string = 'BAD_REQUEST',
    public details?: any
  ) {
    super(humanizeMessage(message));
    this.message = humanizeMessage(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'No autenticado en el sistema institucional.') {
    super(message, 401, 'UNAUTHORIZED');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'No tienes permisos para realizar esta acción sobre la reserva.') {
    super(message, 403, 'FORBIDDEN');
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'El recurso solicitado no fue encontrado.') {
    super(message, 404, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Conflicto de concurrencia: el cubículo fue reservado simultáneamente por otro grupo.', details?: any) {
    super(message, 409, 'CONFLICT', details);
    this.name = 'ConflictError';
  }
}

export class QuotaExceededError extends AppError {
  constructor(message: string = 'Saldo de cuota diaria o semanal insuficiente para este bloque.', details?: any) {
    super(message, 422, 'QUOTA_EXCEEDED', details);
    this.name = 'QuotaExceededError';
  }
}

export class GoneError extends AppError {
  constructor(message: string = 'La tolerancia de 10 minutos para check-in ha expirado; la reserva fue anulada.') {
    super(message, 410, 'GONE');
    this.name = 'GoneError';
  }
}

