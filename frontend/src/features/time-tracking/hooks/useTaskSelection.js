import { useState, useEffect } from 'react';
import { taskAPI } from '../../../services/api';
import { taskV2API } from '../../../services/taskV2Firebase';

export const useTaskSelection = (userId) => {
    const [tasks, setTasks] = useState([]);
    const [statuses, setStatuses] = useState([]);
    const [streams, setStreams] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTaskIds, setSelectedTaskIds] = useState([]);

    // Load data from Task V2 collections
    useEffect(() => {
        const loadData = async () => {
            setLoading(true);
            try {
                // Fetch tasks, statuses, and workstreams from V2 sources
                const [loadedTasks, loadedStatuses, loadedStreams] = await Promise.all([
                    taskV2API.getAllTasks(),
                    taskAPI.getStatuses(), // Statuses are still global across both
                    taskV2API.getAllWorkstreams()
                ]);

                // Map tasks to include display titles if needed
                setTasks(loadedTasks || []);
                setStatuses(loadedStatuses || []);
                setStreams(loadedStreams || []);
            } catch (error) {
                console.error("Error loading tasks via TaskV2 API:", error);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [userId]);

    const toggleTaskSelection = (taskId) => {
        setSelectedTaskIds(prev => {
            if (prev.includes(taskId)) {
                return prev.filter(id => id !== taskId);
            } else {
                return [...prev, taskId];
            }
        });
    };

    const selectTasks = (taskIds) => {
        setSelectedTaskIds(taskIds);
    };

    const clearSelection = () => {
        setSelectedTaskIds([]);
    };

    // Recursive helper to check if any child of a node is selected
    const hasSelectedDescendant = (item, selectedIds) => {
        if (!item.subtasks) return false;
        for (const sub of item.subtasks) {
            if (selectedIds.includes(sub.id)) return true;
            if (hasSelectedDescendant(sub, selectedIds)) return true;
        }
        return false;
    };

    const getSelectedTasks = () => {
        // Find all selected tasks/subtasks
        const allMatching = [];
        // Helper: rootId is null for top-level tasks, and passed down for subtasks
        const traverse = (items, parentTitles = [], rootId = null) => {
            items.forEach(item => {
                const title = item.title || item.text || 'Untitled';
                const currentPath = [...parentTitles, title];

                // If we are at the top level (rootId is null), then THIS item is the root for itself and its children
                const currentRootId = rootId || item.id;

                if (selectedTaskIds.includes(item.id)) {
                    // Check if this item has any of its children selected
                    if (!hasSelectedDescendant(item, selectedTaskIds)) {
                        allMatching.push({
                            ...item,
                            displayTitle: currentPath.join(' > '),
                            rootTaskId: currentRootId,
                            isSubtask: !!rootId
                        });
                    }
                }
                if (item.subtasks && item.subtasks.length > 0) {
                    // Pass the currentRootId down to children
                    traverse(item.subtasks, currentPath, currentRootId);
                }
            });
        };

        traverse(tasks);
        return allMatching;
    };

    return {
        tasks,
        statuses,
        streams,
        loading,
        selectedTaskIds,
        toggleTaskSelection,
        selectTasks,
        clearSelection,
        getSelectedTasks
    };
};
