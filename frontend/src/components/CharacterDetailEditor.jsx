import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
    User, Wind, Play, Pause, RotateCcw,
    Clock, Trash2, Repeat, Layers, AlertTriangle,
    X, Image, FileText, Plus,
    ChevronDown, ChevronLeft, MessageSquare
} from 'lucide-react';

// --- Data Structure ---
// (We keep initialData for reference or fallback, but component primarily uses props)
const initialData = {
    positions: [],
    team: []
};


const TYPE_CONFIG = {
    self: { bg: 'bg-blue-500', light: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', icon: User, label: 'Action' },
    environment: { bg: 'bg-purple-500', light: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', icon: Wind, label: 'Env/VFX' },
    character: { bg: 'bg-amber-500', light: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', icon: Layers, label: 'Interaction' },
    dialogue: { bg: 'bg-rose-500', light: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-700', icon: MessageSquare, label: 'Dialogue' },
};

// --- Detail Panel Component ---

const AnimationDetailPanel = ({ anim, onClose, onUpdate }) => {
    if (!anim) return null;

    const config = TYPE_CONFIG[anim.type] || TYPE_CONFIG.self;
    const ConfigIcon = config?.icon || User;

    const handleNumberChange = (field, value) => {
        // Allow empty/null values (user is clearing the input)
        if (value === '' || value === null) {
            onUpdate(anim.id, { [field]: null });
            return;
        }
        const num = parseFloat(value);
        if (!isNaN(num) && num >= 0) {
            onUpdate(anim.id, { [field]: num });
        }
    };

    return (
        <div className="bg-white border-l border-gray-200 w-80 flex-shrink-0 overflow-y-auto">
            {/* Header */}
            <div className={`p-4 border-b ${config.light} sticky top-0 z-10 backdrop-blur-sm bg-opacity-90`}>
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${config.bg} text-white`}>
                            <ConfigIcon size={20} />
                        </div>
                        <div>
                            <h3 className="font-bold text-gray-900">{anim.name}</h3>
                            <p className={`text-xs font-medium ${config.text}`}>{config.label}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-white/50 rounded-lg text-gray-500"
                    >
                        <X size={18} />
                    </button>
                </div>
            </div>

            {/* Content */}
            <div className="p-4 space-y-5">
                {/* Timing - Editable */}
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Start (seconds)</label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={anim.start ?? ''}
                            onChange={(e) => handleNumberChange('start', e.target.value)}
                            placeholder="—"
                            className="w-full px-3 py-2 text-lg font-mono font-bold text-[#481619] bg-[#E0DDD2]/20 border border-[#E0DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6078EA] focus:border-transparent placeholder:text-[#481619]/30"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Duration (seconds)</label>
                        <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={anim.duration ?? ''}
                            onChange={(e) => handleNumberChange('duration', e.target.value)}
                            placeholder="—"
                            className="w-full px-3 py-2 text-lg font-mono font-bold text-[#481619] bg-[#E0DDD2]/20 border border-[#E0DDD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6078EA] focus:border-transparent placeholder:text-[#481619]/30"
                        />
                    </div>
                </div>

                {/* Loop Toggle */}
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">Loop Animation</label>
                    <button
                        onClick={() => onUpdate(anim.id, { loop: !anim.loop })}
                        className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-colors ${anim.loop
                            ? 'bg-[#6078EA]/10 border-[#6078EA]/30 text-[#6078EA]'
                            : 'bg-[#E0DDD2]/20 border-[#E0DDD2] text-[#481619]/60'
                            }`}
                    >
                        <span className="font-medium">{anim.loop ? 'Looping enabled' : 'No loop'}</span>
                        <div className={`w-10 h-6 rounded-full p-1 transition-colors ${anim.loop ? 'bg-[#6078EA]' : 'bg-[#E0DDD2]'}`}>
                            <div className={`w-4 h-4 rounded-full bg-white shadow-sm transform transition-transform ${anim.loop ? 'translate-x-4' : 'translate-x-0'}`} />
                        </div>
                    </button>
                </div>

                {/* Status */}
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">Status</label>
                    <select
                        value={anim.status}
                        onChange={(e) => {
                            const newStatus = e.target.value;
                            if (newStatus === 'done' && (!anim.duration || anim.duration <= 0)) {
                                alert('Please set a duration before marking as Done');
                                return;
                            }
                            onUpdate(anim.id, { status: newStatus });
                        }}
                        className={`w-full text-sm px-3 py-2.5 rounded-lg border font-medium cursor-pointer
              ${anim.status === 'done' ? 'bg-green-50 border-green-200 text-green-700' :
                                anim.status === 'in-progress' ? 'bg-amber-50 border-amber-200 text-amber-700' :
                                    'bg-gray-50 border-gray-200 text-gray-600'}`}
                    >
                        <option value="todo">To Do</option>
                        <option value="in-progress">In Progress</option>
                        <option value="done">Done</option>
                    </select>
                    {(!anim.duration || anim.duration <= 0) && (
                        <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
                            <AlertTriangle size={10} /> Add duration to mark as Done
                        </p>
                    )}
                </div>

                {/* Description */}
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                        <FileText size={10} className="inline mr-1" />
                        Description
                    </label>
                    <p className="text-sm text-gray-700 leading-relaxed bg-gray-50 p-3 rounded-lg">
                        {anim.description || 'No description added yet.'}
                    </p>
                </div>

                {/* Notes */}
                {anim.notes && (
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                            Technical Notes
                        </label>
                        <p className="text-xs text-gray-600 bg-amber-50 border border-amber-100 p-3 rounded-lg">
                            {anim.notes}
                        </p>
                    </div>
                )}

                {/* Reference Image Placeholder */}
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                        <Image size={10} className="inline mr-1" />
                        Reference
                    </label>
                    <div className="aspect-video bg-[#E0DDD2]/10 rounded-lg border-2 border-dashed border-[#E0DDD2] flex flex-col items-center justify-center text-[#481619]/40 hover:border-[#6078EA]/50 hover:bg-[#6078EA]/5 cursor-pointer transition-colors">
                        <Image size={24} className="mb-2" />
                        <span className="text-xs font-medium">Click to add reference</span>
                    </div>
                </div>

                {/* Delete */}
                <button
                    onClick={() => {
                        onUpdate(anim.id, null, true);
                        onClose();
                    }}
                    className="w-full py-2.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center justify-center gap-2 border border-red-200"
                >
                    <Trash2 size={14} />
                    Delete Animation
                </button>
            </div>
        </div>
    );
};

// --- Add Animation Modal ---

const AddAnimationModal = ({ isOpen, onClose, onConfirm }) => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [imageUrl, setImageUrl] = useState(''); // Placeholder for now

    // Reset form when opened
    useEffect(() => {
        if (isOpen) {
            setName('');
            setDescription('');
            setImageUrl('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!name.trim()) {
            alert('Please enter an animation name');
            return;
        }
        onConfirm({ name, description, imageUrl });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                    <h3 className="text-lg font-bold text-gray-900">Add New Animation</h3>
                    <button onClick={onClose} className="p-2 hover:bg-white rounded-lg text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                            Animation Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            placeholder="e.g. Walk Cycle, Jump, Inspect Item"
                            className="w-full px-4 py-2.5 rounded-xl border border-[#E0DDD2] focus:border-[#6078EA] focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619] placeholder:text-[#481619]/30 transition-all font-medium"
                            autoFocus
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                            Description
                        </label>
                        <textarea
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="Describe the action..."
                            rows={3}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#E0DDD2] focus:border-[#6078EA] focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619] placeholder:text-[#481619]/30 transition-all resize-none"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                            Reference Image (URL)
                        </label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    value={imageUrl}
                                    onChange={e => setImageUrl(e.target.value)}
                                    placeholder="https://example.com/image.jpg"
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E0DDD2] focus:border-[#6078EA] focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619] placeholder:text-[#481619]/30 transition-all text-sm"
                                />
                                <Image size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            </div>
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1.5 ml-1">Optional. Paste a URL to a reference image.</p>
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-6 py-2.5 text-sm font-bold text-white bg-[#6078EA] hover:bg-[#4a5fc1] rounded-xl shadow-lg shadow-[#6078EA]/20 transition-all hover:scale-105 active:scale-95"
                        >
                            Create Animation
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const AddDialogueModal = ({ isOpen, onClose, onConfirm }) => {
    const [line, setLine] = useState('');
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (isOpen) {
            setLine('');
            setNotes('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!line.trim()) {
            alert('Please enter a dialogue line');
            return;
        }
        onConfirm({ line, notes });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                    <h3 className="text-lg font-bold text-gray-900">Add Dialogue Line</h3>
                    <button onClick={onClose} className="p-2 hover:bg-white rounded-lg text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                            Dialogue Line <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            value={line}
                            onChange={e => setLine(e.target.value)}
                            placeholder="e.g. 'Look out for that barrel!'"
                            rows={3}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#E0DDD2] focus:border-[#6078EA] focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619] placeholder:text-[#481619]/30 transition-all font-medium resize-none"
                            autoFocus
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                            Notes / Delivery
                        </label>
                        <input
                            type="text"
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="e.g. Shouted, frightened"
                            className="w-full px-4 py-2.5 rounded-xl border border-[#E0DDD2] focus:border-[#6078EA] focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619] placeholder:text-[#481619]/30 transition-all"
                        />
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-6 py-2.5 text-sm font-bold text-white bg-[#6078EA] hover:bg-[#4a5fc1] rounded-xl shadow-lg shadow-[#6078EA]/20 transition-all hover:scale-105 active:scale-95"
                        >
                            Add Dialogue
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

// --- Timeline Components (Light Theme) ---

const LABEL_WIDTH = 80;

const TimelineRow = ({ label, anims, totalDuration, onSelect, selectedId }) => {
    const visibleAnims = anims.filter(a => a.status === 'done' && a.duration > 0);

    return (
        <div className="flex h-10 border-b border-gray-100">
            <div className="flex-shrink-0 flex items-center px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50 border-r border-gray-200" style={{ width: LABEL_WIDTH }}>
                {label}
            </div>
            <div className="flex-1 relative bg-gray-50/30">
                {visibleAnims.map(anim => {
                    const left = ((anim.start || 0) / totalDuration) * 100;
                    const width = ((anim.duration || 0) / totalDuration) * 100;
                    const config = TYPE_CONFIG[anim.type] || TYPE_CONFIG.self;
                    const isSelected = anim.id === selectedId;

                    return (
                        <button
                            key={anim.id}
                            onClick={() => onSelect(anim)}
                            className={`absolute top-1.5 bottom-1.5 rounded border text-xs text-left px-2 overflow-hidden shadow-sm transition-all hover:z-20
                ${isSelected ? `${config.bg} text-white border-transparent ring-2 ring-[#6078EA]/50` : `${config.light} ${config.border} ${config.text} hover:brightness-95`}`}
                            style={{ left: `${left}%`, width: `${width}%`, minWidth: 20 }}
                        >
                            <div className={`absolute left-0 top-0 bottom-0 w-1 ${isSelected ? 'bg-white/30' : config.bg}`} />
                            <span className="flex items-center gap-1 truncate font-medium pl-1">
                                {anim.loop && <Repeat size={10} />}
                                {anim.name}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

const SequenceReview = ({ sequence, duration, onUpdateAnim, selectedAnim, onSelectAnim, onAdd, onAddDial, onSave }) => {
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);

    const sortedSequence = useMemo(() => {
        return [...(sequence || [])].sort((a, b) => (a.start || 0) - (b.start || 0));
    }, [sequence]);

    const completedAnims = sortedSequence.filter(a => a.status === 'done' && a.duration > 0);
    const primaryTrack = completedAnims.filter(a => a.type === 'self');
    const dialogueTrack = completedAnims.filter(a => a.type === 'dialogue');
    const effectsTrack = completedAnims.filter(a => a.type !== 'self' && a.type !== 'dialogue');

    const timelineEnd = useMemo(() => {
        if (completedAnims.length === 0) return duration || 30;
        const lastEnd = Math.max(...completedAnims.map(a => (a.start || 0) + (a.duration || 0)));
        return Math.max(lastEnd, duration || 10);
    }, [completedAnims, duration]);

    const gaps = useMemo(() => {
        const gapList = [];
        let lastEnd = 0;
        [...primaryTrack].sort((a, b) => (a.start || 0) - (b.start || 0)).forEach(anim => {
            const start = anim.start || 0;
            if (start > lastEnd) gapList.push({ start: lastEnd, duration: start - lastEnd });
            lastEnd = Math.max(lastEnd, start + (anim.duration || 0));
        });
        return gapList;
    }, [primaryTrack]);

    useEffect(() => {
        let interval;
        if (isPlaying && completedAnims.length > 0) {
            interval = setInterval(() => {
                setCurrentTime(prev => {
                    if (prev >= timelineEnd) { setIsPlaying(false); return 0; }
                    return prev + 0.1;
                });
            }, 100);
        }
        return () => clearInterval(interval);
    }, [isPlaying, timelineEnd, completedAnims.length]);

    const formatTime = (t) => Math.floor(t) + '.' + Math.floor((t % 1) * 10);
    const roundedTime = Math.round(currentTime * 10) / 10;

    const step = timelineEnd <= 15 ? 2 : timelineEnd <= 30 ? 5 : 10;
    const rulerMarks = [];
    for (let i = 0; i <= timelineEnd; i += step) rulerMarks.push(i);

    const handleTimelineClick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const newTime = (clickX / rect.width) * timelineEnd;
        setCurrentTime(Math.max(0, Math.min(newTime, timelineEnd)));
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-full max-h-[600px]">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 shrink-0">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => completedAnims.length > 0 && setIsPlaying(!isPlaying)}
                        disabled={completedAnims.length === 0}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${completedAnims.length === 0 ? 'bg-gray-200 text-gray-400' : isPlaying ? 'bg-red-100 text-red-600' : 'bg-[#6078EA] text-white hover:bg-[#4a5fc1]'}`}
                    >
                        {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
                    </button>
                    <div>
                        <div className="text-2xl font-mono font-bold text-gray-800">
                            {formatTime(currentTime)}<span className="text-sm text-gray-400">s</span>
                            <span className="text-sm text-gray-300 font-normal"> / {formatTime(timelineEnd)}s</span>
                        </div>
                        <div className="text-xs text-gray-500 uppercase tracking-wide">Timeline</div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {gaps.length > 0 && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600">
                            <AlertTriangle size={12} /> {gaps.length} gap{gaps.length > 1 ? 's' : ''}
                        </div>
                    )}
                    <button onClick={() => setCurrentTime(0)} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
                        <RotateCcw size={18} />
                    </button>

                </div>
            </div>

            <div className="border-b border-gray-200 shrink-0">
                <div className="flex h-7 border-b border-gray-100">
                    <div className="flex-shrink-0 bg-gray-50 border-r border-gray-200" style={{ width: LABEL_WIDTH }} />
                    <div className="flex-1 relative cursor-crosshair" onClick={handleTimelineClick}>
                        {rulerMarks.map(t => (
                            <div key={t} className="absolute top-0 bottom-0" style={{ left: `${(t / timelineEnd) * 100}%` }}>
                                <span className="absolute top-1 left-0 -translate-x-1/2 text-[9px] text-gray-400">{t}s</span>
                                <div className="absolute top-5 bottom-0 w-px bg-gray-200" />
                            </div>
                        ))}
                        <div className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-30 pointer-events-none" style={{ left: `${(currentTime / timelineEnd) * 100}%` }}>
                            <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 bg-red-500 text-white text-[9px] px-1 rounded">{formatTime(currentTime)}</div>
                        </div>
                    </div>
                </div>

                <div className="relative">
                    <div className="absolute inset-0 pointer-events-none z-0" style={{ left: LABEL_WIDTH }}>
                        {gaps.map((g, i) => (
                            <div key={i} className="absolute top-0 bottom-0 bg-red-50/50 border-x border-red-100"
                                style={{ left: `${(g.start / timelineEnd) * 100}%`, width: `${(g.duration / timelineEnd) * 100}%` }} />
                        ))}
                    </div>

                    <div className="relative z-10">
                        <TimelineRow label="Actions" anims={primaryTrack} totalDuration={timelineEnd} onSelect={onSelectAnim} selectedId={selectedAnim?.id} />
                        {dialogueTrack.length > 0 && (
                            <TimelineRow label="Dialogue" anims={dialogueTrack} totalDuration={timelineEnd} onSelect={onSelectAnim} selectedId={selectedAnim?.id} />
                        )}
                        {effectsTrack.length > 0 && (
                            <TimelineRow label="Effects" anims={effectsTrack} totalDuration={timelineEnd} onSelect={onSelectAnim} selectedId={selectedAnim?.id} />
                        )}
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto min-h-0 bg-white">
                <table className="w-full text-left border-collapse">
                    <thead className="bg-gray-50 text-xs text-gray-500 font-medium uppercase sticky top-0 z-20 shadow-sm">
                        <tr>
                            <th className="px-4 py-2 border-b border-gray-200 w-16">Start</th>
                            <th className="px-4 py-2 border-b border-gray-200">Animation</th>
                            <th className="px-4 py-2 border-b border-gray-200">Duration</th>
                            <th className="px-4 py-2 border-b border-gray-200">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {sortedSequence.map((anim, idx) => {
                            const prev = sortedSequence[idx - 1];
                            const isGap = prev && prev.status === 'done' && anim.status === 'done' && (prev.start + prev.duration) < (anim.start || 0);
                            const isActive = anim.status === 'done' && roundedTime >= (anim.start || 0) && roundedTime < ((anim.start || 0) + (anim.duration || 0));
                            const isSelected = selectedAnim?.id === anim.id;
                            const config = TYPE_CONFIG[anim.type] || TYPE_CONFIG.self;
                            const ConfigIcon = config.icon;

                            return (
                                <React.Fragment key={anim.id}>
                                    {isGap && (
                                        <tr className="bg-red-50/20">
                                            <td colSpan="4" className="px-4 py-1 text-center border-y border-red-50">
                                                <span className="inline-flex items-center gap-1 text-[10px] text-red-400 font-medium">
                                                    <Clock size={10} /> Gap: {((anim.start || 0) - (prev.start + prev.duration)).toFixed(1)}s
                                                </span>
                                            </td>
                                        </tr>
                                    )}
                                    <tr onClick={() => onSelectAnim(anim)} className={`cursor-pointer transition-colors ${isSelected ? 'bg-[#6078EA]/10' : isActive ? 'bg-blue-50/50' : 'hover:bg-[#E0DDD2]/20'}`}>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-500">
                                            {anim.start !== null ? `${anim.start}s` : '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${config.light} ${config.text}`}>
                                                    <ConfigIcon size={16} />
                                                </div>
                                                <div>
                                                    <p className={`text-sm font-medium ${isSelected ? 'text-[#6078EA]' : 'text-[#481619]'}`}>{anim.name}</p>
                                                    <p className="text-[10px] text-gray-500 uppercase tracking-wide">{config.label}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-sm text-gray-600 font-mono">
                                            {anim.duration ? <>{anim.duration}s {anim.loop && <Repeat size={12} className="inline ml-1 text-gray-400" />}</> : '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={`text-xs px-2 py-1 rounded-full font-medium border ${anim.status === 'done' ? 'bg-green-50 border-green-200 text-green-700' :
                                                anim.status === 'in-progress' ? 'bg-amber-50 border-amber-200 text-amber-700' :
                                                    'bg-gray-50 border-gray-200 text-gray-500'
                                                }`}>
                                                {anim.status === 'in-progress' ? 'In Prog' : anim.status === 'done' ? 'Done' : 'To Do'}
                                            </span>
                                        </td>
                                    </tr>
                                </React.Fragment>
                            );
                        })}
                        <tr>
                            <td colSpan="4" className="px-4 py-3 bg-gray-50/50">
                                <button
                                    onClick={onAdd}
                                    className="w-full py-2 border border-dashed border-[#E0DDD2] rounded-lg text-xs font-medium text-[#481619]/60 hover:border-[#6078EA] hover:text-[#6078EA] hover:bg-white transition-all flex items-center justify-center gap-2"
                                >
                                    <Plus size={14} /> Add Animation
                                </button>
                                <button
                                    onClick={onAddDial}
                                    className="w-full mt-2 py-2 border border-dashed border-rose-300 rounded-lg text-xs font-medium text-rose-500 hover:border-rose-400 hover:text-rose-600 hover:bg-white transition-all flex items-center justify-center gap-2"
                                >
                                    <MessageSquare size={14} /> Add Dialogue
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    );
};

// --- Main Component ---

export default function CharacterDetailEditor({
    character,
    phase,
    onBack,
    onSave,
    team = [] // Default to empty array if not provided
}) {
    // If no props provided (standalone mode), use internal defaults
    const [data, setData] = useState({ ...initialData, team: team.length > 0 ? team : initialData.team });

    // Sync internal data.team with prop if it changes
    useEffect(() => {
        if (team.length > 0) {
            setData(prev => ({ ...prev, team }));
        }
    }, [team]);

    // If props provided, use them to derive current view state
    // ideally we would fully sync state up, but for now we initialize from props
    const [selectedAnim, setSelectedAnim] = useState(null);
    const [isAddModalOpen, setAddModalOpen] = useState(false);
    const [isAddDialModalOpen, setAddDialModalOpen] = useState(false);

    // Derive "currentPosition" (Phase) & "currentCharacter" from props OR internal data
    const currentPosition = phase
        ? {
            id: phase.id,
            name: phase.name,
            time: phase.rangeLabel,
            duration: 60, // Default duration if not in phase data
            characters: phase.characters
        }
        : data.positions[0];

    // RAW character from props
    const rawChar = character || currentPosition?.characters[0];

    // NORMALIZE: Ensure we have 'animations' (map from 'sequence' if needed - though we prefer 'animations' now)
    const currentCharacter = useMemo(() => {
        if (!rawChar) return null;

        // Helper to ensure valid type
        const sanitizeAnim = (anim) => {
            const validTypes = ['self', 'environment', 'character', 'dialogue'];
            const type = anim.type && validTypes.includes(anim.type) ? anim.type : 'self';
            return {
                ...anim,
                type,
                start: anim.start,
                duration: anim.duration
            };
        };

        // We prefer 'animations' key based on our seed data, but handle 'sequence' for compatibility if legacy data exists
        const seq = rawChar.animations || rawChar.sequence || [];

        return {
            ...rawChar,
            // Normalize sequence AND ensure each item has valid properties
            animations: seq.map(sanitizeAnim),
            // Map 'placement' to 'position' if needed
            position: rawChar.position || rawChar.placement || "Unknown position"
        };
    }, [rawChar]);

    // Dropdown state
    const [openMenu, setOpenMenu] = useState(null); // 'assignee', 'status', or null
    const dropdownRef = useRef(null);

    // Click outside to close
    useEffect(() => {
        function handleClickOutside(event) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setOpenMenu(null);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const handleUpdateChar = (updatedFields) => {
        if (!onSave || !currentCharacter) return;
        const updatedChar = { ...currentCharacter, ...updatedFields };
        // Optimistic update of local state if we had it, but mostly we rely on parent onSave
        onSave(updatedChar);
    };

    const handleUpdateAnimation = (animId, changes, isDelete = false) => {
        // 1. Get current sequence from NORMALIZED character
        const currentSeq = currentCharacter.animations; // Use .animations as standard

        // 2. Compute new sequence
        let newSequence;
        if (isDelete) {
            newSequence = currentSeq.filter(a => a.id !== animId);
        } else {
            newSequence = currentSeq.map(a => a.id === animId ? { ...a, ...changes } : a);
        }

        // 3. Update via standard handler
        // We strictly use 'animations' key now for Firestore consistency
        handleUpdateChar({ animations: newSequence });

        // 4. Update local selection state
        if (selectedAnim && !isDelete && selectedAnim.id === animId) {
            const updatedAnim = newSequence.find(a => a.id === animId);
            if (updatedAnim) setSelectedAnim(updatedAnim);
        } else if (isDelete && selectedAnim && selectedAnim.id === animId) {
            setSelectedAnim(null);
        }
    };

    const handleAddAnimation = () => {
        setAddModalOpen(true);
    };

    const handleConfirmAdd = (animData) => {
        const newAnim = {
            id: 'anim_' + Date.now(),
            type: 'self',
            name: animData.name,
            description: animData.description,
            imageUrl: animData.imageUrl,
            start: null,
            duration: null,
            status: 'todo',
            loop: false
        };

        const newSequence = [...currentCharacter.animations, newAnim];
        handleUpdateChar({ animations: newSequence });
        setSelectedAnim(newAnim);
    };

    const handleConfirmAddDial = (dialData) => {
        const newAnim = {
            id: 'dial_' + Date.now(),
            type: 'dialogue',
            name: dialData.line, // Use line as name for list info
            description: dialData.line,
            notes: dialData.notes,
            start: null,
            duration: 2, // Default duration for reading
            status: 'todo',
            loop: false
        };

        const newSequence = [...currentCharacter.animations, newAnim];
        handleUpdateChar({ animations: newSequence });
        setSelectedAnim(newAnim);
    };

    if (!currentCharacter) {
        return <div className="p-8">No character loaded.</div>;
    }

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
            {/* Main Content */}
            <div className="flex">
                {/* Editor Area */}
                <div className="flex-1 w-full px-8 py-8 md:px-12 max-w-[1600px] mx-auto">
                    {/* PREMIUM CHARACTER HUD */}
                    <div className="w-full mb-8">
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-3 flex flex-col md:flex-row items-center justify-between gap-6">

                            {/* Left: Identity */}
                            <div className="flex items-center gap-6 px-2">
                                {onBack && (
                                    <button
                                        onClick={onBack}
                                        className="w-12 h-12 flex items-center justify-center rounded-2xl bg-white text-gray-400 hover:text-gray-900 hover:bg-gray-50 transition-all border border-gray-100 shadow-sm"
                                    >
                                        <ChevronLeft size={22} />
                                    </button>
                                )}
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-16 rounded-2xl bg-[#481619]/10 flex items-center justify-center text-[#481619] shadow-lg shadow-[#481619]/10">
                                        <User size={32} />
                                    </div>
                                    <div>
                                        <h1 className="text-2xl font-black text-gray-900 tracking-tight">{currentCharacter.name}</h1>
                                        <div className="flex items-center gap-3 text-sm font-medium text-gray-500 mt-0.5">
                                            <span className="flex items-center gap-1.5"><Layers size={14} className="text-[#6078EA]" /> {currentPosition?.name || 'Unknown Position'}</span>
                                            <span className="w-1 h-1 rounded-full bg-gray-300" />
                                            <span className="flex items-center gap-1.5 text-gray-400">Position: {currentCharacter.position}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right: Controls (Assignee & Status) */}
                            <div className="flex items-center gap-3 pr-2" ref={dropdownRef}>
                                {/* Assignee Pill */}
                                <div className="relative">
                                    <button
                                        onClick={() => setOpenMenu(openMenu === 'assignee' ? null : 'assignee')}
                                        className="flex items-center gap-2 px-4 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-xl transition-all"
                                    >
                                        {currentCharacter.assignee ? (
                                            <>
                                                <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold">
                                                    {currentCharacter.assignee.charAt(0)}
                                                </div>
                                                <span className="text-sm font-semibold text-gray-700">@{currentCharacter.assignee}</span>
                                            </>
                                        ) : (
                                            <>
                                                <div className="w-6 h-6 rounded-full border border-dashed border-gray-400 flex items-center justify-center">
                                                    <Plus size={12} className="text-gray-400" />
                                                </div>
                                                <span className="text-sm font-medium text-gray-400">Assign Pilot</span>
                                            </>
                                        )}
                                        <ChevronDown size={14} className="text-gray-400 ml-1" />
                                    </button>

                                    {/* Wrapper for the dropdown content could go here, but implemented simplistically */}
                                    {openMenu === 'assignee' && (
                                        <div className="absolute right-0 mt-2 w-64 bg-white border border-[#E0DDD2] shadow-xl rounded-xl z-[100] animate-in fade-in zoom-in-95 duration-200">
                                            <div className="px-3 py-2 bg-[#F9F8F6] border-b border-[#E0DDD2] text-xs font-bold text-[#481619]/60 uppercase tracking-wider">
                                                Assign To
                                            </div>
                                            <div className="max-h-60 overflow-y-auto p-1 custom-scrollbar">
                                                {data.team.map(member => (
                                                    <button
                                                        key={member.id}
                                                        onClick={() => {
                                                            handleUpdateChar({ assignee: member.name });
                                                            setOpenMenu(null);
                                                        }}
                                                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#6078EA]/10 hover:text-[#6078EA] text-sm font-medium text-[#481619]/80 transition-colors flex items-center gap-2"
                                                    >
                                                        <div className="w-5 h-5 rounded-full bg-[#E0DDD2] flex items-center justify-center text-[10px] text-[#481619]">
                                                            {member.name.charAt(0)}
                                                        </div>
                                                        {member.name}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Status Pill */}
                                <div className="relative">
                                    <button
                                        onClick={() => setOpenMenu(openMenu === 'status' ? null : 'status')}
                                        className={`flex items-center gap-2 px-4 py-2 border rounded-xl transition-all ${currentCharacter.status === 'done' ? 'bg-green-50 border-green-200 text-green-800' :
                                            currentCharacter.status === 'in-progress' ? 'bg-amber-50 border-amber-200 text-amber-800' :
                                                'bg-gray-50 border-gray-200 text-gray-600'
                                            }`}
                                    >
                                        <span className={`w-2.5 h-2.5 rounded-full ${currentCharacter.status === 'done' ? 'bg-green-600 shadow-sm shadow-green-200' :
                                            currentCharacter.status === 'in-progress' ? 'bg-amber-500 shadow-sm shadow-amber-200' :
                                                'bg-gray-400'
                                            }`} />
                                        <span className="text-sm font-bold uppercase tracking-wide text-[10px]">
                                            {currentCharacter.status || 'To Do'}
                                        </span>
                                        <ChevronDown size={14} className="opacity-50 ml-1" />
                                    </button>

                                    {openMenu === 'status' && (
                                        <div className="absolute right-0 mt-2 w-40 bg-white border border-gray-200 shadow-xl rounded-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                            {['todo', 'in-progress', 'done'].map(status => (
                                                <button
                                                    key={status}
                                                    onClick={() => {
                                                        handleUpdateChar({ status });
                                                        setOpenMenu(null);
                                                    }}
                                                    className="w-full text-left px-4 py-2.5 hover:bg-gray-50 text-sm font-medium text-gray-600 transition-colors capitalize border-b border-gray-50 last:border-0"
                                                >
                                                    {status}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* EDITOR LAYOUT */}
                    <div className="flex gap-6 flex-1 min-h-0 items-start overflow-hidden pb-2">
                        {/* LEFT: Timeline & Sequence */}
                        <div className="flex-1 min-w-0 h-full flex flex-col gap-4">
                            <SequenceReview
                                sequence={currentCharacter.animations}
                                duration={currentPosition?.duration || 60}
                                onUpdateAnim={handleUpdateAnimation}
                                selectedAnim={selectedAnim}
                                onSelectAnim={setSelectedAnim}
                                onAdd={handleAddAnimation}
                                onAddDial={() => setAddDialModalOpen(true)}
                                onSave={onSave}
                            />
                        </div>

                        {/* RIGHT: Detail Panel */}
                        {selectedAnim ? (
                            <div className="h-full rounded-2xl overflow-hidden shadow-sm border border-[#E0DDD2] animate-in slide-in-from-right-4 duration-300 flex flex-col bg-white">
                                <div className="flex-1 overflow-y-auto custom-scrollbar">
                                    <AnimationDetailPanel
                                        anim={selectedAnim}
                                        onClose={() => setSelectedAnim(null)}
                                        onUpdate={handleUpdateAnimation}
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="w-80 h-full rounded-2xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center text-gray-300 p-6 text-center">
                                <div className="w-16 h-16 rounded-full bg-gray-50 mb-4 flex items-center justify-center">
                                    <Layers size={24} className="opacity-50" />
                                </div>
                                <p className="text-sm font-bold text-gray-400">No Animation Selected</p>
                                <p className="text-xs mt-1">Select an item from the timeline to edit details.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modals */}
            <AddAnimationModal
                isOpen={isAddModalOpen}
                onClose={() => setAddModalOpen(false)}
                onConfirm={handleConfirmAdd}
            />
            <AddDialogueModal
                isOpen={isAddDialModalOpen}
                onClose={() => setAddDialModalOpen(false)}
                onConfirm={handleConfirmAddDial}
            />
        </div>
    );
}
