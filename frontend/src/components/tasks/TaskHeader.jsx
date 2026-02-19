import React from 'react';
import { Search, Plus, Filter, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TaskHeader = ({
    searchQuery,
    setSearchQuery,
    activePhase,
    onPhaseChange,
    onAddStream,
    onExpandAll,
    onCollapseAll,
    users = [],
    selectedUserId = 'all',
    onUserFilterChange
}) => {
    // Phases derived from HTML prototype
    const phases = [
        { id: 'Phase A', label: 'Phase A' },
        { id: 'Phase B', label: 'Phase B' },
        { id: 'Phase C', label: 'Phase C' },
        { id: 'Phase D', label: 'Phase D' }
    ];

    return (
        <div className="bg-white rounded-2xl p-6 mb-6 shadow-sm border border-[#481619]/10">
            {/* Top Row: Title, Search, Actions */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl font-bold text-[#481619] tracking-tight">TimePavilion</h1>
                        <span className="text-xs px-2 py-1 bg-[#E0DDD2] text-[#481619]/70 rounded-md font-medium">1910s Baku</span>
                    </div>
                    <p className="text-[#481619]/40 text-sm mt-1">Target: June 2026</p>
                </div>

                <div className="flex flex-1 w-full lg:w-auto items-center gap-3 lg:max-w-2xl lg:px-6">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#481619]/30" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search tasks, subtasks, streams..."
                            className="bg-[#F8F9FA] border border-[#481619]/10 pl-10 h-10 rounded-xl focus:ring-[#6078EA] focus:border-[#6078EA]"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#481619]/30 hover:text-[#481619]"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onExpandAll}
                        className="text-[#481619]/60 border-[#481619]/10 hover:bg-[#481619]/5 hover:text-[#481619]"
                    >
                        Expand All
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onCollapseAll}
                        className="text-[#481619]/60 border-[#481619]/10 hover:bg-[#481619]/5 hover:text-[#481619]"
                    >
                        Collapse All
                    </Button>
                    <Button
                        onClick={onAddStream}
                        className="bg-[#481619] text-white hover:bg-[#3A1114] gap-2 rounded-xl"
                    >
                        <Plus className="w-4 h-4" />
                        Add Stream
                    </Button>
                </div>
            </div>

            {/* Bottom Row: Phase Tabs & Filters */}
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-[#481619]/5">
                <div className="flex items-center gap-1 bg-[#F8F9FA] p-1 rounded-xl">
                    {phases.map(phase => (
                        <button
                            key={phase.id}
                            onClick={() => onPhaseChange(phase.id)}
                            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${activePhase === phase.id
                                ? 'bg-[#481619] text-white shadow-md'
                                : 'text-[#481619]/50 hover:bg-white hover:text-[#481619]'
                                }`}
                        >
                            {phase.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                    <Select value={selectedUserId} onValueChange={onUserFilterChange}>
                        <SelectTrigger className="w-[180px] bg-transparent border-none text-[#481619]/60 hover:text-[#481619] h-auto p-0 gap-2 focus:ring-0">
                            <Filter className="w-4 h-4" />
                            <SelectValue placeholder="Filter by User" />
                        </SelectTrigger>
                        <SelectContent align="end">
                            <SelectItem value="all">All Users</SelectItem>
                            {users.map(user => (
                                <SelectItem key={user.id} value={user.id}>
                                    {user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : user.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
        </div>
    );
};

export default TaskHeader;
