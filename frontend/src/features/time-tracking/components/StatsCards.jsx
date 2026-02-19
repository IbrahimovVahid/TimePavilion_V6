import React from 'react';
import { Card, CardContent } from '../../../components/ui/card';
import { Clock, Zap, Coffee, CheckCircle2 } from 'lucide-react';

const StatsCard = ({ title, value, icon: Icon }) => (
    <Card className="border-0 shadow-sm bg-white overflow-hidden hover:shadow-md transition-all group">
        <CardContent className="p-5 flex items-center justify-between">
            <div className="space-y-1">
                <p className="text-[10px] font-bold text-[#481619]/60 uppercase tracking-wider">{title}</p>
                <p className="text-2xl font-bold text-[#481619]">{value}</p>
            </div>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-[#F5F4F0] group-hover:bg-[#481619] transition-colors duration-300`}>
                <Icon className={`w-5 h-5 text-[#481619] group-hover:text-[#E0DDD2] transition-colors duration-300`} />
            </div>
        </CardContent>
    </Card>
);

const StatsCards = ({ stats, onCardClick }) => {
    // Helper to format: If value is 0, show "0m", else format nicely
    const format = (val) => {
        if (!val || val === 0) return '0m';
        const hours = Math.floor(val);
        const mins = Math.round((val - hours) * 60);
        if (hours === 0) return `${mins}m`;
        return `${hours}h ${mins}m`;
    };

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard
                title="Today's Hours"
                value={format(stats.today)}
                icon={Clock}
            />
            <StatsCard
                title="This Week"
                value={format(stats.week)}
                icon={Zap}
            />
            <StatsCard
                title="This Month"
                value={format(stats.month)}
                icon={Coffee}
            />
            <StatsCard
                title="This Year"
                value={format(stats.year)}
                icon={CheckCircle2}
            />
        </div>
    );
};

export default StatsCards;
