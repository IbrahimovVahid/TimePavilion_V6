import React from 'react';
import { Card, CardContent } from '../../../components/ui/card';
import { Clock } from 'lucide-react';

const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const TimerDisplay = ({ seconds, isWorking, isOnBreak }) => {
    return (
        <Card className="w-full max-w-md mx-auto mb-8 bg-white/50 backdrop-blur-sm border-white/20 shadow-xl">
            <CardContent className="flex flex-col items-center justify-center p-8">
                <div className={`text-6xl font-mono font-bold tracking-wider mb-4 ${isOnBreak ? 'text-amber-500' : isWorking ? 'text-green-600' : 'text-slate-400'
                    }`}>
                    {formatTime(seconds)}
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-500 uppercase tracking-widest font-semibold">
                    <Clock className="w-4 h-4" />
                    {isOnBreak ? 'On Break' : isWorking ? 'Working' : 'Ready to Start'}
                </div>
            </CardContent>
        </Card>
    );
};

export default TimerDisplay;
