import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useFlood } from '../context/FloodContext';

export const Footer: React.FC = () => {
  const { resetDemoData, persistenceInfo } = useFlood();
  const [justReset, setJustReset] = useState(false);

  const handleReset = async () => {
    await resetDemoData();
    setJustReset(true);
    window.setTimeout(() => setJustReset(false), 2000);
  };

  return (
    <footer className="mt-6 border-t border-[#E6E2DA] dark:border-[#343D37] bg-[#FFFFFF] dark:bg-[#222925] safe-bottom">
      <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11.5px] text-[#5C6460] dark:text-[#A6B0A9]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display font-semibold text-[#1E2321] dark:text-[#F0F1EC]">
            Flood Night
          </span>
          <span className="text-[#D3CEC3] dark:text-[#343D37]">/</span>
          <span>Hyderabad Civic Crisis Intelligence &amp; Human-in-the-Loop Dispatch</span>
          <span className="text-[#D3CEC3] dark:text-[#343D37]">/</span>
          <span className="font-mono-tech text-[10.5px]">{persistenceInfo.label}</span>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E6E2DA] dark:border-[#343D37] bg-[#FAF8F4] dark:bg-[#171B19] hover:bg-[#FFFFFF] dark:hover:bg-[#28302B] hover:border-[#4A6B5D]/50 dark:hover:border-[#88A995]/50 text-[11px] font-medium text-[#5C6460] dark:text-[#A6B0A9] hover:text-[#1E2321] dark:hover:text-[#F0F1EC] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] dark:focus-visible:ring-[#88A995] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" strokeWidth={1.65} />
          <span>{justReset ? 'Demo Data Restored' : 'Reset Demo Data'}</span>
        </button>
      </div>
    </footer>
  );
};
