import React from 'react';
import { Order } from '../types';
import { CheckCircle2, Lock } from 'lucide-react';

interface TargetAreaProps {
  orders: Order[];
}

export const TargetArea: React.FC<TargetAreaProps> = ({ orders }) => {
  const completedCount = orders.filter(o => o.isCompleted).length;

  return (
    <div className="mls-orders w-full flex flex-col items-center mb-2 md:mb-3 px-3 md:px-4">
      {/* Header - Obsidian & Molten-Gold Card */}
      <div className="w-full max-w-lg flex justify-between items-center mb-1.5 mls-glass-card rounded-xl px-3.5 py-1.5">
        <span className="text-amber-200/95 text-xs md:text-sm font-black tracking-[0.14em] drop-shadow-md">
          委託藥單
        </span>
        <div className="flex items-center gap-1.5 bg-black/45 rounded-lg px-2 py-0.5 border border-amber-300/25">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
          <span className="text-amber-100 font-mono font-bold text-xs md:text-sm tabular-nums">
            {completedCount} / {orders.length}
          </span>
        </div>
      </div>

      {/* Orders Shelf */}
      <div className="w-full max-w-lg mls-glass-card rounded-2xl p-2.5 md:p-3">
        <div className="flex justify-center items-center gap-2.5 md:gap-3 min-h-[3.8rem] md:min-h-[4.5rem]">
          {orders.map((order) => {
            return (
              <div key={order.id} className="relative group">
                {/* Order Vessel Container */}
                <div
                  className={`
                    relative w-12 h-16 md:w-14 md:h-20 rounded-xl flex flex-col items-center justify-end overflow-hidden transition-all duration-500
                    ${order.isCompleted
                      ? 'bg-gradient-to-b from-amber-400/20 via-slate-900/60 to-amber-500/20 shadow-[0_0_18px_rgba(245,196,81,0.3)] scale-100 opacity-100 border-2 border-amber-300/70'
                      : order.isLocked
                        ? 'bg-black/35 border border-white/10 opacity-55'
                        : 'bg-black/35 border-2 border-dashed opacity-95 shadow-inner'
                    }
                  `}
                  style={{
                    borderColor: !order.isLocked && !order.isCompleted ? order.color : undefined,
                    boxShadow:
                      !order.isLocked && !order.isCompleted
                        ? `0 0 14px ${order.color}33, inset 0 0 12px ${order.color}1f`
                        : undefined,
                  }}
                >
                  {/* LOCKED STATE */}
                  {order.isLocked && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Lock className="w-4 h-4 md:w-5 md:h-5 text-slate-400/55" />
                    </div>
                  )}

                  {/* UNLOCKED & INCOMPLETE: Requested Elixir Indicator */}
                  {!order.isCompleted && !order.isLocked && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <div
                        className="w-5 h-5 md:w-6 md:h-6 rounded-full mb-1 border border-white/50 animate-pulse"
                        style={{
                          backgroundColor: order.color,
                          boxShadow: `0 0 12px ${order.color}`,
                        }}
                      />
                      <span className="text-[9px] md:text-[10px] text-white/90 font-bold tracking-wider">
                        需要
                      </span>
                    </div>
                  )}

                  {/* COMPLETED STATE: Glowing Sealed Vial Icon */}
                  {order.isCompleted && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pt-2 z-10 animate-fade-in-up">
                      {/* Molten-Gold Cork */}
                      <div className="w-6 h-1.5 md:w-7 md:h-2 bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-500 rounded-sm absolute top-2.5 md:top-3 shadow-[0_0_8px_rgba(250,204,21,0.6)]" />
                      {/* Filled Vial */}
                      <div
                        className="w-5 h-8 md:w-6 md:h-10 rounded-b-lg rounded-t-sm mb-0.5 md:mb-1 border border-white/35 relative overflow-hidden"
                        style={{
                          backgroundColor: order.color,
                          boxShadow: `0 0 12px ${order.color}99`,
                        }}
                      >
                        <div className="absolute top-0.5 left-1 w-[2px] h-[80%] bg-white/60 rounded-full" />
                      </div>
                    </div>
                  )}

                  {/* Handle */}
                  <div
                    className={`absolute -top-3 w-8 h-6 rounded-full border-[2.5px] z-0 transition-colors
                      ${order.isCompleted ? 'border-amber-300/60' : 'opacity-20'}`}
                    style={{ borderColor: !order.isLocked && !order.isCompleted ? order.color : undefined }}
                  />
                </div>

                {/* Checkmark Overlay & Golden Star */}
                {order.isCompleted && (
                  <>
                    <div className="absolute -top-2 -right-1 text-xs text-amber-200 select-none pointer-events-none animate-bounce-short z-20 drop-shadow-[0_0_6px_rgba(250,204,21,0.85)]">
                      ✦
                    </div>
                    <div className="absolute -bottom-1.5 -right-1.5 md:-bottom-2 md:-right-2 bg-gradient-to-br from-emerald-400 to-teal-600 rounded-full text-white shadow-[0_0_10px_rgba(52,211,153,0.7)] z-20 border-2 border-[#080a16]">
                      <CheckCircle2 size={14} className="md:w-4 md:h-4" fill="currentColor" />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};