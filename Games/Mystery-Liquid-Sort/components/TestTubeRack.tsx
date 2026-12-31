import React, { ReactNode } from 'react';
import { publicAsset } from '../utils/backgrounds';

interface TestTubeRackProps {
  children: ReactNode;
}

/**
 * Aesthetic alchemist apothecary mahogany & brushed-brass test tube rack shelf.
 */
export const TestTubeRack: React.FC<TestTubeRackProps> = ({ children }) => {
  const rackWoodUrl = publicAsset('rack-wood.jpg');

  return (
    <div className="relative flex flex-col items-center pt-8">
      {/* Test Tubes in this row */}
      <div className="relative z-10 flex items-end justify-center gap-x-4 md:gap-x-6 pb-2">
        {children}
      </div>

      {/* Mahogany & Molten-Brass Alchemist Rack Base */}
      <div
        className="relative w-full max-w-md h-4.5 rounded-full border-t border-amber-300/60 border-b border-black/80 shadow-[0_8px_22px_rgba(0,0,0,0.8),0_0_18px_rgba(245,196,81,0.14)] flex items-center justify-between px-3 pointer-events-none -mt-1 z-0 bg-cover bg-center overflow-hidden"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(245,196,81,0.16) 0%, rgba(12,8,6,0.35) 55%, rgba(4,4,10,0.72) 100%), url("${rackWoodUrl}")`,
        }}
      >
        {/* Brass rivet studs & inlaid gold rail */}
        <span className="w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-600 border border-amber-100/50 shadow-sm flex-shrink-0" />
        <div className="flex-1 mx-2.5 h-[1.5px] bg-gradient-to-r from-amber-300/20 via-amber-200/65 to-amber-300/20 rounded-full" />
        <span className="w-2 h-2 rounded-full bg-gradient-to-br from-amber-200 to-amber-600 border border-amber-100/50 shadow-sm flex-shrink-0" />
      </div>
    </div>
  );
};
