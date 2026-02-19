import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Calendar } from 'lucide-react';

const UpcomingShifts = ({ todaySchedule, user }) => {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[#481619]">
                    <Calendar className="w-5 h-5 text-[#6078EA]" />
                    Today's Schedule
                </CardTitle>
            </CardHeader>
            <CardContent>
                {todaySchedule.length > 0 ? (
                    <div className="space-y-3">
                        {todaySchedule.map((schedule) => {
                            const isCurrentUser = schedule.employeeId === user.id;
                            return (
                                <div
                                    key={schedule.id}
                                    className={`flex items-center justify-between p-4 rounded-lg transition-colors ${isCurrentUser
                                        ? 'bg-gradient-to-r from-[#6078EA]/10 to-[#6078EA]/5 border-2 border-[#6078EA]/30 shadow-sm'
                                        : 'bg-[#E0DDD2]/20 hover:bg-[#E0DDD2]/40'
                                        }`}
                                >
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <p className="font-semibold text-[#481619]">{schedule.employeeName}</p>
                                            {isCurrentUser && (
                                                <span className="text-xs bg-[#6078EA] text-white px-2 py-1 rounded-full font-medium">
                                                    You
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-[#481619]/60">{schedule.position || schedule.location}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className={`font-medium ${isCurrentUser ? 'text-[#6078EA]' : 'text-[#481619]'}`}>
                                            {schedule.startTime} - {schedule.endTime}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="text-center py-8 text-gray-400">
                        <Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        <p>No shifts scheduled for today</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default UpcomingShifts;
