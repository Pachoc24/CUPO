export type ScreenId =
  | '01' // Búsqueda de zonas
  | '02' // Búsqueda de ambiente (CIA · Piso 2)
  | '03' // Integrantes y reserva
  | '04' // Reserva confirmada
  | '05' // Mi reserva (tolerancia 6:00 en cuenta regresiva)
  | '06' // Escanear QR (Check-in en puerta)
  | '07' // Llegada confirmada y código de grupo
  | '08' // En uso y liberar
  | '09' // Confirmar liberación
  | '10' // Espacio liberado
  | '11' // Mi uso y cuota
  | '12' // Detalle de devolución
  // Casos alternos:
  | '13' // Unirme a un grupo (ingresar código 4827)
  | '14' // ¡Te uniste al grupo!
  | '15' // Horas insuficientes
  | '16' // Espacio ya reservado
  | '17' // QR de otro ambiente (Cubículo 6 en vez de 4)
  | '18' // Reserva anulada (pasaron 10 min)
  | '19'; // Solo la responsable libera

export type TabId = 'buscar' | 'mis-reservas' | 'escanear' | 'mi-uso';

// El plano del piso (Pantalla 02) puede ofrecer cualquier cubículo C1..Cn, no solo el 4 y el 6.
export type CubicleNumber = string;
export type TimeBlock = string; // 'HH:MM a HH:MM' (el bloque arranca en el minuto actual, ver etiquetaBloque)
export type ToastTone = 'success' | 'info' | 'warning';
export type ReservationStatus = 'Confirmada' | 'En uso' | 'Liberada' | 'Anulada';
export type HelpTopicId = 'tolerancia' | 'cuota' | 'codigo_grupo' | 'faltas' | 'codigo_puerta';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface FlowState {
  selectedCubicle: CubicleNumber;
  /** IDs reales (Supabase) elegidos en Pantallas 01/02; null hasta que el usuario los elige. */
  selectedEdificioId: string | null;
  selectedPisoId: string | null;
  selectedCubiculoId: string | null;
  /** Reserva cuyo detalle de devolución se consulta en la Pantalla 12 (elegida en la 11). */
  detalleReservaId?: string | null;
  selectedBlock: TimeBlock;
  /** Fecha elegida (YYYY-MM-DD, hora de Lima): hoy o mañana. Si es undefined se usa hoy. */
  fecha?: string;
  personas: number;
  hasActiveReservation: boolean;
  isCheckedIn: boolean;
  isReleased: boolean;
  companionJoined: boolean;
  /** Reserva de grupo a la que el usuario se unió con el código de 4 dígitos (Pantallas 13 → 14), distinta de la suya. */
  grupoUnido?: {
    reservaId: string;
    codigo: string;
    cubiculoNumero: string;
    puerta: string;
    horaInicio: string;
    horaFin: string;
    integrantesActuales: number;
    aforoMaximo: number;
    horaUnion: string;
  } | null;
}

export interface ScreenProps {
  onNavigate: (screen: ScreenId) => void;
  onShowToast: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  onOpenProfile: () => void;
  onOpenHelp: (topic: HelpTopicId) => void;
  flowState: FlowState;
  onUpdateFlowState: (patch: Partial<FlowState>) => void;
  checkInSecondsLeft: number;
}
