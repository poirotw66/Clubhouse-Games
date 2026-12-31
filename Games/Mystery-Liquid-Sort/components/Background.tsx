import React from 'react';
import { BackgroundConfig, resolveBackgroundUrl } from '../utils/backgrounds';

interface BackgroundProps {
    background: BackgroundConfig;
    /** Optional override image URL (e.g., alchemy-hero.jpg on the Home screen). */
    heroImageUrl?: string;
}

export const Background: React.FC<BackgroundProps> = ({ background, heroImageUrl }) => {
    const resolvedImage = heroImageUrl ?? resolveBackgroundUrl(background);
    const accent = background.accent ?? '#38bdf8';

    if (!heroImageUrl && background.type === 'gradient') {
        const { from, to, radial } = background.gradient!;

        return (
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
                {/* Base obsidian-tinted gradient */}
                <div
                    className="absolute inset-0"
                    style={{
                        background: `linear-gradient(165deg, ${from} 0%, ${to} 100%)`
                    }}
                />
                {/* Radial top glow */}
                {radial && (
                    <div
                        className="absolute top-0 left-0 right-0 h-[65%]"
                        style={{
                            background: `radial-gradient(ellipse at 50% 0%, ${radial.color}, transparent 72%)`
                        }}
                    />
                )}
                {/* Subtle bioluminescent ambient orbs */}
                <div
                    className="mls-ambient-orb absolute -top-24 -left-24 w-80 h-80 rounded-full opacity-20 blur-3xl"
                    style={{ background: accent }}
                />
                <div
                    className="mls-ambient-orb-slow absolute -bottom-28 -right-24 w-96 h-96 rounded-full opacity-15 blur-3xl"
                    style={{ background: '#f5c451' }}
                />
                {/* Arcane obsidian vignette for razor-sharp vial legibility */}
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'radial-gradient(circle at 50% 42%, transparent 32%, rgba(5, 6, 15, 0.72) 100%)'
                    }}
                />
            </div>
        );
    }

    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            {/* High-resolution illustrated apothecary scene */}
            <div
                className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-[1.02] transition-[background-image] duration-700"
                style={{
                    backgroundImage: resolvedImage ? `url("${resolvedImage}")` : undefined
                }}
            />
            {/* Scene readability tint */}
            <div
                className="absolute inset-0"
                style={{
                    backgroundColor: background.overlay ?? 'rgba(6, 8, 18, 0.5)'
                }}
            />
            {/* Top & bottom obsidian atmospheric scrims + luminous center focus */}
            <div
                className="absolute inset-0"
                style={{
                    background:
                        'linear-gradient(180deg, rgba(5,7,16,0.72) 0%, rgba(7,9,20,0.22) 28%, rgba(7,9,20,0.26) 72%, rgba(5,6,14,0.84) 100%)'
                }}
            />
            {/* Subtle bioluminescent edge halo keyed to the scene accent */}
            <div
                className="absolute inset-0 opacity-35"
                style={{
                    background: `radial-gradient(ellipse at 50% 18%, ${accent}33 0%, transparent 58%)`
                }}
            />
            <div
                className="absolute inset-0"
                style={{
                    background:
                        'radial-gradient(circle at 50% 46%, transparent 38%, rgba(4, 5, 13, 0.68) 100%)'
                }}
            />
        </div>
    );
};
