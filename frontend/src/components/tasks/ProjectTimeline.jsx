import React, { useRef, useEffect, useState } from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { Button } from '../ui/button';
import { generateWeeks } from '../../utils/taskWeeks';

const ProjectTimeline = ({ activePhase, selectedWeekId, onWeekSelect, tasks }) => {
    const scrollRef = useRef(null);
    const [weeks, setWeeks] = useState([]);

    useEffect(() => {
        const generatedWeeks = generateWeeks(activePhase);
        setWeeks(generatedWeeks);

        // Auto-select first week or current week if no selection
        if (!selectedWeekId && generatedWeeks.length > 0) {
            const current = generatedWeeks.find(w => w.isCurrent);
            if (current) {
                onWeekSelect(current.id);
            } else {
                onWeekSelect(generatedWeeks[0].id);
            }
        }
    }, [activePhase]); // Regenerate when phase changes

    const handleScroll = (direction) => {
        if (scrollRef.current) {
            const scrollAmount = 300;
            scrollRef.current.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            });
        }
    };

    // Auto-scroll to current or selected week
    useEffect(() => {
        if (scrollRef.current && weeks.length > 0) {
            const targetEl = scrollRef.current.querySelector('[data-is-selected="true"]') ||
                scrollRef.current.querySelector('[data-is-current="true"]');

            if (targetEl) {
                const containerWidth = scrollRef.current.offsetWidth;
                const elLeft = targetEl.offsetLeft;
                const elWidth = targetEl.offsetWidth;

                scrollRef.current.scrollTo({
                    left: elLeft - (containerWidth / 2) + (elWidth / 2),
                    behavior: 'smooth'
                });
            }
        }
    }, [weeks, selectedWeekId]);

    // Count tasks per week
    const getTaskCountForWeek = (weekId) => {
        if (!tasks || tasks.length === 0) return 0;
        return tasks.filter(task => {
            if (task.week === weekId) return true;
            if (task.weeks && Array.isArray(task.weeks) && task.weeks.includes(weekId)) return true;
            return false;
        }).length;
    };

    return (
        <div className="bg-white rounded-2xl p-6 mb-6 shadow-sm border border-[#481619]/10">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-[#481619]">Project Timeline - {activePhase}</h2>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handleScroll('left')}
                        className="h-8 w-8 rounded-full border-[#481619]/10 hover:bg-[#481619]/5"
                    >
                        <ChevronLeft className="w-4 h-4 text-[#481619]" />
                    </Button>
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => handleScroll('right')}
                        className="h-8 w-8 rounded-full border-[#481619]/10 hover:bg-[#481619]/5"
                    >
                        <ChevronRight className="w-4 h-4 text-[#481619]" />
                    </Button>
                </div>
            </div>

            <div
                ref={scrollRef}
                className="flex gap-4 overflow-x-auto pb-4 hide-scrollbar scroll-smooth"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
                {weeks.map((week) => {
                    const isSelected = week.id === selectedWeekId;
                    const taskCount = getTaskCountForWeek(week.id);
                    const isCurrent = week.isCurrent && !week.isTestWeek;

                    // Base classes
                    let cardClasses = "flex-shrink-0 w-64 p-4 rounded-xl border-2 transition-all cursor-pointer ";

                    // Determine styles - Priority: Current > Selected > Default
                    if (isCurrent) {
                        cardClasses += "bg-[#481619] text-white shadow-lg shadow-[#481619]/20 hover:bg-[#3A1114] border-[#481619]";
                    } else if (isSelected) {
                        cardClasses += "border-[#6078EA] ring-2 ring-[#6078EA]/20 bg-[#6078EA]/5";
                    } else if (week.isTestWeek) {
                        cardClasses += "border-[#64748b] bg-[#475569] text-white hover:bg-[#334155]";
                    } else {
                        cardClasses += "border-transparent hover:border-[#481619]/10 bg-[#F8F9FA]";
                    }

                    return (
                        <div
                            key={week.id}
                            onClick={() => onWeekSelect(week.id)}
                            data-is-current={week.isCurrent}
                            data-is-selected={isSelected}
                            className={cardClasses}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <span className={`text-xs font-bold uppercase tracking-wider ${isCurrent ? 'text-white/80' :
                                        (week.isTestWeek && !isSelected) ? 'text-white/80' :
                                            'text-[#481619]/40'
                                    }`}>
                                    {week.label}
                                </span>
                                {week.isCurrent && (
                                    <span className="bg-white/20 px-2 py-0.5 rounded text-[10px] font-bold text-white">
                                        Current
                                    </span>
                                )}
                            </div>

                            <h3 className={`text-sm font-bold mb-1 ${isCurrent ? 'text-white' :
                                    (week.isTestWeek && !isSelected) ? 'text-white' :
                                        'text-[#481619]'
                                }`}>
                                {week.dateRange}
                            </h3>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default ProjectTimeline;
