import React, { useState } from 'react';
import { ChevronRight, ChevronDown, MoreVertical, Pencil, Trash2, Plus } from 'lucide-react';
import { Button } from '../ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import SortableTaskItem from './SortableTaskItem';

const DroppableColumn = ({ id, title, tasks, status, onTaskClick, onUpdateTask, onAddTask, showAddButton, onDeleteTask, searchQuery }) => {
    const { setNodeRef } = useDroppable({
        id: id,
    });

    // Modern Header Styles
    // Using simple, clean text with pill badges.
    let listHeaderStyle = "";
    let countBadgeStyle = "";

    if (status === 'todo') {
        listHeaderStyle = "text-gray-700";
        countBadgeStyle = "bg-gray-200 text-gray-700";
    } else if (status === 'progress' || status === 'in-progress') {
        listHeaderStyle = "text-amber-700";
        countBadgeStyle = "bg-amber-100 text-amber-700";
    } else { // done
        listHeaderStyle = "text-emerald-700";
        countBadgeStyle = "bg-emerald-100 text-emerald-700";
    }

    return (
        <div ref={setNodeRef} className="flex-1 min-w-[300px] flex flex-col h-full">
            {/* Header */}
            <div className={`flex items-center justify-between mb-4 px-1`}>
                <div className="flex items-center gap-2">
                    <h4 className={`text-sm font-bold uppercase tracking-wide ${listHeaderStyle}`}>
                        {title}
                    </h4>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${countBadgeStyle}`}>
                        {tasks.length}
                    </span>
                </div>
            </div>

            {/* List Area */}
            <div className="flex-1 bg-gray-50/50 rounded-xl p-2 border border-gray-100/50 flex flex-col min-h-[150px]">
                <div className="flex-1 space-y-3">
                    <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                        {tasks.map(task => (
                            <SortableTaskItem
                                key={task.id}
                                task={task}
                                onTaskClick={onTaskClick}
                                onUpdateTask={onUpdateTask}
                                onDeleteTask={onDeleteTask}
                                searchQuery={searchQuery}
                            />
                        ))}
                    </SortableContext>

                    {/* Empty State */}
                    {tasks.length === 0 && !showAddButton && (
                        <div className="flex items-center justify-center text-gray-300 text-sm italic py-8">
                            No tasks
                        </div>
                    )}
                </div>

                {/* Bottom Add Task Button - Ghost Style at Bottom of List */}
                {showAddButton && (
                    <button
                        onClick={onAddTask}
                        className="w-full mt-4 py-3 flex items-center justify-center gap-2 text-sm font-medium text-gray-400 hover:text-gray-700 hover:bg-gray-100/80 rounded-lg transition-all border border-transparent hover:border-gray-200/50"
                    >
                        <Plus className="w-4 h-4" />
                        Add New Task
                    </button>
                )}
            </div>
        </div>
    );
};

const WorkStream = ({ stream, tasks, onAddTask, onEditStream, onDeleteStream, onTaskClick, onUpdateTask, onDeleteTask, expandAllTrigger, collapseAllTrigger, searchQuery }) => {
    const [isCollapsed, setIsCollapsed] = useState(false);

    // Handle "Expand All"
    React.useEffect(() => {
        if (expandAllTrigger > 0) {
            setIsCollapsed(false);
        }
    }, [expandAllTrigger]);

    // Handle "Collapse All"
    React.useEffect(() => {
        if (collapseAllTrigger > 0) {
            setIsCollapsed(true);
        }
    }, [collapseAllTrigger]);

    // Filter tasks by status for columns (Case Insensitive & Safer)
    const normalizeStatus = (s) => (s || 'todo').toLowerCase().replace('_', '-').replace(' ', '-');

    const todoTasks = tasks.filter(t => {
        const s = normalizeStatus(t.status);
        return s === 'todo' || s === 'pending' || s === 'open';
    });

    const progressTasks = tasks.filter(t => {
        const s = normalizeStatus(t.status);
        return s === 'progress' || s === 'in-progress' || s === 'doing';
    });

    const doneTasks = tasks.filter(t => {
        const s = normalizeStatus(t.status);
        return s === 'done' || s === 'completed' || s === 'closed';
    });

    // 🚨 SAFETY NET: Catch any tasks that fell through the cracks
    const uncategorizedTasks = tasks.filter(t => {
        const s = normalizeStatus(t.status);
        const inTodo = s === 'todo' || s === 'pending' || s === 'open';
        const inProgress = s === 'progress' || s === 'in-progress' || s === 'doing';
        const inDone = s === 'done' || s === 'completed' || s === 'closed';
        return !inTodo && !inProgress && !inDone;
    });

    // Append uncategorized to Todo
    const finalTodoTasks = [...todoTasks, ...uncategorizedTasks];

    // Calculate overall progress
    const totalTasks = tasks.length;
    const completedTasks = doneTasks.length;
    const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-6 overflow-hidden transition-all hover:shadow-md">
            {/* Standardized Stream Header (Matches ProjectTimeline) */}
            <div className="relative pt-5 pb-3 px-6 flex flex-col gap-3 bg-white border-b border-[#481619]/5">

                <div className="flex items-center justify-between">
                    {/* Left: Title Area */}
                    <div className="flex items-center gap-3">
                        {/* Collapse Toggle */}
                        <button
                            className="p-1 -ml-2 rounded text-[#481619]/40 hover:text-[#481619] hover:bg-[#481619]/5 transition-all"
                            onClick={() => setIsCollapsed(!isCollapsed)}
                        >
                            {isCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </button>

                        <div className="flex items-center gap-3">
                            <h3
                                className="text-lg font-bold text-[#481619] cursor-pointer"
                                onClick={() => setIsCollapsed(!isCollapsed)}
                            >
                                {stream.title}
                            </h3>
                            <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                                {tasks.length} tasks
                            </span>
                        </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-4">
                        {/* Progress Bar - Pill Style */}
                        <div className="flex items-center gap-2">
                            <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-[#10B981] transition-all duration-500 rounded-full"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                            <span className="text-[10px] font-bold text-gray-400 w-8 text-right">
                                {Math.round(progress)}%
                            </span>
                        </div>

                        {(onEditStream && onDeleteStream) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-6 w-6 text-gray-300 hover:text-[#481619]">
                                        <MoreVertical className="w-4 h-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => onEditStream(stream)}>
                                        <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={() => onDeleteStream(stream.id)}
                                        className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                    >
                                        <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </div>
            </div>

            {/* Kanban Columns */}
            {!isCollapsed && (
                <div className="p-5 bg-white">
                    <div className="flex gap-6 overflow-x-auto pb-2">
                        <DroppableColumn
                            id={`${stream.id}-todo`}
                            title="To Do"
                            tasks={finalTodoTasks}
                            status="todo"
                            onTaskClick={onTaskClick}
                            onUpdateTask={onUpdateTask}
                            showAddButton={true}
                            onAddTask={() => onAddTask(stream.id)}
                            onDeleteTask={onDeleteTask}
                            searchQuery={searchQuery}
                        />

                        <DroppableColumn
                            id={`${stream.id}-progress`}
                            title="In Progress"
                            tasks={progressTasks}
                            status="progress"
                            onTaskClick={onTaskClick}
                            onUpdateTask={onUpdateTask}
                            onDeleteTask={onDeleteTask}
                            searchQuery={searchQuery}
                        />

                        <DroppableColumn
                            id={`${stream.id}-done`}
                            title="Done"
                            tasks={doneTasks}
                            status="done"
                            onTaskClick={onTaskClick}
                            onUpdateTask={onUpdateTask}
                            onDeleteTask={onDeleteTask}
                            searchQuery={searchQuery}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default WorkStream;
