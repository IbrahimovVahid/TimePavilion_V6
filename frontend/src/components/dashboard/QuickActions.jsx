import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { TrendingUp, CheckSquare, Calendar, Clock, Users } from 'lucide-react';

import { useTranslation } from 'react-i18next';

const QuickActions = ({ activeTasksCount, todayScheduleCount, teamMembersCount }) => {
    const navigate = useNavigate();
    const { t } = useTranslation();

    const actions = [
        {
            label: t('dashboard.manageTasks'),
            path: '/task-v2',
            icon: CheckSquare,
            color: 'bg-[#6078EA]',
            meta: `${activeTasksCount} ${t('dashboard.activeSuffix')}`
        },
        {
            label: t('dashboard.viewSchedule'),
            path: '/schedule',
            icon: Calendar,
            color: 'bg-[#481619]',
            meta: `${todayScheduleCount} ${t('dashboard.todaySuffix')}`
        },
        {
            label: t('timeTracking.title'),
            path: '/time-tracking',
            icon: Clock,
            color: 'bg-[#6078EA]',
            meta: t('dashboard.teamOverview')
        },
        {
            label: t('team.title'),
            path: '/team',
            icon: Users,
            color: 'bg-[#481619]',
            meta: `${teamMembersCount} ${t('dashboard.membersSuffix')}`
        }
    ];

    return (
        <Card className="border-0 shadow-lg h-full">
            <CardHeader className="border-b bg-[#E0DDD2]/30 p-6">
                <CardTitle className="flex items-center gap-2 text-[#481619]">
                    <TrendingUp className="w-5 h-5" />
                    {t('dashboard.quickActions')}
                </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
                <div className="grid grid-cols-2 gap-4 h-full">
                    {actions.map((action, index) => (
                        <button
                            key={index}
                            onClick={() => navigate(action.path)}
                            className={`p-6 ${action.color} rounded-xl text-white hover:shadow-xl transition-all hover:scale-105 text-left group relative overflow-hidden`}
                        >
                            {/* Subtle background pattern/gradient */}
                            <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full blur-xl -mr-10 -mt-10 pointer-events-none group-hover:scale-150 transition-transform duration-500" />

                            <action.icon className="w-8 h-8 mb-3 text-white/90 group-hover:text-white transition-colors" />
                            <div className="font-bold text-lg leading-tight mb-1">{action.label}</div>
                            <div className="text-xs text-white/70 font-medium">{action.meta}</div>
                        </button>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
};

export default QuickActions;
