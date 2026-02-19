import React, { useState } from 'react';
import { Clock, User, MoreHorizontal, Plus, Trash2, CalendarDays } from 'lucide-react';
import { format } from 'date-fns';
import SubtaskList from './SubtaskList';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

const TaskItem = ({ task, onTaskClick, onUpdate, onDelete, searchQuery }) => {
    const [isSubtasksExpanded, setIsSubtasksExpanded] = useState(true); // Default to expanded to show subtasks
    const [isAddingSubtask, setIsAddingSubtask] = useState(false);
    const [newSubtaskText, setNewSubtaskText] = useState('');

    // Priority colors - softer, more modern pastel-like backgrounds
    const priorityColors = {
        high: 'bg-red-50 text-red-600 border-red-100',
        medium: 'bg-amber-50 text-amber-600 border-amber-100',
        low: 'bg-green-50 text-green-600 border-green-100'
    };

    const isCompleted = task.status === 'completed' || task.status === 'done';
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];

    // Recursive function to count total and completed subtasks (Leaf nodes only)
    const getProgressStats = (items) => {
        if (!Array.isArray(items)) return { total: 0, completed: 0 };

        let total = 0;
        let completed = 0;

        items.forEach(item => {
            if (item && item.subtasks && Array.isArray(item.subtasks) && item.subtasks.length > 0) {
                // If has children, don't count self, count children
                const { total: subTotal, completed: subCompleted } = getProgressStats(item.subtasks);
                total += subTotal;
                completed += subCompleted;
            } else {
                // Leaf node
                total++;
                if (item && item.completed) completed++;
            }
        });

        return { total, completed };
    };

    const { total: totalSubtasks, completed: completedSubtasksCount } = getProgressStats(subtasks);
    const progress = totalSubtasks > 0 ? (completedSubtasksCount / totalSubtasks) * 100 : 0;

    const handleAddSubtask = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!newSubtaskText.trim()) return;

        // Atomic update for root subtasks
        const newSubtask = {
            id: Date.now(),
            text: newSubtaskText,
            completed: false,
            subtasks: []
        };

        // Pass 'null' as path to indicate root-level update on the task
        // We pass { addSubtask: ... } so TaskV2 knows to APPEND, not replace
        onUpdate(task.id, null, {
            addSubtask: newSubtask
        });

        setNewSubtaskText('');
        setIsAddingSubtask(false);
    };

    const handleSubtaskUpdate = (path, changes) => {
        onUpdate(task.id, path, changes);
    };

    // Handler for delete
    const handleDeleteClick = (e) => {
        e.stopPropagation(); // Prevent card click
        if (onDelete) onDelete(task.id);
    };

    return (
        <div
            onClick={(e) => {
                if (e.defaultPrevented) return;
                onTaskClick(task);
            }}
            className="group relative bg-white border border-gray-200 rounded-xl p-4 mb-3 shadow-sm hover:shadow-md hover:border-gray-300 transition-all duration-200 cursor-default"
        >
            {/* 1. Header: Title & More Menu */}
            <div className="flex justify-between items-start mb-3">
                <h4 className={`text-base font-bold text-gray-900 leading-tight ${isCompleted ? 'line-through opacity-60' : ''}`}>
                    {task.title}
                </h4>

                <div onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-gray-400 hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                <MoreHorizontal className="w-4 h-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                onClick={handleDeleteClick}
                                className="text-red-600 focus:text-red-600 focus:bg-red-50"
                            >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete Task
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* 2. Body: Description (Truncated) - Optional */}
            {task.description && (
                <p className="text-xs text-gray-500 mb-3 line-clamp-2">
                    {task.description}
                </p>
            )}

            {/* 3. Subtasks Section (Visible on Card) */}
            {(subtasks.length > 0 || isAddingSubtask) && (
                <div className="mb-4">
                    {/* Progress Bar */}
                    <div className="flex items-center gap-2 mb-2">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-green-500 rounded-full transition-all duration-300"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        <span className="text-[10px] text-gray-400 font-medium">{Math.round(progress)}%</span>
                    </div>

                    {/* Subtask List (Limit to first 3 to prevent huge cards, user can expand) */}
                    <div className="space-y-1">
                        <SubtaskList
                            subtasks={subtasks.slice(0, 3)}
                            onUpdate={handleSubtaskUpdate}
                            hideAddButton={true}
                            searchQuery={searchQuery}
                        />
                        {subtasks.length > 3 && (
                            <div className="text-[10px] text-gray-400 pl-6 pt-1">
                                + {subtasks.length - 3} more subtasks...
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* 4. Add Subtask Input (Bottom of Card) */}
            {isAddingSubtask ? (
                <div className="mb-3 pl-1">
                    <input
                        autoFocus
                        type="text"
                        className="w-full text-xs border-b border-gray-300 focus:border-[#481619] outline-none bg-transparent px-1 py-1"
                        placeholder="Type subtask..."
                        value={newSubtaskText}
                        onChange={(e) => setNewSubtaskText(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddSubtask(e);
                            if (e.key === 'Escape') setIsAddingSubtask(false);
                        }}
                        onBlur={() => {
                            if (!newSubtaskText.trim()) setIsAddingSubtask(false);
                        }}
                    />
                </div>
            ) : (
                <button
                    className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-[#481619] transition-colors mb-3 px-1"
                    onClick={(e) => {
                        e.stopPropagation();
                        setIsAddingSubtask(true);
                    }}
                >
                    <Plus className="w-3.5 h-3.5" /> Add subtask
                </button>
            )}

            {/* 5. Footer: Meta Info (Priority, Date, Assignee) */}
            <div className="flex items-center justify-between mt-auto pt-3 border-t border-gray-50/50">
                <div className="flex items-center gap-2">
                    {/* Priority (Bottom Left) */}
                    {task.priority && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${priorityColors[task.priority] || priorityColors.medium}`}>
                            {task.priority}
                        </span>
                    )}

                    {/* Date */}
                    {task.dueDate && (
                        <div className={`flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-md ${new Date(task.dueDate) < new Date() && !isCompleted ? 'text-red-600 bg-red-50 border border-red-200' : 'text-[#481619] bg-[#481619]/8 border border-[#481619]/15'}`}>
                            <CalendarDays className="w-3.5 h-3.5" />
                            <span>{format(new Date(task.dueDate), 'MMM d, yyyy')}</span>
                        </div>
                    )}
                </div>

                {/* Assignee (Bottom Right - sleek icon) */}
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
                        <div className="w-6 h-6 rounded-full bg-gray-50 text-gray-300 flex items-center justify-center border border-dashed border-gray-200" title="Unassigned">
                            <User className="w-3 h-3" />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default TaskItem;
