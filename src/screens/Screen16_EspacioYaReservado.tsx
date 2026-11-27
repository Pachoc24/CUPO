import React, { useState, useEffect } from 'react';
import { ScreenProps } from '../types';
import { AppHeader } from '../components/AppHeader';
import { StageChip } from '../components/StageChip';
import { DemoFooter } from '../components/DemoFooter';
import {
  AppIcon,
  Card,
  InfoBanner,
  PrimaryButton,
  ResultSummaryCard,
  SecondaryButton,
  StateBadge,
  StateBanner,
  TextButton,
} from '../components/DesignSystem';
import { fechaHoyLima, getPlanoPiso, getUsuarioMe, CubiculoPlano, UsuarioPerfil } from '../lib/supabase';

export const Screen16_EspacioYaReservado: React.FC<ScreenProps> = ({
  onNavigate,
  onOpenProfile,
  onOpenHelp,
  flowState,
  onUpdateFlowState,
}) => {
  const [cubiculos, setCubiculos] = useState<CubiculoPlano[]>([]);
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      if (!flowState.selectedEdificioId || !flowState.selectedPisoId) {
        throw new Error('No hay una zona seleccionada. Vuelve a buscar un cubículo.');
      }
      const [inicio, fin] = flowState.selectedBlock.split(' a ');
      const [plano, user] = await Promise.all([
        getPlanoPiso({
          edificioId: flowState.selectedEdificioId,
          pisoId: flowState.selectedPisoId,
          fecha: flowState.fecha && flowState.fecha > fechaHoyLima() ? flowState.fecha : fechaHoyLima(),
          horaInicio: inicio,
          horaFin: fin,
        }),
        getUsuarioMe(),
      ]);
      setCubiculos(plano.cubiculos);
      setUsuario(user);
    } catch (err: any) {
      setError(err.message || 'No pudimos consultar la disponibilidad. Inténtalo de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Alternativa real: primer cubículo libre del plano distinto del que se perdió
  const alternativo = cubiculos.find(
    (c) => c.numero !== flowState.selectedCubicle && (c.estado === 'libre' || c.estado === 'disponible')
  );

  const handleSelectAlternativo = () => {
    if (alternativo) {
      onUpdateFlowState({ selectedCubicle: alternativo.numero, selectedCubiculoId: alternativo.id });
    }
    onNavigate('02');
  };

  const fmtHoras = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  // El 409 no debita cuota: se muestra el saldo real vigente
  const cuotaIntacta = usuario ? `${fmtHoras(usuario.horas_restantes_hoy_minutos)} de ${fmtHoras(usuario.cuotas.maxHoyMinutos)} intactas` : '…';

  return (
    <div className="flex-1 flex flex-col bg-[#F3F6FA] text-[#0A1E38]">
      <AppHeader
        title="Cubículo ocupado"
        onBack={() => onNavigate('02')}
        onOpenProfile={onOpenProfile}
      />

      <div className="flex-1 overflow-y-auto px-[20px] py-6 space-y-6 no-scrollbar">
        <StageChip step={3} name="Integrantes y reserva" />

        {error && (
          <StateBanner tone="error" title="No pudimos revisar los cubículos libres">
            <div className="space-y-2">
              <p>{error}</p>
              <SecondaryButton icon="refresh" onClick={loadData}>
                Reintentar
              </SecondaryButton>
            </div>
          </StateBanner>
        )}

        {/* Group 1: Context Card (Chosen filters summary) */}
        <Card>
          <div className="flex items-start justify-between gap-2 text-left">
            <div className="flex items-center gap-3 min-w-0">
              <AppIcon name="door_front" className="text-[#1557A0]" />
              <div className="min-w-0 space-y-1">
                <h3 className="text-[16px] leading-[22px] font-semibold text-[#0A1E38] truncate">
                  Cubículo {flowState.selectedCubicle} · CIA Piso 2
                </h3>
                <p className="text-[14px] leading-[20px] font-normal text-[#475569] tabular-nums">
                  {flowState.selectedBlock} · {flowState.personas} personas
                </p>
              </div>
            </div>
            <StateBadge tone="error" label="Ocupado" />
          </div>
        </Card>

        {isLoading ? (
          <div className="p-8 text-center bg-white rounded-[16px] border border-[#D3DFEE] space-y-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-[#E8F2FF] mx-auto flex items-center justify-center">
              <span className="material-symbols-outlined text-[#1557A0] animate-spin">sync</span>
            </div>
            <p className="text-[14px] leading-[20px] font-semibold text-[#0A1E38]">
              Buscando cubículos libres para ti...
            </p>
          </div>
        ) : (
          /* Group 2: Unified Error ResultSummaryCard */
          <ResultSummaryCard
            tone="error"
            icon="cancel"
            title={`El Cubículo ${flowState.selectedCubicle} ya fue reservado`}
            description={
              alternativo
                ? `Otro grupo lo confirmó hace un momento, pero el Cubículo ${alternativo.numero} sigue libre.`
                : 'Otro grupo lo confirmó hace un momento y no quedan cubículos libres en este bloque.'
            }
            rows={[
              {
                icon: 'door_front',
                label: 'Cubículo libre',
                value: alternativo ? `Cubículo ${alternativo.numero} (Disponible)` : 'Ninguno por ahora',
              },
              {
                icon: 'check_circle',
                label: 'Tu cuota de hoy',
                value: cuotaIntacta,
                onHelpClick: () => onOpenHelp('cuota'),
                helpLabel: 'Cuota de hoy',
              },
            ]}
          />
        )}

        {/* Group 3: Info Banner above thumb zone */}
        {alternativo && (
          <InfoBanner title={`Cubículo ${alternativo.numero} libre ahora`}>
            Puedes tomar el Cubículo {alternativo.numero} de {flowState.selectedBlock} sin perder tu cuota.
          </InfoBanner>
        )}

        {/* Group 4: Single Primary CTA in bottom thumb zone */}
        <div className="space-y-3">
          {alternativo && (
            <PrimaryButton icon="door_front" onClick={handleSelectAlternativo}>
              Elegir Cubículo {alternativo.numero} libre
            </PrimaryButton>
          )}
          <TextButton icon="schedule" onClick={() => onNavigate('01')}>
            Elegir otro bloque horario
          </TextButton>
        </div>

        <DemoFooter />
      </div>
    </div>
  );
};
