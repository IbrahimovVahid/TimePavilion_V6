import React from 'react';
import { Clock, User, CalendarDays } from 'lucide-react';
import { format } from 'date-fns';

const TaskCardPreview = ({ task }) => {
    // Priority colors (matching TaskItem)
    const priorityColors = {
        high: 'bg-red-50 text-red-600 border-red-100',
        medium: 'bg-amber-50 text-amber-600 border-amber-100',
        low: 'bg-green-50 text-green-600 border-green-100'
    };

    return (
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-lg rotate-2 cursor-grabbing w-[300px]">
            {/* Header */}
            <div className="flex justify-between items-start mb-3">
                <h4 className="text-base font-bold text-gray-900 leading-tight">
                    {task.title}
                </h4>
            </div>

            {/* Subtasks Progress */}
            {task.subtasks && task.subtasks.length > 0 && (() => {
                // Recursive progress calculation (Leaf nodes only)
                const getProgressStats = (items) => {
                    let total = 0;
                    let completed = 0;
                    items.forEach(item => {
                        if (item.subtasks && item.subtasks.length > 0) {
                            // If has children, don't count self, count children
                            const stats = getProgressStats(item.subtasks);
                            total += stats.total;
                            completed += stats.completed;
                        } else {
                            // Leaf node
                            total++;
                            if (item.completed) completed++;
                        }
                    });
                    return { total, completed };
                };

                const { total, completed } = getProgressStats(task.subtasks);
                const progress = total > 0 ? (completed / total) * 100 : 0;

                return (
                    <div className="mb-4">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-green-500 rounded-full"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                            <span className="text-[10px] text-gray-400 font-medium">{Math.round(progress)}%</span>
                        </div>
                    </div>
                );
            })()}

            {/* Footer */}
            <div className="flex items-center justify-between mt-auto pt-3 border-t border-gray-50/50">
                <div className="flex items-center gap-2">
                    {task.priority && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${priorityColors[task.priority] || priorityColors.medium}`}>
                            {task.priority}
                        </span>
                    )}

                    {task.dueDate && (
                        <div className={`flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-md ${new Date(task.dueDate) < new Date() ? 'text-red-600 bg-red-50 border border-red-200' : 'text-[#481619] bg-[#481619]/8 border border-[#481619]/15'}`}>
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>{format(new Date(task.dueDate), 'MMM d, yyyy')}</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {task.assignedToName ? (
                        <div className="flex items-center gap-1.5 bg-gray-50 pl-1 pr-2 py-0.5 rounded-full border border-gray-100">
                            <div className="w-5 h-5 rounded-full bg-white text-gray-600 flex items-center justify-center border border-gray-100 shadow-sm">
                                <User className="w-3 h-3" />
                            </div>
                            <span className="text-[10px] font-medium text-gray-600 max-w-[80px] truncate">
                                {task.assignedToName}
                            </span>
                        </div>
                    ) : (
                        <div className="w-6 h-6 rounded-full bg-gray-50 text-gray-300 flex items-center justify-center border border-dashed border-gray-200">
                            <User className="w-3 h-3" />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default TaskCardPreview;
