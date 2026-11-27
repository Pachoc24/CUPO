import React, { useState, useRef, useEffect } from 'react';
import { FlowState, HelpTopicId, ScreenId, ToastAction, ToastTone } from './types';
import { BottomNavigation } from './components/BottomNavigation';
import { ProfileSheet } from './components/ProfileSheet';
import { FaqBottomSheet, HelpBottomSheet } from './components/HelpSheets';
import { AppIcon } from './components/DesignSystem';
import { ejecutarVerificacionToleranciaCheckin, getReservaActiva, horaLima, BLOQUE_2H } from './lib/supabase';

// Screens
import { Screen01_BusquedaZonas } from './screens/Screen01_BusquedaZonas';
import { Screen02_BusquedaAmbiente } from './screens/Screen02_BusquedaAmbiente';
import { Screen03_IntegrantesReserva } from './screens/Screen03_IntegrantesReserva';
import { Screen04_ReservaConfirmada } from './screens/Screen04_ReservaConfirmada';
import { Screen05_MiReserva } from './screens/Screen05_MiReserva';
import { Screen06_EscanearQR } from './screens/Screen06_EscanearQR';
import { Screen07_LlegadaConfirmada } from './screens/Screen07_LlegadaConfirmada';
import { Screen08_EnUsoYLiberar } from './screens/Screen08_EnUsoYLiberar';
import { Screen09_ConfirmarLiberacion } from './screens/Screen09_ConfirmarLiberacion';
import { Screen10_EspacioLiberado } from './screens/Screen10_EspacioLiberado';
import { Screen11_MiUsoYCuota } from './screens/Screen11_MiUsoYCuota';
import { Screen12_DetalleDevolucion } from './screens/Screen12_DetalleDevolucion';
import { Screen13_UnirmeAGrupo } from './screens/Screen13_UnirmeAGrupo';
import { Screen14_TeUnisteAlGrupo } from './screens/Screen14_TeUnisteAlGrupo';
import { Screen15_HorasInsuficientes } from './screens/Screen15_HorasInsuficientes';
import { Screen16_EspacioYaReservado } from './screens/Screen16_EspacioYaReservado';
import { Screen17_QROtroAmbiente } from './screens/Screen17_QROtroAmbiente';
import { Screen18_ReservaAnulada } from './screens/Screen18_ReservaAnulada';
import { Screen19_SoloResponsableLibera } from './screens/Screen19_SoloResponsableLibera';

interface ScreenMeta {
  id: ScreenId;
  label: string;
  tag: string;
  routeHint: string;
  isAlt?: boolean;
}

// Ventana máxima de tolerancia: 10 min (BR-02). El valor mostrado se calcula con la tolerancia real de la reserva.
const INITIAL_COUNTDOWN_SECONDS = 600; // 10:00

const SCREENS_METADATA: ScreenMeta[] = [
  { id: '01', label: '01 Zonas', tag: 'Etapa 1', routeHint: 'Inicio → 02' },
  { id: '02', label: '02 Cubículos', tag: 'Etapa 2', routeHint: '01 → 03' },
  { id: '03', label: '03 Integrantes', tag: 'Etapa 3', routeHint: '02 → 04 · 15 · 16' },
  { id: '04', label: '04 Reserva lista', tag: 'Etapa 3', routeHint: '03 → 05 · 01' },
  { id: '05', label: '05 Mi reserva', tag: 'Etapa 4', routeHint: '04 → 06 · 18' },
  { id: '06', label: '06 Check-in QR', tag: 'Etapa 4', routeHint: '05 → 07 · 17 · 18' },
  { id: '07', label: '07 Código grupo', tag: 'Etapa 4', routeHint: '06 → 08 · 13' },
  { id: '08', label: '08 En uso', tag: 'Etapa 5', routeHint: '07 → 09 · 19' },
  { id: '09', label: '09 Liberar', tag: 'Etapa 5', routeHint: '08 → 10 · 08' },
  { id: '10', label: '10 Liberado', tag: 'Etapa 5', routeHint: '09 → 11 · 01' },
  { id: '11', label: '11 Mi uso y cuota', tag: 'Etapa 6', routeHint: '10 → 12 · 01' },
  { id: '12', label: '12 Devolución', tag: 'Etapa 6', routeHint: '11 → 11 · 01' },
  { id: '13', label: '13 Unirme', tag: 'Alterno', routeHint: '07 → 14 · 06', isAlt: true },
  { id: '14', label: '14 Te uniste', tag: 'Alterno', routeHint: '13 → 08', isAlt: true },
  { id: '15', label: '15 Sin cuota', tag: 'Alterno', routeHint: '03 → 04 · 01 · 03', isAlt: true },
  { id: '16', label: '16 Ya reservado', tag: 'Alterno', routeHint: '03 → 02 · 01', isAlt: true },
  { id: '17', label: '17 QR otro cubículo', tag: 'Alterno', routeHint: '06 → 06 · 07', isAlt: true },
  { id: '18', label: '18 Anulada', tag: 'Alterno', routeHint: '05/06 → 01 · 05', isAlt: true },
  { id: '19', label: '19 Solo responsable', tag: 'Alterno', routeHint: '08 → 08', isAlt: true },
];

const INITIAL_FLOW_STATE: FlowState = {
  selectedCubicle: '4',
  selectedEdificioId: null,
  selectedPisoId: null,
  selectedCubiculoId: null,
  selectedBlock: BLOQUE_2H,
  personas: 3,
  // Se sincroniza con la reserva real de Supabase al montar la app (ver efecto de arranque)
  hasActiveReservation: false,
  isCheckedIn: false,
  isReleased: false,
  companionJoined: false,
};

interface ToastState {
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

const TOAST_STYLES: Record<ToastTone, { border: string; icon: string; iconColor: string; bg: string }> = {
  success: {
    border: 'border-[#0C6B40]',
    icon: 'check_circle',
    iconColor: 'text-[#0C6B40]',
    bg: 'bg-white',
  },
  info: {
    border: 'border-[#1557A0]',
    icon: 'info',
    iconColor: 'text-[#1557A0]',
    bg: 'bg-[#E8F2FF]',
  },
  warning: {
    border: 'border-[#92400E]',
    icon: 'warning',
    iconColor: 'text-[#92400E]',
    bg: 'bg-white',
  },
};

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('01');
  const [visitedScreens, setVisitedScreens] = useState<ScreenId[]>(['01']);
  const [flowState, setFlowState] = useState<FlowState>(INITIAL_FLOW_STATE);
  const [checkInSecondsLeft, setCheckInSecondsLeft] = useState<number>(INITIAL_COUNTDOWN_SECONDS);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [showQuickNav, setShowQuickNav] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [activeHelpTopic, setActiveHelpTopic] = useState<HelpTopicId | null>(null);
  const [showFaq, setShowFaq] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Contadores para detectar si un botón ya mostró su propio mensaje durante el clic
  const toastSeqRef = useRef(0);
  const clickSeqRef = useRef(0);

  const showToast = (message: string, tone: ToastTone = 'info', action?: ToastAction) => {
    toastSeqRef.current += 1;
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ message, tone, action });
    toastTimerRef.current = setTimeout(
      () => {
        setToast(null);
      },
      action ? 5000 : 2600
    );
  };

  // Respaldo global: todo botón de la app móvil muestra un mensaje al presionarse. Si el botón ya mostró
  // uno propio durante el clic, no se agrega otro; los mensajes posteriores (p. ej. tras guardar en Supabase)
  // reemplazan a este.
  const handleAppClickCapture = () => {
    clickSeqRef.current = toastSeqRef.current;
  };
  const handleAppClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || btn.closest('[role="status"]')) return;
    if (toastSeqRef.current !== clickSeqRef.current) return;
    const label = (btn.getAttribute('aria-label') || btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (!label) return;
    showToast(`Seleccionaste «${label.length > 42 ? `${label.slice(0, 41)}…` : label}»`, 'info');
  };

  const handleNavigate = (screen: ScreenId) => {
    setCurrentScreen(screen);
    setVisitedScreens((prev) => (prev.includes(screen) ? prev : [...prev, screen]));
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleUpdateFlowState = (patch: Partial<FlowState>) => {
    setFlowState((prev) => {
      const next = { ...prev, ...patch };
      if (
        patch.hasActiveReservation === true &&
        patch.isCheckedIn === false &&
        patch.isReleased === false
      ) {
        setCheckInSecondsLeft(INITIAL_COUNTDOWN_SECONDS);
      }
      return next;
    });
  };

  const handleResetFlow = () => {
    setFlowState(INITIAL_FLOW_STATE);
    setCheckInSecondsLeft(INITIAL_COUNTDOWN_SECONDS);
    setVisitedScreens(['01']);
    handleNavigate('01');
    showToast('Volviste al inicio del recorrido', 'info');
  };

  // Arranque: sincroniza el estado del flujo con la reserva activa real (Supabase)
  useEffect(() => {
    let cancelled = false;
    getReservaActiva()
      .then((res) => {
        if (cancelled) return;
        if (res.tieneReservaActiva && res.reserva) {
          const r = res.reserva;
          const block = `${horaLima(r.horaInicio)} a ${horaLima(r.horaFin)}`;
          setFlowState((prev) => ({
            ...prev,
            hasActiveReservation: true,
            isCheckedIn: r.estado === 'EN_USO',
            isReleased: false,
            selectedCubicle: r.numeroCubiculo,
            selectedCubiculoId: r.cubiculoId,
            selectedBlock: block,
            personas: r.totalIntegrantesProgramados,
          }));
        }
      })
      .catch((err: any) => {
        if (!cancelled) showToast(err?.message || 'No se pudo sincronizar con Supabase.', 'warning');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fecha límite REAL de check-in (tolerancia_limite_check_in de la reserva en Supabase)
  const [checkInDeadline, setCheckInDeadline] = useState<number | null>(null);
  const isAwaitingCheckIn =
    flowState.hasActiveReservation &&
    !flowState.isCheckedIn &&
    !flowState.isReleased &&
    ['05', '06', '17'].includes(currentScreen);

  useEffect(() => {
    if (!isAwaitingCheckIn) {
      setCheckInDeadline(null);
      return;
    }
    let cancelled = false;
    getReservaActiva()
      .then((res) => {
        if (cancelled) return;
        if (res.tieneReservaActiva && res.reserva && res.reserva.estado === 'CONFIRMADA') {
          setCheckInDeadline(new Date(res.reserva.toleranciaLimiteCheckIn).getTime());
        }
      })
      .catch(() => {
        /* las pantallas 05/06 muestran el error de carga */
      });
    return () => {
      cancelled = true;
    };
  }, [isAwaitingCheckIn, currentScreen]);

  // Contador compartido (05, 06, 17): segundos hasta la tolerancia real, máximo 10:00
  useEffect(() => {
    if (!isAwaitingCheckIn || checkInDeadline === null) return;
    const tick = () =>
      setCheckInSecondsLeft(
        Math.min(INITIAL_COUNTDOWN_SECONDS, Math.max(0, Math.ceil((checkInDeadline - Date.now()) / 1000)))
      );
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isAwaitingCheckIn, checkInDeadline]);

  // Al llegar a 0:00 la tolerancia venció: el servidor anula la reserva, devuelve la cuota y registra la falta
  useEffect(() => {
    if (checkInDeadline === null || checkInSecondsLeft !== 0 || !isAwaitingCheckIn) return;
    let cancelled = false;
    (async () => {
      try {
        await ejecutarVerificacionToleranciaCheckin();
      } catch {
        // Si el cliente no puede invocar el worker, la anulación la hace el cron programado en Supabase
      }
      if (cancelled) return;
      setFlowState((prev) => ({ ...prev, hasActiveReservation: false, isCheckedIn: false }));
      setCheckInDeadline(null);
      showToast('Reserva anulada por no hacer check-in dentro de los 10 minutos', 'warning');
      handleNavigate('18');
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkInSecondsLeft, checkInDeadline, isAwaitingCheckIn]);

  // Reloj de la barra de estado: hora real de Lima (antes era una hora fija por pantalla)
  const getContextualTime = (_screen: ScreenId): string => horaLima(new Date());

  const renderScreen = () => {
    const props = {
      onNavigate: handleNavigate,
      onShowToast: showToast,
      onOpenProfile: () => setShowProfile(true),
      onOpenHelp: (topic: HelpTopicId) => setActiveHelpTopic(topic),
      flowState,
      onUpdateFlowState: handleUpdateFlowState,
      checkInSecondsLeft,
    };

    switch (currentScreen) {
      case '01':
        return <Screen01_BusquedaZonas {...props} />;
      case '02':
        return <Screen02_BusquedaAmbiente {...props} />;
      case '03':
        return <Screen03_IntegrantesReserva {...props} />;
      case '04':
        return <Screen04_ReservaConfirmada {...props} />;
      case '05':
        return <Screen05_MiReserva {...props} />;
      case '06':
        return <Screen06_EscanearQR {...props} />;
      case '07':
        return <Screen07_LlegadaConfirmada {...props} />;
      case '08':
        return <Screen08_EnUsoYLiberar {...props} />;
      case '09':
        return <Screen09_ConfirmarLiberacion {...props} />;
      case '10':
        return <Screen10_EspacioLiberado {...props} />;
      case '11':
        return <Screen11_MiUsoYCuota {...props} />;
      case '12':
        return <Screen12_DetalleDevolucion {...props} />;
      case '13':
        return <Screen13_UnirmeAGrupo {...props} />;
      case '14':
        return <Screen14_TeUnisteAlGrupo {...props} />;
      case '15':
        return <Screen15_HorasInsuficientes {...props} />;
      case '16':
        return <Screen16_EspacioYaReservado {...props} />;
      case '17':
        return <Screen17_QROtroAmbiente {...props} />;
      case '18':
        return <Screen18_ReservaAnulada {...props} />;
      case '19':
        return <Screen19_SoloResponsableLibera {...props} />;
      default:
        return <Screen01_BusquedaZonas {...props} />;
    }
  };

  const currentMeta = SCREENS_METADATA.find((s) => s.id === currentScreen) ?? SCREENS_METADATA[0];
  const primaryScreens = SCREENS_METADATA.filter((s) => !s.isAlt);
  const altScreens = SCREENS_METADATA.filter((s) => s.isAlt);
  const toastStyle = toast ? TOAST_STYLES[toast.tone] : null;

  const testCases: { id: string; label: string; target: ScreenId; run: () => void }[] = [
    {
      id: 'tc-15',
      label: 'Simular cuota insuficiente',
      target: '15',
      run: () => handleNavigate('15'),
    },
    {
      id: 'tc-16',
      label: 'Simular cubículo ya reservado',
      target: '16',
      run: () => handleNavigate('16'),
    },
    {
      id: 'tc-17',
      label: 'Simular QR de otro cubículo',
      target: '17',
      run: () => handleNavigate('17'),
    },
    {
      id: 'tc-18',
      label: 'Simular reserva anulada a las 15:10',
      target: '18',
      run: () => {
        handleUpdateFlowState({ hasActiveReservation: false, isCheckedIn: false });
        showToast('Reserva anulada por no hacer check-in a las 15:10', 'warning');
        handleNavigate('18');
      },
    },
    {
      id: 'tc-19',
      label: 'Simular si otro integrante intenta liberar',
      target: '19',
      run: () => handleNavigate('19'),
    },
    {
      id: 'tc-13',
      label: 'Simular compañero uniéndose al grupo',
      target: '13',
      run: () => handleNavigate('13'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#071322] flex flex-col items-center justify-center py-3 lg:py-6 px-2 sm:px-6 font-['Inter'] antialiased">
      {/* Mobile-only compact screen selector bar */}
      <div className="w-full max-w-[390px] lg:hidden mb-3 flex flex-col gap-2">
        <div className="flex items-center justify-between bg-[#0e2444] border border-[#1e3c6a] rounded-[12px] px-3 py-2 text-[12px] shadow-md">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white tracking-wide">CUPO · PUCP</span>
            <span className="text-[#E8F2FF] text-[12px] bg-[#1557A0]/60 px-2 py-0.5 rounded-full border border-[#8ab4f8]/40 tabular-nums">
              {currentScreen} / 19
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickNav(!showQuickNav)}
            className="min-h-[48px] flex items-center gap-1.5 bg-[#1557A0] hover:bg-[#0E3D73] text-white px-3 py-2 rounded-[10px] font-semibold text-[12px] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>{showQuickNav ? 'Ocultar lista' : 'Ver pantallas'}</span>
            <AppIcon name={showQuickNav ? 'expand_less' : 'apps'} />
          </button>
        </div>

        {showQuickNav && (
          <div className="bg-[#0e2444]/95 border border-[#1e3c6a] rounded-[12px] p-3 shadow-xl backdrop-blur-md animate-fadeIn">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10 text-[12px] text-slate-200 font-semibold">
              <span>Flujo completo y 7 alternos</span>
              <button
                type="button"
                onClick={handleResetFlow}
                className="min-h-[48px] px-2 text-[#8ab4f8] hover:underline font-semibold cursor-pointer rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Reiniciar flujo
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
              {SCREENS_METADATA.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    handleNavigate(s.id);
                    setShowQuickNav(false);
                  }}
                  className={`min-h-[48px] px-3 py-2 rounded-[10px] text-left text-[12px] transition flex flex-col justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    currentScreen === s.id
                      ? 'bg-[#1557A0] text-white font-semibold ring-2 ring-white/60'
                      : s.isAlt
                      ? 'bg-[#1a335a] text-amber-200 hover:bg-[#244375] border border-amber-400/30'
                      : 'bg-[#14294b] text-slate-200 hover:bg-[#1b3662]'
                  }`}
                >
                  <span className="font-semibold truncate">{s.label}</span>
                  <span className="text-[12px] opacity-85">{s.tag}</span>
                </button>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
              <span className="block text-[12px] font-semibold text-amber-200">
                Casos de prueba
              </span>
              <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {testCases.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => {
                      tc.run();
                      setShowQuickNav(false);
                    }}
                    className={`min-h-[48px] px-3 py-2 rounded-[10px] text-left text-[12px] font-semibold transition flex items-center justify-between gap-2 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      currentScreen === tc.target
                        ? 'bg-amber-700 text-white border-amber-300'
                        : 'bg-[#122340] text-amber-200 border-amber-500/25 hover:bg-[#193055]'
                    }`}
                  >
                    <span className="truncate">{tc.label}</span>
                    <span className="text-[12px] opacity-85 shrink-0">→ {tc.target}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Desktop Dual-Pane Showcase / Centered Mobile Frame */}
      <div className="w-full max-w-6xl flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-8">
        {/* Interactive Mobile Phone Frame (Exact 390px width) */}
        <div
          onClickCapture={handleAppClickCapture}
          onClick={handleAppClick}
          className="relative w-full max-w-[390px] h-[844px] max-h-[92vh] bg-[#F3F6FA] rounded-[38px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7),0_0_0_10px_#1e293b,0_0_0_12px_#334155] overflow-hidden flex flex-col border border-slate-700/50 shrink-0">
          {/* Dynamic Island */}
          <div className="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-4 bg-slate-900 rounded-full z-50 pointer-events-none flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-950/80 mr-3 border border-slate-800" />
            <div className="w-1.5 h-1.5 rounded-full bg-blue-950/50" />
          </div>

          {/* Mobile Device Status Bar */}
          <div className="h-9 px-6 pt-2 flex items-center justify-between text-[#0A1E38] select-none text-[12px] font-semibold flex-shrink-0 z-30 bg-white border-b border-[#F3F6FA]">
            <span className="tracking-tight tabular-nums">{getContextualTime(currentScreen)}</span>
            <div className="flex items-center gap-1.5 text-[#0A1E38]">
              <AppIcon name="signal_cellular_alt" />
              <AppIcon name="wifi" />
              <AppIcon name="battery_full" />
            </div>
          </div>

          {/* Screen Content Container */}
          <div
            ref={containerRef}
            className="flex-1 overflow-y-auto overflow-x-hidden relative no-scrollbar flex flex-col"
          >
            {renderScreen()}
          </div>

          {/* Fixed 4-Tab Bottom Navigation */}
          <BottomNavigation
            currentScreen={currentScreen}
            onNavigate={handleNavigate}
            hasActiveReservation={flowState.hasActiveReservation}
            isCheckedIn={flowState.isCheckedIn}
          />

          {/* Profile Bottom Sheet */}
          <ProfileSheet
            isOpen={showProfile}
            onClose={() => setShowProfile(false)}
            onNavigate={handleNavigate}
            onResetFlow={handleResetFlow}
            onOpenHelp={(topic) => setActiveHelpTopic(topic)}
            onOpenFaq={() => {
              setShowProfile(false);
              setShowFaq(true);
            }}
            flowState={flowState}
          />

          {/* Contextual Help Bottom Sheet & FAQ Sheet (Heuristic 10) */}
          <HelpBottomSheet
            topic={activeHelpTopic}
            onClose={() => setActiveHelpTopic(null)}
          />
          <FaqBottomSheet isOpen={showFaq} onClose={() => setShowFaq(false)} />

          {/* Floating Toast Notification (success / info / warning variants + optional 5s action) */}
          {toast && toastStyle && (
            <div
              role="status"
              aria-live="polite"
              className="absolute bottom-20 left-[20px] right-[20px] z-50 flex justify-center pointer-events-none animate-fadeIn"
            >
              <div
                className={`w-full pointer-events-auto ${toastStyle.bg} text-[#0A1E38] px-4 py-3 rounded-[12px] shadow-[0_4px_16px_rgba(10,30,56,0.16)] border-2 ${toastStyle.border} text-[14px] leading-[20px] font-semibold flex items-center gap-3`}
              >
                <AppIcon name={toastStyle.icon} className={toastStyle.iconColor} />
                <span className="flex-1 text-left">{toast.message}</span>
                {toast.action && (
                  <button
                    type="button"
                    onClick={() => {
                      const act = toast.action;
                      if (toastTimerRef.current) {
                        clearTimeout(toastTimerRef.current);
                      }
                      setToast(null);
                      act?.onClick();
                    }}
                    className="min-h-[48px] px-3 py-2 rounded-[10px] bg-white hover:bg-[#E8F2FF] active:bg-[#D4E6FF] border border-[#1557A0] text-[#1557A0] text-[14px] leading-[20px] font-semibold shrink-0 cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
                  >
                    {toast.action.label}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Interactive Flow Validation & Navigator Panel */}
        <aside className="hidden lg:flex flex-1 max-w-2xl flex-col justify-between bg-[#0c1d36] border border-[#1e3c6a] rounded-[12px] p-6 text-slate-100 shadow-2xl">
          <div className="space-y-6">
            {/* Panel Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <p className="text-[14px] font-semibold text-[#8ab4f8]">
                  Sistema de Cubículos PUCP
                </p>
                <h2 className="text-[22px] leading-[28px] font-semibold text-white mt-1">
                  Mapa interactivo de flujos (19 pantallas)
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetFlow}
                className="min-h-[48px] px-4 py-2 rounded-[10px] bg-[#1557A0] hover:bg-[#0E3D73] text-white text-[14px] font-semibold flex items-center gap-2 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <AppIcon name="restart_alt" />
                <span>Reiniciar flujo</span>
              </button>
            </div>

            {/* Active Screen & Live State Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#112647] border border-[#1e3c6a] rounded-[12px] p-3 space-y-1">
                <span className="text-[12px] text-slate-300 block">Pantalla actual</span>
                <span className="text-[14px] font-semibold text-white block truncate">
                  {currentMeta.label}
                </span>
                <span className="text-[12px] text-[#8ab4f8] tabular-nums block">
                  Rutas: {currentMeta.routeHint}
                </span>
              </div>
              <div className="bg-[#112647] border border-[#1e3c6a] rounded-[12px] p-3 space-y-1">
                <span className="text-[12px] text-slate-300 block">Cubículo y bloque</span>
                <span className="text-[14px] font-semibold text-white block tabular-nums">
                  Cubículo {flowState.selectedCubicle} · CIA P2
                </span>
                <span className="text-[12px] text-emerald-300 tabular-nums block">
                  {flowState.selectedBlock} ({flowState.personas} pers.)
                </span>
              </div>
              <div className="bg-[#112647] border border-[#1e3c6a] rounded-[12px] p-3 space-y-1">
                <span className="text-[12px] text-slate-300 block">Pantallas visitadas</span>
                <span className="text-[14px] font-semibold text-white block tabular-nums">
                  {visitedScreens.length} de 19 pantallas
                </span>
                <div className="w-full h-2 bg-slate-700 rounded-full mt-1 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${(visitedScreens.length / 19) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Primary 6-Stage Happy Path */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[14px]">
                <h3 className="font-semibold text-white">Flujo principal (Etapas 1 a 6)</h3>
                <span className="text-[12px] text-slate-300">
                  Reserva → Llegada QR → Liberación → Horas
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {primaryScreens.map((s) => {
                  const isActive = currentScreen === s.id;
                  const isVisited = visitedScreens.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleNavigate(s.id)}
                      className={`min-h-[48px] px-3 py-2 rounded-[10px] text-left transition flex items-center justify-between gap-2 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isActive
                          ? 'bg-[#1557A0] text-white border-[#8ab4f8] ring-2 ring-[#8ab4f8]/40'
                          : isVisited
                          ? 'bg-[#142d54] text-slate-100 border-emerald-400/30 hover:bg-[#193866]'
                          : 'bg-[#102240] text-slate-300 border-[#1e3c6a] hover:bg-[#16305a]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[14px] font-semibold block truncate">{s.label}</span>
                        <span className="text-[12px] opacity-85 block">{s.tag}</span>
                      </div>
                      {isVisited && !isActive && (
                        <AppIcon name="check_circle" className="text-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7 Alternate Edge Cases */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[14px]">
                <h3 className="font-semibold text-amber-200">Casos alternos y avisos (7)</h3>
                <span className="text-[12px] text-slate-300">Navegables desde el flujo</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {altScreens.map((s) => {
                  const isActive = currentScreen === s.id;
                  const isVisited = visitedScreens.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleNavigate(s.id)}
                      className={`min-h-[48px] px-3 py-2 rounded-[10px] text-left transition flex items-center justify-between gap-2 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isActive
                          ? 'bg-amber-700 text-white border-amber-300 ring-2 ring-amber-300/40'
                          : isVisited
                          ? 'bg-[#1b2e4d] text-amber-100 border-amber-400/40 hover:bg-[#22395f]'
                          : 'bg-[#122340] text-amber-200 border-amber-500/25 hover:bg-[#193055]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[14px] font-semibold block truncate">{s.label}</span>
                        <span className="text-[12px] opacity-85 block truncate">{s.routeHint}</span>
                      </div>
                      {isVisited && !isActive && (
                        <AppIcon name="check_circle" className="text-amber-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Casos de prueba (moved out of student screens per Heuristic 8.1) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[14px]">
                <h3 className="font-semibold text-amber-200">Casos de prueba</h3>
                <span className="text-[12px] text-slate-300">
                  Simulaciones fuera de la app del estudiante
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {testCases.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={tc.run}
                    className={`min-h-[48px] px-3 py-2 rounded-[10px] text-left text-[12px] font-semibold transition flex items-center justify-between gap-2 cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      currentScreen === tc.target
                        ? 'bg-amber-700 text-white border-amber-300'
                        : 'bg-[#122340] text-amber-200 border-amber-500/25 hover:bg-[#193055]'
                    }`}
                  >
                    <span className="truncate">{tc.label}</span>
                    <span className="text-[12px] opacity-85 shrink-0">→ {tc.target}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between text-[12px] text-slate-300">
            <span>Todos los botones tienen salida real y estado conectado</span>
            <span className="text-slate-200 font-semibold">Cubículo 4 y 6 · CIA Piso 2</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
