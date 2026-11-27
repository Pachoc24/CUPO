import React, { useState, useEffect, useCallback } from 'react';
import { ScreenProps, TimeBlock } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  InfoBanner,
  PrimaryButton,
  SecondaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import {
  fechaHoyLima,
  fechaMananaLima,
  bloqueDesde,
  duracionBloque,
  inicioBloque,
  limiteCheckInBloque,
  bloqueDesdeAhora,
  minutosDesdeInicioBloque,
  getDisponibilidadZonas,
  getHistorialReservas,
  getPlanoPiso,
  HistorialItem,
  ZonaDisponibilidadItem,
} from '../lib/supabase';

const PERSONAS_OPTIONS = [2, 3, 4];

export const Screen01_BusquedaZonas: React.FC<ScreenProps> = ({
  onNavigate,
  onShowToast,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [zonas, setZonas] = useState<ZonaDisponibilidadItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  // Filtro "Tipo": se puede desmarcar; sin tipo activo no se muestran resultados
  const [tipoActivo, setTipoActivo] = useState<boolean>(true);
  const [showCalendar, setShowCalendar] = useState<boolean>(false);

  // Fecha elegida: solo hoy o mañana (máximo el día siguiente). Mañana arranca desde las 00:00.
  const hoyLima = fechaHoyLima();
  const mananaLima = fechaMananaLima();
  const fecha = flowState.fecha && flowState.fecha > hoyLima ? flowState.fecha : hoyLima;
  const esHoy = fecha === hoyLima;

  // Los bloques de "hoy" arrancan en el minuto actual. Si el usuario vuelve a buscar mucho después de abrir
  // la app, el bloque quedó viejo: se actualiza (misma duración) para que la búsqueda y la tolerancia de
  // 10 min sean las de ahora y no se pierda la reserva por un horario vencido.
  useEffect(() => {
    if (esHoy && minutosDesdeInicioBloque(flowState.selectedBlock) > 3) {
      onUpdateFlowState({ selectedBlock: bloqueDesdeAhora(duracionBloque(flowState.selectedBlock)) });
    }
    // Solo al entrar a la pantalla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getHoursFromBlock = (block: TimeBlock) => {
    const [start, end] = block.split(' a ');
    return {
      horaInicio: start ? `${start}:00` : '15:00:00',
      horaFin: end ? `${end}:00` : '17:00:00',
    };
  };

  // Carga de disponibilidad real desde Supabase con manejo de loading y error
  const fetchDisponibilidad = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { horaInicio, horaFin } = getHoursFromBlock(flowState.selectedBlock);
      // Fecha de hoy en hora de Lima (toISOString() usa UTC y adelanta el día después de las 19:00)
      const data = await getDisponibilidadZonas({
        fecha,
        horaInicio,
        horaFin,
        personas: flowState.personas,
      });
      setZonas(data);
    } catch (err: any) {
      // Se muestra el error real; no se inventan datos para ocultarlo
      setZonas([]);
      setError(err?.message || 'No se pudo consultar la disponibilidad.');
    } finally {
      setIsLoading(false);
    }
  }, [flowState.selectedBlock, flowState.personas, fecha]);

  useEffect(() => {
    fetchDisponibilidad();
  }, [fetchDisponibilidad]);

  // Última reserva real del usuario (atajo "Reservar de nuevo")
  const [ultima, setUltima] = useState<HistorialItem | null>(null);
  useEffect(() => {
    let mounted = true;
    getHistorialReservas(1, 1)
      .then((h) => {
        if (mounted) setUltima(h.reservas[0] ?? null);
      })
      .catch(() => {
        if (mounted) setUltima(null);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const elegirZona = (zona: ZonaDisponibilidadItem) => {
    onUpdateFlowState({
      selectedEdificioId: zona.edificioId,
      selectedPisoId: zona.pisoId,
      selectedCubiculoId: null,
    });
    onNavigate('02');
  };

  const handleSelectBlock = (block: TimeBlock) => {
    if (flowState.selectedBlock !== block) {
      onUpdateFlowState({ selectedBlock: block });
      onShowToast(`Bloque horario elegido: ${block}`, 'info');
    }
  };

  const handleToggleTipo = () => {
    const siguiente = !tipoActivo;
    setTipoActivo(siguiente);
    onShowToast(
      siguiente
        ? 'Filtro activado: Cubículo. Mostrando resultados.'
        : 'Filtro desactivado: Cubículo. Elige un tipo para ver resultados.',
      'info'
    );
  };

  const handleSelectFecha = (nueva: string) => {
    setShowCalendar(false);
    if (nueva === fecha) {
      onShowToast(`La fecha ya estaba elegida: ${nueva === hoyLima ? 'Hoy' : 'Mañana'}`, 'info');
      return;
    }
    const dur = duracionBloque(flowState.selectedBlock);
    onUpdateFlowState({
      fecha: nueva === hoyLima ? undefined : nueva,
      // Hoy parte del minuto actual; mañana parte desde las 00:00
      selectedBlock: nueva === hoyLima ? bloqueDesdeAhora(dur) : bloqueDesde('00:00', dur),
      selectedCubiculoId: null,
    });
    onShowToast(`Fecha elegida: ${nueva === hoyLima ? 'Hoy' : 'Mañana'} (${nueva})`, 'success');
  };

  // Calendario mínimo: solo hoy y mañana son seleccionables
  const diasCalendario = (() => {
    const [y, m, d] = hoyLima.split('-').map(Number);
    const DIA = 86400000;
    const hoyUTC = Date.UTC(y, m - 1, d);
    const manUTC = hoyUTC + DIA;
    const lunesBase = (t: number) => (new Date(t).getUTCDay() + 6) % 7;
    const ini = hoyUTC - lunesBase(hoyUTC) * DIA;
    const fin = manUTC + (6 - lunesBase(manUTC)) * DIA;
    const out: string[] = [];
    for (let t = ini; t <= fin; t += DIA) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
  })();
  const fmtMes = (iso: string) =>
    new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  const mesCalendario =
    fmtMes(hoyLima) === fmtMes(mananaLima) ? fmtMes(hoyLima) : `${fmtMes(hoyLima)} / ${fmtMes(mananaLima)}`;

  const handleSelectPersonas = (count: number) => {
    if (flowState.personas !== count) {
      onUpdateFlowState({ personas: count });
      onShowToast(`Grupo actualizado a ${count} personas`, 'info');
    }
  };

  const handleRepeatLastReservation = async () => {
    if (!ultima) return;
    // La reserva anterior fue en otra hora: se repite la misma duración en el bloque de hoy
    const durMin = duracionBloque(`${ultima.horaInicio} a ${ultima.horaFin}`);
    const block = bloqueDesdeAhora(durMin <= 60 ? 60 : 120);
    const personas = Math.min(4, Math.max(2, ultima.cantidadPersonas));
    const zona = zonas.find(
      (z) => z.edificioCodigo === ultima.edificioCodigo && z.numeroPiso === ultima.pisoNumero
    );

    if (!zona) {
      onShowToast('La zona de tu última reserva no está disponible ahora. Elige una zona de la lista.', 'info');
      return;
    }

    try {
      // Se verifica en el plano real que el mismo cubículo siga libre en el bloque elegido
      const plano = await getPlanoPiso({
        edificioId: zona.edificioId,
        pisoId: zona.pisoId,
        fecha: fechaHoyLima(),
        horaInicio: `${inicioBloque(block)}:00`,
        horaFin: `${block.split(' a ')[1]}:00`,
      });
      const cub = plano.cubiculos.find((c) => c.numero === ultima.cubiculoNumero);
      onUpdateFlowState({
        selectedEdificioId: zona.edificioId,
        selectedPisoId: zona.pisoId,
        selectedBlock: block as TimeBlock,
        fecha: undefined, // la repetición se hace para hoy
        personas,
        selectedCubicle: ultima.cubiculoNumero,
        selectedCubiculoId: cub && cub.estado === 'libre' ? cub.id : null,
      });
      if (cub && cub.estado === 'libre') {
        onNavigate('03');
      } else {
        onShowToast(`El Cubículo ${ultima.cubiculoNumero} ya no está libre. Elige otro en el plano.`, 'warning');
        onNavigate('02');
      }
    } catch (err: any) {
      onShowToast(err?.message || 'No se pudo verificar el cubículo.', 'warning');
    }
  };

  // Las dos opciones de bloque (2 h y 1 h) parten de la misma hora de inicio vigente
  const inicioVigente = inicioBloque(flowState.selectedBlock);
  const blockOptions: TimeBlock[] = [bloqueDesde(inicioVigente, 120), bloqueDesde(inicioVigente, 60)];

  // Zonas con cupo primero; las que están "Sin cupo" van al final (orden estable). Sin tipo activo no hay resultados.
  const zonasMostradas = tipoActivo
    ? [...zonas].sort((a, b) => Number(b.cubiculosLibres > 0) - Number(a.cubiculosLibres > 0))
    : [];
  const totalLibres = zonasMostradas.reduce((acc, z) => acc + z.cubiculosLibres, 0);
  const zonaConCupo = zonasMostradas.find((z) => z.cubiculosLibres > 0);

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader title="Buscar cubículo" onOpenProfile={onOpenProfile} />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        {/* Title & Stage (F-pattern top anchor) */}
        <div className="space-y-2 text-left">
          <StageChip step={1} name="Búsqueda de zonas" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            Elige una zona de estudio
          </h2>
          <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
            Repite tu última reserva o busca un cubículo por bloque horario.
          </p>
        </div>

        {/* Shortcut Section: Tu última reserva (Heuristic 7.1) — datos reales del historial */}
        {ultima && (
          <div className="space-y-3 text-left">
            <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Tu última reserva
            </h3>

            <Card>
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AppIcon name="door_front" className="text-[#1557A0]" />
                    <span className="text-[14px] leading-[20px] font-semibold text-[#0A1E38] truncate tabular-nums">
                      Cubículo {ultima.cubiculoNumero} · {ultima.edificioCodigo} Piso {ultima.pisoNumero} · {ultima.horaInicio} a {ultima.horaFin}
                    </span>
                  </div>
                  <StateBadge tone="info" label={`${ultima.cantidadPersonas} personas`} />
                </div>

                <SecondaryButton icon="refresh" onClick={handleRepeatLastReservation}>
                  Reservar de nuevo
                </SecondaryButton>
              </div>
            </Card>
          </div>
        )}

        {/* Group 1: Visible Interactive Filter Buttons */}
        <Card>
          <div className="space-y-4 text-left">
            <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              Tu búsqueda
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <span className="block text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                  Tipo
                </span>
                <button
                  type="button"
                  aria-pressed={tipoActivo}
                  onClick={handleToggleTipo}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-[10px] text-[14px] leading-[20px] flex items-center gap-2 cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] ${
                    tipoActivo
                      ? 'bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] font-semibold'
                      : 'bg-white border border-[#D3DFEE] text-[#0A1E38] hover:bg-[#E8F2FF]/60 font-normal'
                  }`}
                >
                  <AppIcon name={tipoActivo ? 'check_circle' : 'radio_button_unchecked'} />
                  <span>Cubículo</span>
                </button>
              </div>

              <div className="space-y-2">
                <span className="block text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                  Fecha
                </span>
                <button
                  type="button"
                  aria-pressed="true"
                  aria-expanded={showCalendar}
                  onClick={() => setShowCalendar((prev) => !prev)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-[10px] bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] text-[14px] leading-[20px] font-semibold flex items-center gap-2 cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
                >
                  <AppIcon name="calendar_today" />
                  <span>{esHoy ? 'Hoy' : 'Mañana'}</span>
                </button>
              </div>
            </div>

            {showCalendar && (
              <div className="rounded-[10px] bg-white border border-[#D3DFEE] p-3 space-y-2 animate-fadeIn">
                <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38] capitalize">{mesCalendario}</p>
                <div className="grid grid-cols-7 gap-1 text-center text-[12px] leading-[16px] text-[#475569]">
                  {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                  {diasCalendario.map((iso) => {
                    const habilitado = iso === hoyLima || iso === mananaLima;
                    const elegido = iso === fecha;
                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={!habilitado}
                        aria-pressed={elegido}
                        aria-label={`${iso === hoyLima ? 'Hoy' : iso === mananaLima ? 'Mañana' : 'No disponible'}, ${iso}`}
                        onClick={() => handleSelectFecha(iso)}
                        className={`min-h-[40px] rounded-[10px] text-[14px] leading-[20px] tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] ${
                          elegido
                            ? 'bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] font-semibold cursor-pointer'
                            : habilitado
                            ? 'bg-white border border-[#1557A0] text-[#1557A0] font-semibold hover:bg-[#E8F2FF]/60 cursor-pointer'
                            : 'text-[#94A3B8] cursor-not-allowed'
                        }`}
                      >
                        {Number(iso.slice(8))}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[12px] leading-[16px] text-[#475569]">
                  Solo puedes reservar para hoy o para mañana (desde las 00:00).
                </p>
              </div>
            )}

            <div className="space-y-2">
              <span className="flex items-center gap-2 text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                <AppIcon name="schedule" className="text-[#1557A0]" />
                <span>Bloque horario</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {blockOptions.map((block) => {
                  const isSelected = flowState.selectedBlock === block;
                  return (
                    <button
                      key={block}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectBlock(block)}
                      className={`min-h-[48px] px-3 py-2 rounded-[10px] text-[14px] leading-[20px] flex items-center justify-center gap-2 cursor-pointer transition tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] ${
                        isSelected
                          ? 'bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] font-semibold'
                          : 'bg-white border border-[#D3DFEE] text-[#0A1E38] hover:bg-[#E8F2FF]/60 font-normal'
                      }`}
                    >
                      <span>{block}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="flex items-center gap-2 text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
                <AppIcon name="groups" className="text-[#1557A0]" />
                <span>Integrantes</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                {PERSONAS_OPTIONS.map((count) => {
                  const isSelected = flowState.personas === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectPersonas(count)}
                      className={`min-h-[48px] px-2 py-2 rounded-[10px] text-[14px] leading-[20px] flex items-center justify-center cursor-pointer transition tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0] ${
                        isSelected
                          ? 'bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] font-semibold'
                          : 'bg-white border border-[#D3DFEE] text-[#0A1E38] hover:bg-[#E8F2FF]/60 font-normal'
                      }`}
                    >
                      <span>{count} personas</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>

        {/* Group 2: Search Results con Datos Reales de Supabase */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
              {isLoading ? 'Consultando disponibilidad...' : `${totalLibres > 0 ? totalLibres : '0'} cubículos libres`}
            </h3>
            {!isLoading && (
              <StateBadge
                tone={totalLibres > 0 ? 'success' : 'warning'}
                label={totalLibres > 0 ? 'Disponibles' : 'Sin cupo'}
              />
            )}
          </div>

          {/* Estado de Error con Reintento */}
          {error && (
            <StateBanner
              tone="error"
              title="No pudimos consultar la disponibilidad"
              message={error}
              actionLabel="Reintentar"
              onAction={fetchDisponibilidad}
            />
          )}

          {/* Estado de Carga (Loading Skeleton) */}
          {isLoading && (
            <div className="space-y-3 animate-pulse">
              <div className="h-[110px] bg-white rounded-[12px] border border-[#D3DFEE] p-4 flex flex-col justify-between">
                <div className="h-5 bg-slate-200 rounded w-1/3" />
                <div className="h-4 bg-slate-100 rounded w-1/2" />
              </div>
              <div className="h-[80px] bg-white rounded-[12px] border border-[#D3DFEE] p-4 flex flex-col justify-between">
                <div className="h-5 bg-slate-200 rounded w-1/4" />
                <div className="h-4 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
          )}

          {/* Renderizado Dinámico de Zonas */}
          {!isLoading && !error && zonasMostradas.length > 0 && (
            <div className="space-y-3">
              {zonasMostradas.map((zona) => {
                const tieneCupo = zona.cubiculosLibres > 0;
                return (
                  <Card
                    key={`${zona.edificioId}-${zona.pisoId}`}
                    highlighted={tieneCupo}
                    className={!tieneCupo ? 'opacity-75' : 'cursor-pointer hover:border-[#1557A0] transition'}
                    onClick={() => {
                      if (tieneCupo) elegirZona(zona);
                    }}
                  >
                    <div className="space-y-3 text-left">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                          <h4 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                            {zona.edificioCodigo} · {zona.nombrePlano}
                          </h4>
                          <p
                            className={`text-[14px] leading-[20px] font-semibold ${
                              tieneCupo ? 'text-[#1557A0]' : 'text-[#475569]'
                            }`}
                          >
                            {zona.detalle}
                          </p>
                        </div>
                        <StateBadge
                          tone={tieneCupo ? 'success' : 'warning'}
                          label={tieneCupo ? `${zona.cubiculosLibres} libres` : 'Sin cupo'}
                        />
                      </div>

                      <div className="flex items-start gap-2 text-[14px] leading-[20px] font-normal text-[#0A1E38]">
                        <AppIcon name="info" className="text-[#1557A0]" />
                        <span>
                          {tieneCupo
                            ? 'Hasta 4 personas por cubículo. Pizarra acrílica y 2 enchufes.'
                            : zona.proximoBloqueLibre
                            ? `Próximo bloque libre hoy: ${zona.proximoBloqueLibre}.`
                            : 'No quedan bloques libres hoy. Prueba otro horario o vuelve más tarde.'}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Sin zonas devueltas por la base de datos */}
          {!isLoading && !error && zonasMostradas.length === 0 && (
            <Card>
              <div className="flex items-start gap-2 text-[14px] leading-[20px] font-normal text-[#0A1E38] text-left">
                <AppIcon name="info" className="text-[#1557A0]" />
                <span>
                  {tipoActivo
                    ? 'No hay zonas de estudio activas para esta búsqueda.'
                    : 'Activa el filtro «Cubículo» para ver los resultados.'}
                </span>
              </div>
            </Card>
          )}
        </div>

        <InfoBanner
          title="Tolerancia de check-in"
          onHelpClick={() => onOpenHelp('tolerancia')}
          helpLabel="Tolerancia de check-in"
        >
          Tendrás 10 min al inicio (de {inicioBloque(flowState.selectedBlock)} a {limiteCheckInBloque(flowState.selectedBlock)}) para hacer check-in con QR.
        </InfoBanner>

        {/* Group 3: Single Primary Button in thumb zone */}
        <PrimaryButton
          icon="door_front"
          onClick={() => {
            if (!zonaConCupo) {
              onShowToast(
                tipoActivo
                  ? 'No hay cubículos libres para este bloque. Prueba otro horario.'
                  : 'Activa el filtro «Cubículo» para poder elegir una zona.',
                'warning'
              );
              return;
            }
            elegirZona(zonaConCupo);
          }}
        >
          {zonaConCupo ? `Elegir cubículo en ${zonaConCupo.edificioCodigo}` : 'Sin cubículos libres'}
        </PrimaryButton>

        <DemoFooter />
      </div>
    </div>
  );
};
