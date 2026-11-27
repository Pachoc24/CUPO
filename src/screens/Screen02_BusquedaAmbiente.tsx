import React, { useState, useEffect, useCallback } from 'react';
import { CubicleNumber, ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  FieldRow,
  InfoBanner,
  PrimaryButton,
  StateBadge,
  StateBanner,
} from '../components/DesignSystem';
import {
  fechaHoyLima,
  inicioBloque,
  limiteCheckInBloque,
  getDisponibilidadZonas,
  getPlanoPiso,
  CubiculoPlanoItem,
} from '../lib/supabase';

export const Screen02_BusquedaAmbiente: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [cubiculos, setCubiculos] = useState<CubiculoPlanoItem[]>([]);
  const [selectedNum, setSelectedNum] = useState<string>(flowState.selectedCubicle);
  const [nombrePlano, setNombrePlano] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fecha elegida en la Pantalla 01 (hoy o mañana)
  const hoyLima = fechaHoyLima();
  const fechaSel = flowState.fecha && flowState.fecha > hoyLima ? flowState.fecha : hoyLima;

  const getHoursFromBlock = (block: string) => {
    const [start, end] = block.split(' a ');
    return {
      horaInicio: start ? `${start}:00` : '15:00:00',
      horaFin: end ? `${end}:00` : '17:00:00',
    };
  };

  // Carga en tiempo real del plano arquitectónico desde Supabase
  const fetchPlano = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { horaInicio, horaFin } = getHoursFromBlock(flowState.selectedBlock);
      const fecha = fechaSel;

      // La zona proviene de la Pantalla 01. Si se llegó directo a esta pantalla (navegación rápida),
      // se resuelve consultando la disponibilidad real y tomando la primera zona con cupo.
      let edificioId = flowState.selectedEdificioId;
      let pisoId = flowState.selectedPisoId;
      if (!edificioId || !pisoId) {
        const zonas = await getDisponibilidadZonas({
          fecha,
          horaInicio,
          horaFin,
          personas: flowState.personas,
        });
        const zona = zonas.find((z) => z.cubiculosLibres > 0) ?? zonas[0];
        if (!zona) throw new Error('No hay zonas de estudio activas.');
        edificioId = zona.edificioId;
        pisoId = zona.pisoId;
      }

      const data = await getPlanoPiso({ edificioId, pisoId, fecha, horaInicio, horaFin });
      setCubiculos(data.cubiculos);
      setNombrePlano(`${data.edificioCodigo} · ${data.nombrePlano}`);

      // Conservar la elección previa solo si sigue libre; si no, proponer el primer cubículo libre
      const previo = data.cubiculos.find(
        (c) => c.numero === flowState.selectedCubicle && c.estado === 'libre'
      );
      const elegido = previo ?? data.cubiculos.find((c) => c.estado === 'libre');
      setSelectedNum(elegido ? elegido.numero : '');
      onUpdateFlowState({
        selectedEdificioId: edificioId,
        selectedPisoId: pisoId,
        selectedCubicle: elegido ? elegido.numero : flowState.selectedCubicle,
        selectedCubiculoId: elegido ? elegido.id : null,
      });
    } catch (err: any) {
      // Se muestra el error real; no se inventan cubículos para ocultarlo
      setCubiculos([]);
      setError(err?.message || 'No se pudo cargar el plano del piso.');
    } finally {
      setIsLoading(false);
    }
    // onUpdateFlowState cambia de identidad en cada render de App; no debe re-disparar la carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowState.selectedBlock, flowState.personas, flowState.selectedEdificioId, flowState.selectedPisoId, fechaSel]);

  useEffect(() => {
    fetchPlano();
  }, [fetchPlano]);

  // Cubículo actualmente seleccionado para la tarjeta de detalle inferior (solo si existe en el plano real)
  const selectedCubiculo = cubiculos.find((c) => c.numero === selectedNum && c.estado === 'libre') ?? null;

  const handleSelectCubicle = (cubicle: CubiculoPlanoItem) => {
    if (cubicle.estado !== 'libre') return;
    setSelectedNum(cubicle.numero);
    onUpdateFlowState({
      selectedCubicle: cubicle.numero as CubicleNumber,
      selectedCubiculoId: cubicle.id,
    });
  };

  // Conteo de cubículos libres
  const libresCount = cubiculos.filter((c) => c.estado === 'libre').length;

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader title={nombrePlano || 'Plano del piso'} onBack={() => onNavigate('01')} onOpenProfile={onOpenProfile} />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <div className="space-y-2 text-left">
          <StageChip step={2} name="Elección de cubículo" />
          <h2 className="text-[22px] leading-[28px] font-semibold text-[#0A1E38]">
            Elige un cubículo en el plano
          </h2>
          <p className="text-[14px] leading-[20px] font-normal text-[#475569] tabular-nums">
            Cubículo · {fechaSel === hoyLima ? 'Hoy' : 'Mañana'} · {flowState.selectedBlock} · {flowState.personas} personas
          </p>
        </div>

        {error && (
          <StateBanner
            tone="error"
            title="No pudimos cargar el plano"
            message={error}
            actionLabel="Reintentar"
            onAction={fetchPlano}
          />
        )}

        {/* Group 1: Schematic Floor Map */}
        <Card>
          <div className="space-y-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                {nombrePlano ? `Plano · ${nombrePlano}` : 'Plano del piso'}
              </h3>
              <span className="text-[12px] leading-[16px] font-semibold text-[#1557A0]">
                {isLoading ? 'Cargando...' : `${libresCount} cubículos libres`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[12px] leading-[16px] text-[#475569]">
              <div className="flex items-center gap-2">
                <AppIcon name="check_circle" className="text-[#0C6B40]" />
                <span>Libre para elegir</span>
              </div>
              <div className="flex items-center gap-2">
                <AppIcon name="radio_button_checked" className="text-[#1557A0]" />
                <span className="font-semibold text-[#1557A0]">Elegido por ti</span>
              </div>
              <div className="flex items-center gap-2">
                <AppIcon name="warning" className="text-[#64748B]" />
                <span>Reservado o revisión</span>
              </div>
              <div className="flex items-center gap-2">
                <AppIcon name="lock" className="text-[#64748B]" />
                <span>Ocupado (deshabilitado)</span>
              </div>
            </div>

            {/* Grid de Cubículos con Datos de Supabase */}
            <div className="grid grid-cols-4 gap-2 pt-2">
              {isLoading ? (
                // Skeletons
                Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="min-h-[76px] p-2 rounded-[10px] bg-slate-100 border border-slate-200 animate-pulse flex flex-col items-center justify-between"
                  >
                    <div className="h-4 bg-slate-300 rounded w-6" />
                    <div className="h-4 bg-slate-200 rounded w-8" />
                  </div>
                ))
              ) : (
                // Libres primero; reservados, en revisión u ocupados al final (orden estable)
                [...cubiculos]
                  .sort((a, b) => Number(b.estado === 'libre') - Number(a.estado === 'libre'))
                  .map((cubicle) => {
                  const isSelected = selectedNum === cubicle.numero;
                  const isFree = cubicle.estado === 'libre';
                  const isReserved = cubicle.estado === 'reservado';
                  const isRevision = cubicle.estado === 'revision';

                  if (isFree && isSelected) {
                    return (
                      <button
                        key={cubicle.id}
                        type="button"
                        onClick={() => handleSelectCubicle(cubicle)}
                        aria-pressed="true"
                        className="min-h-[76px] min-w-[48px] p-2 rounded-[10px] bg-[#E8F2FF] border-2 border-[#1557A0] text-[#1557A0] flex flex-col items-center justify-between cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1557A0]"
                      >
                        <span className="text-[14px] leading-[20px] font-semibold">C{cubicle.numero}</span>
                        <AppIcon name="radio_button_checked" />
                        <span className="text-[12px] leading-[16px] font-semibold">Elegido</span>
                      </button>
                    );
                  }

                  if (isFree) {
                    return (
                      <button
                        key={cubicle.id}
                        type="button"
                        onClick={() => handleSelectCubicle(cubicle)}
                        aria-pressed="false"
                        className="min-h-[76px] min-w-[48px] p-2 rounded-[10px] bg-white border-2 border-[#0C6B40] text-[#0C6B40] hover:bg-[#F3FAF7] flex flex-col items-center justify-between cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0C6B40]"
                      >
                        <span className="text-[14px] leading-[20px] font-semibold">C{cubicle.numero}</span>
                        <AppIcon name="check_circle" />
                        <span className="text-[12px] leading-[16px] font-semibold">Libre</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={cubicle.id}
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-[76px] min-w-[48px] p-2 rounded-[10px] bg-[#E2E8F0]/70 border border-[#CBD5E1] text-[#64748B] flex flex-col items-center justify-between opacity-80 cursor-not-allowed"
                    >
                      <span className="text-[14px] leading-[20px] font-semibold">C{cubicle.numero}</span>
                      <AppIcon name={isRevision || isReserved ? 'warning' : 'lock'} />
                      <span className="text-[11px] leading-[14px] font-medium text-center">
                        {isRevision ? 'Revisión' : isReserved ? 'Reservado' : 'Ocupado'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </Card>

        {/* Group 2: Contextual Details Card */}
        {selectedCubiculo ? (
        <Card highlighted>
          <div className="space-y-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <h3 className="text-[18px] leading-[24px] font-semibold text-[#0A1E38]">
                  Cubículo {selectedCubiculo.numero}
                </h3>
                <p className="text-[14px] leading-[20px] font-normal text-[#475569]">
                  {selectedCubiculo.codigoPuerta} · {selectedCubiculo.equipamiento}
                </p>
              </div>
              <StateBadge tone="info" label="Elegido" />
            </div>

            <div className="space-y-1">
              <FieldRow
                icon="door_front"
                label="Puerta"
                value={selectedCubiculo.codigoPuerta}
                onHelpClick={() => onOpenHelp('codigo_puerta')}
                helpLabel="Código de la puerta"
              />
              <FieldRow icon="groups" label="Capacidad" value={`Hasta ${selectedCubiculo.capacidad} personas`} />
              <FieldRow icon="schedule" label="Bloque horario" value={flowState.selectedBlock} />
              <FieldRow
                icon="schedule"
                label="Tolerancia de check-in"
                value={`De ${inicioBloque(flowState.selectedBlock)} a ${limiteCheckInBloque(flowState.selectedBlock)}`}
                onHelpClick={() => onOpenHelp('tolerancia')}
                helpLabel="Tolerancia de check-in"
              />
            </div>
          </div>
        </Card>
        ) : (
          !isLoading && !error && (
            <Card>
              <div className="flex items-start gap-2 text-[14px] leading-[20px] text-[#0A1E38] text-left">
                <AppIcon name="info" className="text-[#1557A0]" />
                <span>No hay cubículos libres en este bloque. Usa la flecha de regreso para probar otro horario o zona.</span>
              </div>
            </Card>
          )
        )}

        <InfoBanner
          title="Tolerancia de check-in"
          onHelpClick={() => onOpenHelp('tolerancia')}
          helpLabel="Tolerancia de check-in"
        >
          Tendrás 10 min al inicio (de {inicioBloque(flowState.selectedBlock)} a {limiteCheckInBloque(flowState.selectedBlock)}) para hacer check-in con QR.
        </InfoBanner>

        {/* Group 3: Single Primary Button */}
        {selectedCubiculo && (
          <PrimaryButton
            icon="groups"
            onClick={() => {
              onUpdateFlowState({
                selectedCubicle: selectedCubiculo.numero as CubicleNumber,
                selectedCubiculoId: selectedCubiculo.id,
              });
              onNavigate('03');
            }}
          >
            Continuar con Cubículo {selectedCubiculo.numero}
          </PrimaryButton>
        )}

        <DemoFooter />
      </div>
    </div>
  );
};
