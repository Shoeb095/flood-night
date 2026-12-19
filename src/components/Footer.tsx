import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useFlood } from '../context/FloodContext';

export const Footer: React.FC = () => {
  const { resetDemoData } = useFlood();
  const [justReset, setJustReset] = useState(false);

  const handleReset = () => {
    resetDemoData();
    setJustReset(true);
    window.setTimeout(() => setJustReset(false), 2000);
  };

  return (
    <footer className="mt-6 border-t border-[#E6E2DA] bg-[#FFFFFF] safe-bottom">
      <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11.5px] text-[#5C6460]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display font-semibold text-[#1E2321]">Flood Night</span>
          <span className="text-[#D3CEC3]">/</span>
          <span>Hyderabad Civic Crisis Intelligence &amp; Human-in-the-Loop Dispatch</span>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E6E2DA] bg-[#FAF8F4] hover:bg-[#FFFFFF] hover:border-[#4A6B5D]/50 text-[11px] font-medium text-[#5C6460] hover:text-[#1E2321] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A6B5D] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" strokeWidth={1.65} />
          <span>{justReset ? 'Demo Data Restored' : 'Reset Demo Data'}</span>
        </button>
      </div>
    </footer>
  );
};
