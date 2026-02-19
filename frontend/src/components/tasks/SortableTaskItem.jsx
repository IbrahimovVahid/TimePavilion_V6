import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import TaskItem from './TaskItem';

const SortableTaskItem = ({ task, onTaskClick, onUpdateTask, onDeleteTask, searchQuery }) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: task.id, data: { task } });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
            <TaskItem task={task} onTaskClick={onTaskClick} onUpdate={onUpdateTask} onDelete={onDeleteTask} searchQuery={searchQuery} />
        </div>
    );
};

export default SortableTaskItem;
