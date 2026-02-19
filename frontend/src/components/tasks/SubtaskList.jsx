import React, { useState } from 'react';
import { ChevronRight, ChevronDown, Check, Plus, Trash2 } from 'lucide-react';

const SubtaskItem = ({ subtask, index, parentPath, onUpdate, depth = 0, searchQuery }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [isAddingSub, setIsAddingSub] = useState(false);
    const [newSubtaskText, setNewSubtaskText] = useState('');

    const currentPath = parentPath ? `${parentPath}.${index}` : `${index}`;
    const hasChildren = subtask.subtasks && Array.isArray(subtask.subtasks) && subtask.subtasks.length > 0;

    // Search Logic
    const isMatch = searchQuery && subtask.text && subtask.text.toLowerCase().includes(searchQuery.toLowerCase());

    // Recursive check if any children match (to auto-expand)
    const checkChildrenMatch = (items, query) => {
        if (!query || !items || !Array.isArray(items)) return false;
        return items.some(item =>
            (item.text && item.text.toLowerCase().includes(query.toLowerCase())) ||
            checkChildrenMatch(item.subtasks, query)
        );
    };

    const hasMatchingChild = searchQuery ? checkChildrenMatch(subtask.subtasks, searchQuery) : false;

    // React.useEffect to handle auto-expansion
    React.useEffect(() => {
        if (hasMatchingChild) {
            setIsExpanded(true);
        }
    }, [hasMatchingChild, searchQuery]);

    // HIDE if searching and neither self nor children match
    if (searchQuery && !isMatch && !hasMatchingChild) {
        return null;
    }


    const handleToggleComplete = (e) => {
        e.stopPropagation();
        onUpdate(currentPath, { completed: !subtask.completed });
    };

    const handleAddSubtask = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!newSubtaskText.trim()) return;

        onUpdate(currentPath, {
            addSubtask: {
                id: Date.now(),
                text: newSubtaskText,
                completed: false,
                subtasks: []
            }
        });
        setNewSubtaskText('');
        setIsAddingSub(false);
        setIsExpanded(true); // Auto expand to show new child
    };

    const handleDelete = (e) => {
        e.stopPropagation();
        if (window.confirm('Delete this subtask?')) {
            onUpdate(currentPath, { delete: true });
        }
    };

    // Helper to highlight text
    const renderText = () => {
        if (!searchQuery || !isMatch) return subtask.text;

        const parts = subtask.text.split(new RegExp(`(${searchQuery})`, 'gi'));
        return (
            <span>
                {parts.map((part, i) =>
                    part.toLowerCase() === searchQuery.toLowerCase() ?
                        <span key={i} className="bg-yellow-200 text-black font-medium">{part}</span> :
                        part
                )}
            </span>
        );
    };

    return (
        <div className="flex flex-col select-none">
            <div
                className={`flex items-center gap-2 py-1 px-2 hover:bg-gray-100/50 rounded group text-xs ${isMatch ? 'bg-yellow-50' : ''}`}
                style={{ marginLeft: `${depth * 12}px` }}
                onClick={(e) => { e.stopPropagation(); }}
            >
                {/* Drag Handle (Visual only for now) */}
                <span className="text-gray-300 opacity-0 group-hover:opacity-100 cursor-grab text-[10px]">⋮⋮</span>

                {/* Checkbox */}
                <div
                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center cursor-pointer transition-colors ${subtask.completed
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'border-gray-300 hover:border-emerald-500'
                        }`}
                    onClick={handleToggleComplete}
                >
                    {subtask.completed && <Check className="w-2.5 h-2.5" />}
                </div>

                {/* Text */}
                <span className={`flex-1 truncate ${subtask.completed ? 'text-gray-400 line-through' : 'text-gray-600 font-medium'}`}>
                    {renderText()}
                </span>

                {/* Actions */}
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                    <button
                        className="p-1 hover:bg-gray-200 rounded text-gray-500"
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsAddingSub(!isAddingSub);
                            if (!isAddingSub) setIsExpanded(true);
                        }}
                        title="Add sub-item"
                    >
                        <Plus className="w-3 h-3" />
                    </button>
                    <button
                        className="p-1 hover:bg-red-50 hover:text-red-600 rounded text-gray-400"
                        onClick={handleDelete}
                        title="Delete"
                    >
                        <Trash2 className="w-3 h-3" />
                    </button>
                </div>

                {/* Expand/Collapse (if has children) */}
                {(hasChildren || isAddingSub) && (
                    <button
                        className="p-0.5 hover:bg-gray-200 rounded text-gray-500"
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsExpanded(!isExpanded);
                        }}
                    >
                        {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                )}
            </div>

            {/* Nested Subtasks */}
            {
                isExpanded && (
                    <div className="flex flex-col">
                        {/* Input for new subtask */}
                        {isAddingSub && (
                            <div
                                className="flex items-center gap-2 py-1 px-2 mb-1"
                                style={{ marginLeft: `${(depth + 1) * 16}px` }}
                            >
                                <input
                                    autoFocus
                                    type="text"
                                    className="flex-1 text-sm border-b border-gray-300 focus:border-[#481619] outline-none bg-transparent px-1 py-0.5"
                                    placeholder="Sub-item title..."
                                    value={newSubtaskText}
                                    onChange={(e) => setNewSubtaskText(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleAddSubtask(e);
                                        if (e.key === 'Escape') setIsAddingSub(false);
                                    }}
                                    onBlur={() => {
                                        if (!newSubtaskText.trim()) setIsAddingSub(false);
                                    }}
                                />
                            </div>
                        )}

                        {subtask.subtasks && Array.isArray(subtask.subtasks) && subtask.subtasks.map((child, idx) => (
                            <SubtaskItem
                                key={child.id || idx}
                                subtask={child}
                                index={idx}
                                parentPath={currentPath}
                                onUpdate={onUpdate}
                                depth={depth + 1}
                                searchQuery={searchQuery}
                            />
                        ))}
                    </div>
                )
            }
        </div >
    );
};

const SubtaskList = ({ subtasks = [], onUpdate, hideAddButton = false, searchQuery }) => {
    const [isAdding, setIsAdding] = useState(false);
    const [newText, setNewText] = useState('');

    const handleAddRootSubtask = (e) => {
        if (e) e.preventDefault();
        if (!newText.trim()) return;

        const newSubtask = {
            id: Date.now(),
            text: newText,
            completed: false,
            subtasks: []
        };

        // Command-based atomic update
        // We pass 'null' as path and { addSubtask: ... } as change
        // This relies on the parent (TaskDetailDialog -> TaskV2) handling this specific command
        onUpdate(null, {
            addSubtask: newSubtask
        });

        setNewText('');
        setIsAdding(false);
    };

    return (
        <div className="flex flex-col w-full text-left">
            {subtasks.map((subtask, index) => (
                <SubtaskItem
                    key={subtask.id || index}
                    subtask={subtask}
                    index={index}
                    parentPath=""
                    onUpdate={onUpdate}
                    searchQuery={searchQuery}
                />
            ))}

            {/* Root Level Add Button - Conditional */}
            {!hideAddButton && (
                <div className="mt-2 pl-2">
                    {isAdding ? (
                        <div className="flex items-center gap-2">
                            <input
                                autoFocus
                                type="text"
                                className="flex-1 text-sm border-b border-gray-300 focus:border-[#481619] outline-none bg-transparent px-1 py-0.5"
                                placeholder="New subtask..."
                                value={newText}
                                onChange={(e) => setNewText(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleAddRootSubtask(e);
                                    if (e.key === 'Escape') setIsAdding(false);
                                }}
                                onBlur={() => {
                                    if (!newText.trim()) setIsAdding(false);
                                }}
                            />
                            <button
                                className="p-1 hover:bg-green-50 text-green-600 rounded"
                                onMouseDown={handleAddRootSubtask} // onMouseDown fires before onBlur
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                    ) : (
                        <button
                            className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1 py-1 px-1 rounded hover:bg-gray-100 transition-colors w-full text-left"
                            onClick={() => setIsAdding(true)}
                        >
                            <Plus className="w-3 h-3" /> Add subtask
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default SubtaskList;
