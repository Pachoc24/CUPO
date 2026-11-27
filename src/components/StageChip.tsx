import React from 'react';

interface StageChipProps {
  step: number;
  name: string;
}

export const StageChip: React.FC<StageChipProps> = ({ step, name }) => {
  return (
    <div className="flex justify-start">
      <span className="inline-flex items-center px-3 py-1.5 rounded-[10px] bg-[#E8F2FF] border border-[#1557A0]/25 text-[#1557A0] text-[12px] leading-[16px] font-semibold whitespace-nowrap">
        {`Etapa ${step} de 6 · ${name}`}
      </span>
    </div>
  );
};
