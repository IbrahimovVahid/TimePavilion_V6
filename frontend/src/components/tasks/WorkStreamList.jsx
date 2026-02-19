import React from 'react';
import WorkStream from './WorkStream';

const WorkStreamList = ({ streams, tasks, onAddTask, onEditStream, onDeleteStream, onTaskClick, onUpdateTask, onDeleteTask, expandAllTrigger, collapseAllTrigger, searchQuery }) => {
    // Helper for robust ID matching
    const idsMatch = (id1, id2) => String(id1).trim().toLowerCase() === String(id2).trim().toLowerCase();

    // 1. Identify tasks that belong to the "General" bucket (no streamId or invalid streamId)
    const generalTasks = tasks.filter(task => {
        if (!task.streamId) return true;
        // Check if streamId matches ANY known stream (robustly)
        return !streams.some(s => idsMatch(s.id, task.streamId));
    });

    return (
        <div className="space-y-6">
            {streams.map(stream => {
                // Filter tasks for this specific stream (robustly)
                const streamTasks = tasks.filter(task => task.streamId && idsMatch(task.streamId, stream.id));

                return (
                    <WorkStream
                        key={stream.id}
                        stream={stream}
                        tasks={streamTasks}
                        onAddTask={onAddTask}
                        onEditStream={onEditStream}
                        onDeleteStream={onDeleteStream}
                        onTaskClick={onTaskClick}
                        onUpdateTask={onUpdateTask}
                        onDeleteTask={onDeleteTask}
                        expandAllTrigger={expandAllTrigger}
                        collapseAllTrigger={collapseAllTrigger}
                        searchQuery={searchQuery}
                    />
                );
            })}

            {/* General/Unassigned Bucket */}
            {generalTasks.length > 0 && (
                <WorkStream
                    key="unassigned-stream"
                    stream={{ id: 'unassigned', title: 'Unassigned / General', phase: 'General' }}
                    tasks={generalTasks}
                    onAddTask={() => onAddTask(null)}
                    onEditStream={null}
                    onDeleteStream={null}
                    onTaskClick={onTaskClick}
                    onUpdateTask={onUpdateTask}
                    onDeleteTask={onDeleteTask}
                    expandAllTrigger={expandAllTrigger}
                    collapseAllTrigger={collapseAllTrigger}
                    searchQuery={searchQuery}
                    isUnassigned
                />
            )}

            {streams.length === 0 && generalTasks.length === 0 && (
                <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-[#481619]/20">
                    <p className="text-[#481619]/40 font-medium">No work streams or tasks found.</p>
                </div>
            )}
        </div>
    );
};

export default WorkStreamList;
