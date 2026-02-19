import React from 'react';
import { Card, CardContent } from '../ui/card';

const StatCard = ({ title, value, icon: Icon, color, description, trend, onClick, className }) => {
    // Extract base color from the background class (e.g., 'bg-[#481619]' -> '#481619')
    // This is a naive extraction for styling purposes if needed, but we can rely on classes.
    // We'll use the 'color' prop directly for the icon background.

    // Determine light background and text color based on the input color class
    // Since we're using arbitrary values like bg-[#481619], we can't easily derive bg-opacity.
    // We'll map them manually or use a helper if we had one.
    // For now, let's assume 'color' is the full class string for the icon circle background.

    // To make it look good, we need the light variant.
    // If color is 'bg-[#481619]', light is 'bg-[#481619]/10'.
    // We can just append '/10' to the color class string if it's an arbitrary value class.
    // But 'bg-blue-500' -> 'bg-blue-500/10' works too in Tailwind JIT.

    const lightColorClass = `${color}/10`;
    const textColorClass = color.replace('bg-', 'text-');

    return (
        <Card
            onClick={onClick}
            className={`border-[#E0DDD2] shadow-sm hover:shadow-md transition-all duration-300 group overflow-hidden relative cursor-pointer hover:-translate-y-1 ${className || ''}`}
        >
            <div className={`absolute top-0 left-0 w-1 h-full ${color}`} />
            <CardContent className="p-6">
                <div className="flex justify-between items-start mb-4">
                    <div className={`p-3 rounded-xl ${lightColorClass} ${textColorClass}`}>
                        <Icon className="w-6 h-6" />
                    </div>
                    {trend && (
                        <div className={`text-xs font-bold px-2.5 py-1 rounded-full ${lightColorClass} ${textColorClass}`}>
                            {trend}
                        </div>
                    )}
                </div>
                <div className="space-y-1">
                    <h3 className="text-sm font-medium text-[#481619]/60 uppercase tracking-wide">{title}</h3>
                    <div className="text-3xl font-bold text-[#481619] tabular-nums">{value}</div>
                    <p className="text-xs text-[#481619]/40">{description}</p>
                </div>
            </CardContent>
        </Card>
    );
};

export default StatCard;
