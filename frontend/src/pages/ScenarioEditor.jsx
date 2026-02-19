import React, { useEffect, useMemo, useState } from "react";
import CharacterDetailEditor from "../components/CharacterDetailEditor";
import scenarioService from "../services/scenarioService";
import {
    ArrowDown,
    ArrowUp,
    Check,
    ChevronDown,
    ChevronRight,
    ExternalLink,
    FileText,
    FolderEdit,
    Filter,
    Layers,
    MessageSquare,
    Pause,
    Play,
    Plus,
    Repeat,
    RotateCcw,
    Save,
    Search,
    Trash2,
    User,
    Volume2,
    Wind,
    X,
    Zap,
    MapPin

} from "lucide-react";
import { userAPI, fileAPI } from "../services/api";
import { useAuth } from "../context/AuthContext";
import Sidebar from "../components/Sidebar";

/**
 * Scenario Editor v6 (phase-based) with Firebase Integration
 */

// -------------------------
// Small helpers
// -------------------------
const cx = (...c) => c.filter(Boolean).join(" ");
const uid = (prefix) => `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

const statusCfg = {
    todo: { pill: "bg-[#E0DDD2] text-[#481619] font-bold px-2.5", dot: "bg-[#481619]/40" },
    "in-progress": { pill: "bg-[#6078EA] text-white font-bold px-2.5 shadow-md shadow-[#6078EA]/20", dot: "bg-white" },
    done: { pill: "bg-emerald-600 text-white font-bold px-2.5 shadow-md shadow-emerald-500/20", dot: "bg-white" },
};

const envCfg = {
    sound: { icon: Volume2, pill: "bg-green-100 text-green-800" },
    particles: { icon: Wind, pill: "bg-cyan-100 text-cyan-800" },
    physics: { icon: Zap, pill: "bg-orange-100 text-orange-800" },
    lighting: { icon: MessageSquare, pill: "bg-yellow-100 text-yellow-800" },
};

// -------------------------
// UI Primitives
// -------------------------
function Pill({ children, className }) {
    return (
        <span
            className={cx(
                "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                className
            )}
        >
            {children}
        </span>
    );
}

function IconBadge({ Icon, className }) {
    return (
        <div className={cx("w-8 h-8 rounded-xl flex items-center justify-center", className)}>
            <Icon size={16} />
        </div>
    );
}

function ModalShell({ title, subtitle, onClose, children, footer }) {
    return (
        <div className="fixed inset-0 z-[80] bg-black/30 flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="w-full max-w-xl bg-white rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="p-4 border-b border-[#E0DDD2] flex items-start justify-between bg-[#E0DDD2]/20">
                    <div>
                        <div className="text-lg font-semibold text-[#481619]">{title}</div>
                        {subtitle && <div className="text-sm text-[#481619]/60 mt-0.5">{subtitle}</div>}
                    </div>
                    <button className="p-2 rounded-lg hover:bg-[#E0DDD2]/50 transition-colors" onClick={onClose}>
                        <X size={18} className="text-[#481619]/60" />
                    </button>
                </div>
                <div className="p-6 max-h-[70vh] overflow-y-auto">{children}</div>
                {footer && <div className="p-4 border-t border-[#E0DDD2] bg-[#E0DDD2]/10 flex justify-end gap-3">{footer}</div>}
            </div>
        </div>
    );
}

function DeleteConfirmModal({ isOpen, onClose, onConfirm, title, message }) {
    if (!isOpen) return null;
    return (
        <ModalShell
            title={title || "Confirm Delete"}
            onClose={onClose}
            footer={
                <>
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-sm font-medium text-[#481619]/70 hover:bg-[#E0DDD2]/50 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                        className="px-4 py-2 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 shadow-md transition-all"
                    >
                        Delete
                    </button>
                </>
            }
        >
            <div className="flex flex-col items-center text-center py-4">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center text-red-600 mb-4">
                    <Trash2 size={32} />
                </div>
                <p className="text-[#481619]/80 text-base">{message || "Are you sure you want to delete this item? This action cannot be undone."}</p>
            </div>
        </ModalShell>
    );
}

// -------------------------
// Added Modals
// -------------------------



function AddPositionModal({ onClose, onConfirm }) {
    const [name, setName] = useState("");
    const [rangeLabel, setRangeLabel] = useState("");
    const [description, setDescription] = useState("");

    const handleConfirm = () => {
        if (!name) return;
        onConfirm({ name, rangeLabel, description });
    };

    return (
        <ModalShell
            title="Add New Position"
            subtitle="Create a new phase in the scenario."
            onClose={onClose}
            footer={
                <>
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#481619]/70 hover:bg-[#E0DDD2]/50 rounded-lg transition-colors">Cancel</button>
                    <button onClick={handleConfirm} disabled={!name} className="px-6 py-2 text-sm font-bold text-white bg-[#6078EA] hover:bg-[#4a5fc1] rounded-lg transition-colors disabled:opacity-50">Create Position</button>
                </>
            }
        >
            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Position Name <span className="text-red-500">*</span></label>
                    <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. At the Gate" className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none placeholder:text-[#481619]/30" />
                </div>
                <div>
                    <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Range / Tag</label>
                    <input value={rangeLabel} onChange={e => setRangeLabel(e.target.value)} placeholder="e.g. Position 01" className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none placeholder:text-[#481619]/30" />
                </div>
                <div>
                    <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Description</label>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Briefly describe what happens..." className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none resize-none placeholder:text-[#481619]/30" />
                </div>
            </div>
        </ModalShell>
    );
}

function AddCharacterModal({ onClose, onConfirm, users = [], existingCharacters = [] }) {
    const [name, setName] = useState("");
    const [role, setRole] = useState("");
    const [placement, setPlacement] = useState("");
    const [assignee, setAssignee] = useState("");

    // Autocomplete state
    const [showSuggestions, setShowSuggestions] = useState(false);
    const suggestions = useMemo(() => {
        if (!name.trim()) return [];
        const lowerName = name.toLowerCase();
        return existingCharacters.filter(c =>
            c.name.toLowerCase().includes(lowerName) &&
            c.name.toLowerCase() !== lowerName // Don't show if exact match already typed
        );
    }, [name, existingCharacters]);

    const handleConfirm = () => {
        if (!name) return;
        onConfirm({ name, role, placement, assignee });
    };

    const handleSelectCharacter = (char) => {
        setName(char.name);
        setRole(char.role || "");
        setAssignee(char.assignee || "");
        setShowSuggestions(false);
    };

    return (
        <ModalShell
            title="Add Character"
            subtitle="Add a new character to this position."
            onClose={onClose}
            footer={
                <>
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#481619]/70 hover:bg-[#E0DDD2]/50 rounded-lg transition-colors">Cancel</button>
                    <button onClick={handleConfirm} disabled={!name} className="px-6 py-2 text-sm font-bold text-white bg-[#6078EA] hover:bg-[#4a5fc1] rounded-lg transition-colors disabled:opacity-50">Add Character</button>
                </>
            }
        >
            <div className="space-y-4" onClick={() => setShowSuggestions(false)}>
                <div className="relative">
                    <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Character Name <span className="text-red-500">*</span></label>
                    <input
                        autoFocus
                        value={name}
                        onChange={e => {
                            setName(e.target.value);
                            setShowSuggestions(true);
                        }}
                        onFocus={() => setShowSuggestions(true)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="e.g. Guard 01"
                        className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none placeholder:text-[#481619]/30"
                        autoComplete="off"
                    />
                    {/* Autocomplete Dropdown */}
                    {showSuggestions && suggestions.length > 0 && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-[#E0DDD2] rounded-xl shadow-lg max-h-48 overflow-y-auto">
                            {suggestions.map((char, idx) => (
                                <button
                                    key={idx}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleSelectCharacter(char);
                                    }}
                                    className="w-full text-left px-3 py-2 hover:bg-[#6078EA]/10 transition-colors flex items-center justify-between group"
                                >
                                    <div>
                                        <div className="font-medium text-[#481619] group-hover:text-[#6078EA]">{char.name}</div>
                                        <div className="text-xs text-[#481619]/60 group-hover:text-[#6078EA]/80">{char.role}</div>
                                    </div>
                                    {char.assignee && (
                                        <span className="text-[10px] bg-[#E0DDD2]/50 text-[#481619]/60 px-1.5 py-0.5 rounded group-hover:bg-[#6078EA]/10 group-hover:text-[#6078EA]">
                                            @{char.assignee}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Role</label>
                        <input value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. Security" className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none placeholder:text-[#481619]/30" />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Assignee</label>
                        <select value={assignee} onChange={e => setAssignee(e.target.value)} className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none text-[#481619]">
                            <option value="">Unassigned</option>
                            {users && users.length > 0 ? (
                                users.map(u => (
                                    <option key={u._id || u.id} value={u.firstName || u.name}>
                                        {u.firstName ? `${u.firstName} ${u.lastName || ''}` : u.name}
                                    </option>
                                ))
                            ) : (
                                <option disabled value="">No users found</option>
                            )}
                        </select>
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-[#481619]/60 uppercase tracking-wider mb-1.5">Initial Placement</label>
                    <input value={placement} onChange={e => setPlacement(e.target.value)} placeholder="e.g. Next to the door" className="w-full px-3 py-2 border border-[#E0DDD2] rounded-xl focus:ring-2 focus:ring-[#6078EA]/20 outline-none placeholder:text-[#481619]/30" />
                </div>
            </div>
        </ModalShell>
    );
}

function AddEnvironmentModal({ onClose, onConfirm }) {
    const [name, setName] = useState("");
    const [type, setType] = useState("sound");
    const [description, setDescription] = useState("");

    const handleConfirm = () => {
        if (!name) return;
        onConfirm({ name, type, description });
    };

    return (
        <ModalShell
            title="Add Environment / Effect"
            subtitle="Add a sound, lighting, or particle effect."
            onClose={onClose}
            footer={
                <>
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#481619]/70 hover:bg-[#E0DDD2]/50 rounded-lg transition-colors">Cancel</button>
                    <button onClick={handleConfirm} disabled={!name} className="px-6 py-2 text-sm font-bold text-white bg-[#481619] hover:bg-[#3a1114] rounded-lg transition-colors disabled:opacity-50">Add Item</button>
                </>
            }
        >
            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Item Name <span className="text-red-500">*</span></label>
                    <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Wind Howl" className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#481619]/20 outline-none" />
                </div>
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Type</label>
                    <div className="grid grid-cols-4 gap-2">
                        {Object.keys(envCfg).map(k => (
                            <button
                                key={k}
                                onClick={() => setType(k)}
                                className={cx(
                                    "flex flex-col items-center justify-center p-2 rounded-xl border transition-all text-xs font-medium capitalize",
                                    type === k ? "bg-[#481619]/10 border-[#481619] text-[#481619]" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                                )}
                            >
                                {k}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Description</label>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Details about this effect..." className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#481619]/20 outline-none resize-none" />
                </div>
            </div>
        </ModalShell>
    );
}

// -------------------------
// Cards: Characters & Environment
// -------------------------
function CharacterCardRow({ c, onClick, onDelete }) {
    const done = c.animations?.filter((a) => a.status === "done").length || 0;
    const total = c.animations?.length || 0;
    const hasCues = c.cues?.length > 0;

    return (
        <div className="group relative">
            <button
                onClick={onClick}
                className="w-full text-left p-3 rounded-xl bg-white border border-[#E0DDD2] hover:border-[#6078EA]/50 hover:shadow-md transition-all h-full flex flex-col"
            >
                <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-[#481619]/10 text-[#481619] group-hover:bg-[#6078EA] group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                        <User size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                            <div className="font-bold text-[#481619] truncate">{c.name}</div>
                        </div>
                        <div className="text-xs text-[#481619]/60 mt-0.5">{c.role}</div>
                        <div className="text-xs text-[#481619]/40 mt-0.5 flex items-center gap-1">
                            <MapPin size={10} /> {c.placement}
                        </div>
                    </div>
                </div>

                <div className="mt-auto space-y-2">
                    <div className="flex items-center gap-2 text-xs">
                        <Pill className={statusCfg[c.status]?.pill || statusCfg.todo.pill}>
                            {c.status}
                        </Pill>
                        {c.assignee && (
                            <span className="bg-[#E0DDD2]/50 text-[#481619]/60 px-1.5 py-0.5 rounded text-[10px] font-medium">@{c.assignee}</span>
                        )}
                    </div>

                    <div className="w-full h-1.5 bg-[#E0DDD2]/50 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-[#6078EA] transition-all duration-500"
                            style={{ width: `${total ? (done / total) * 100 : 0}%` }}
                        />
                    </div>
                    <div className="flex justify-between text-[10px] text-[#481619]/40 font-medium uppercase tracking-wide">
                        <span>{done}/{total} Done</span>
                        <span>{hasCues ? 'Has Cues' : ''}</span>
                    </div>
                </div>
            </button>
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(c.id);
                }}
                className="absolute top-2 right-2 p-1.5 bg-white rounded-lg border border-[#E0DDD2] text-[#481619]/40 hover:text-red-600 hover:border-red-200 shadow-sm opacity-0 group-hover:opacity-100 transition-all"
                title="Delete Character"
            >
                <Trash2 size={14} />
            </button>
        </div>
    );
}

function EnvironmentRow({ item, onToggle, onClick, onDelete }) {
    const CfgIcon = (envCfg[item.type] || envCfg.particles).icon;
    return (
        <div className="group relative">
            <div
                onClick={onClick}
                className="p-3 rounded-xl border border-[#E0DDD2] bg-white flex items-start gap-3 hover:border-[#6078EA]/50 hover:shadow-sm transition-all cursor-pointer"
            >
                <IconBadge
                    Icon={CfgIcon}
                    className={cx(
                        "bg-[#E0DDD2]/30 text-[#481619]/60",
                        item.type === "sound" && "bg-green-50 text-green-600",
                        item.type === "particles" && "bg-cyan-50 text-cyan-600",
                        item.type === "physics" && "bg-orange-50 text-orange-600",
                        item.type === "lighting" && "bg-yellow-50 text-yellow-600"
                    )}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 justify-between">
                        <div className="font-medium text-[#481619] truncate">{item.name}</div>
                        <Pill className={statusCfg[item.status]?.pill || statusCfg.todo.pill}>
                            {item.status}
                        </Pill>
                    </div>
                    <div className="text-xs text-[#481619]/60 mt-1 line-clamp-2">{item.description || "No description"}</div>

                    <div className="mt-2 flex items-center gap-2 text-xs text-[#481619]/40">
                        <span className="capitalize bg-[#E0DDD2]/50 px-1.5 py-0.5 rounded border border-[#E0DDD2]">{item.type}</span>
                    </div>
                </div>
            </div>
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                }}
                className="absolute top-2 right-2 p-1.5 bg-white rounded-lg border border-[#E0DDD2] text-[#481619]/40 hover:text-red-600 hover:border-red-200 shadow-sm opacity-0 group-hover:opacity-100 transition-all"
                title="Delete"
            >
                <Trash2 size={14} />
            </button>
        </div>
    );
}

// -------------------------
// Main Component
// -------------------------
export default function ScenarioEditor() {
    const { user } = useAuth();
    const [phases, setPhases] = useState([]);
    const [selectedPhaseId, setSelectedPhaseId] = useState(null);
    const [query, setQuery] = useState("");
    const [editingCharacter, setEditingCharacter] = useState(null);

    // Modals state
    const [isAddPositionOpen, setAddPositionOpen] = useState(false);
    const [isAddCharacterOpen, setAddCharacterOpen] = useState(false);
    const [isAddEnvironmentOpen, setAddEnvironmentOpen] = useState(false);

    // Custom Delete Modal State
    const [deleteConfirm, setDeleteConfirm] = useState({
        isOpen: false,
        title: "",
        subtitle: "",
        onConfirm: null
    });

    // Custom Image Modal State
    const [fullscreenImage, setFullscreenImage] = useState(null);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const fileInputRef = React.useRef(null);

    const [users, setUsers] = useState([]);

    // Initialize DB and subscribe
    useEffect(() => {
        // 1. Initialize (Seed if needed)
        scenarioService.initialize();

        // 1b. Fetch users
        if (userAPI && typeof userAPI.getAll === 'function') {
            userAPI.getAll().then(setUsers).catch(err => console.error("Failed to fetch users", err));
        } else {
            console.warn("userAPI.getAll is not available");
        }

        // 2. Subscribe
        const unsubscribe = scenarioService.subscribeToPhases((data) => {
            // Sort phases by their 'order' property
            const sortedData = [...data].sort((a, b) => (a.order || 0) - (b.order || 0));
            setPhases(sortedData);
            // Determine initial selection
            if (!selectedPhaseId && sortedData.length > 0) {
                setSelectedPhaseId(sortedData[0].id);
            } else if (selectedPhaseId && !sortedData.some(p => p.id === selectedPhaseId)) {
                // If selected phase was deleted, select the first available or null
                setSelectedPhaseId(sortedData.length > 0 ? sortedData[0].id : null);
            }
        });

        return () => unsubscribe();
    }, [selectedPhaseId]);

    // Derived state
    const selectedPhase = phases.find((p) => p.id === selectedPhaseId) || phases[0];
    const filteredPhases = useMemo(() => {
        const q = query.toLowerCase();

        return phases.filter((p) => {
            const originalIndex = phases.findIndex(ph => ph.id === p.id);
            const posNum = String(originalIndex + 1).padStart(2, "0");
            return p.name?.toLowerCase().includes(q) || posNum.includes(q);
        }).sort((a, b) => {
            const aName = a.name?.toLowerCase() || "";
            const bName = b.name?.toLowerCase() || "";

            const aStarts = aName.startsWith(q);
            const bStarts = bName.startsWith(q);

            if (aStarts && !bStarts) return -1;
            if (!aStarts && bStarts) return 1;

            // Maintain original order for remaining items (already sorted by 'order' in phases)
            return (a.order || 0) - (b.order || 0);
        });
    }, [phases, query]);

    // Calculate unique characters from all phases
    const uniqueCharacters = useMemo(() => {
        const charMap = new Map();
        phases.forEach(p => {
            p.characters?.forEach(c => {
                if (!c.name) return;
                // Keep the most populated version of the character (e.g. with role/assignee)
                // or just the first one found. Here we'll overwrite to get the "latest" state logic if we wanted,
                // but getting *any* instance with role/assignee is good.
                if (!charMap.has(c.name) || (!charMap.get(c.name).role && c.role)) {
                    charMap.set(c.name, {
                        name: c.name,
                        role: c.role,
                        assignee: c.assignee
                    });
                }
            });
        });
        return Array.from(charMap.values());
    }, [phases]);

    // --- Handlers ---

    const handleConfirmAddPosition = async (data) => {
        try {
            await scenarioService.addPhase({
                name: data.name,
                rangeLabel: data.rangeLabel || "New Position",
                description: data.description || "",
                characters: [],
                environment: [],
                dialogue: [],
                positions: [],
                order: phases.length + 1
            });
            setAddPositionOpen(false);
        } catch (err) {
            console.error(err);
            alert("Failed to add position");
        }
    };

    const handleConfirmAddCharacter = async (data) => {
        if (!selectedPhase) return;
        try {
            const newChar = {
                id: uid("c"),
                name: data.name,
                role: data.role || "TBD",
                placement: data.placement || "TBD",
                assignee: data.assignee || "",
                status: "todo",
                animations: [],
                cues: []
            };
            const newChars = [...(selectedPhase.characters || []), newChar];
            await scenarioService.updatePhase(selectedPhaseId, { characters: newChars });
            setAddCharacterOpen(false);
        } catch (err) {
            console.error(err);
            alert("Failed to add character");
        }
    };

    const handleConfirmAddEnvironment = async (data) => {
        if (!selectedPhase) return;
        try {
            const newEnv = {
                id: uid("e"),
                name: data.name,
                type: data.type,
                description: data.description || "",
                status: "todo",
                link: ""
            };
            const newEnvs = [...(selectedPhase.environment || []), newEnv];
            await scenarioService.updatePhase(selectedPhaseId, { environment: newEnvs });
            setAddEnvironmentOpen(false);
        } catch (err) {
            console.error(err);
            alert("Failed to add environment item");
        }
    };

    // -- Generic Delete Handler to show Modal --
    const requestDelete = (title, subtitle, confirmFn) => {
        setDeleteConfirm({
            isOpen: true,
            title,
            subtitle,
            onConfirm: async () => {
                await confirmFn();
                setDeleteConfirm(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    const handleCharacterDelete = (charId) => {
        if (!selectedPhase) return;
        requestDelete(
            "Delete Character?",
            "This action cannot be undone.",
            async () => {
                const newChars = selectedPhase.characters.filter((c) => c.id !== charId);
                await scenarioService.updatePhase(selectedPhaseId, { characters: newChars });
            }
        );
    };

    const handleEnvDelete = (envId) => {
        if (!selectedPhase) return;
        requestDelete(
            "Delete Item?",
            "Remove this environment item?",
            async () => {
                const newEnv = selectedPhase.environment.filter((e) => e.id !== envId);
                await scenarioService.updatePhase(selectedPhaseId, { environment: newEnv });
            }
        );
    };

    const handlePhaseDelete = (phaseId) => {
        requestDelete(
            "Delete Position?",
            "This will remove the position and all its characters.",
            async () => {
                await scenarioService.deletePhase(phaseId);
                if (selectedPhaseId === phaseId) {
                    setSelectedPhaseId(phases.find(p => p.id !== phaseId)?.id || null);
                }
            }
        );
    };

    const handleCharacterClick = (char) => {
        setEditingCharacter(char);
    };

    // Called by DetailEditor when user saves or updates
    const handleCharacterSave = async (updatedChar) => {
        if (!selectedPhase) return;

        // Replace the character in the array
        const newChars = selectedPhase.characters.map(c =>
            c.id === updatedChar.id ? updatedChar : c
        );

        try {
            await scenarioService.updatePhase(selectedPhaseId, { characters: newChars });
            // Update local state to reflect changes immediately in the modal (though subscription should handle it too)
            setEditingCharacter(updatedChar);
        } catch (err) {
            console.error(err);
            alert("Failed to save character changes");
        }
    };

    // Reordering Logic
    const handleMovePhase = async (e, index, direction) => {
        e.stopPropagation();
        if ((direction === -1 && index === 0) || (direction === 1 && index === phases.length - 1)) return;

        const newPhases = [...phases];
        const targetIndex = index + direction;

        // Swap elements
        [newPhases[index], newPhases[targetIndex]] = [newPhases[targetIndex], newPhases[index]];

        // Reassign orders based on new index
        newPhases.forEach((p, idx) => {
            p.order = idx + 1;
        });

        // Optimistic update (optional but good for UX)
        setPhases(newPhases);

        // Persist to DB
        await scenarioService.updatePhaseOrder(newPhases);
    };


    // --- Render ---

    // If we are editing a character, show the Detail Editor (full screen overlay style)
    if (editingCharacter) {
        return (
            <div className="fixed inset-0 z-50 bg-white">
                <CharacterDetailEditor
                    character={editingCharacter}
                    phase={selectedPhase}
                    onBack={() => setEditingCharacter(null)}
                    onSave={handleCharacterSave}
                    team={users}
                />
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-[#E0DDD2]/20 overflow-hidden text-sm">
            <Sidebar />
            <div className="flex-1 flex overflow-hidden">
                {/* Left Sidebar: Phases */}
                <div className="flex flex-col border-r border-[#E0DDD2] bg-[#fdfdfd] h-full shrink-0 shadow-sm z-10 w-full lg:w-[340px]">
                    <div className="p-5 border-b border-[#E0DDD2] shrink-0 bg-white">
                        <div className="flex items-center justify-between mb-4">
                            <div className="font-bold text-lg text-[#481619] tracking-tight">Positions</div>
                            <button
                                onClick={() => setAddPositionOpen(true)}
                                className="p-2 rounded-lg bg-[#481619] text-white hover:bg-[#6078EA] transition-all shadow-md hover:shadow-lg"
                                title="Add Position"
                            >
                                <Plus size={18} />
                            </button>
                        </div>
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#481619]/40" />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search position…"
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E0DDD2] bg-white focus:outline-none focus:ring-2 focus:ring-[#6078EA]/20 text-sm text-[#481619] placeholder:text-[#481619]/30 transition-all shadow-sm"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {filteredPhases.map((p) => {
                            const isActive = p.id === selectedPhaseId;
                            const originalIndex = phases.findIndex(ph => ph.id === p.id);
                            const done = p.characters?.filter((c) => c.status === "done").length || 0;
                            const total = p.characters?.length || 0;
                            const envDone = p.environment?.filter((e) => e.status === "done").length || 0;
                            const envTotal = p.environment?.length || 0;

                            return (
                                <div
                                    key={p.id}
                                    onClick={() => setSelectedPhaseId(p.id)}
                                    className={cx(
                                        "group relative flex items-start gap-3 p-4 cursor-pointer transition-all rounded-xl border",
                                        isActive
                                            ? "bg-white border-[#481619] shadow-md ring-1 ring-[#481619]/10"
                                            : "bg-[#F9F8F6] border-transparent hover:border-[#E0DDD2] hover:shadow-sm"
                                    )}
                                >
                                    {isActive && <div className="absolute left-0 top-3 bottom-3 w-1.5 bg-[#481619] rounded-r-full" />}

                                    <div
                                        className={cx(
                                            "w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 transition-all shadow-sm",
                                            isActive ? "bg-[#481619] text-white shadow-[#481619]/20" : "bg-[#E0DDD2]/40 text-[#481619]/60"
                                        )}
                                    >
                                        {String(originalIndex + 1).padStart(2, "0")}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className={cx("font-bold truncate text-sm mb-0.5", isActive ? "text-[#481619]" : "text-[#481619]/80")}>
                                            {p.name}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 mb-2">
                                            <span className="text-[10px] font-medium text-[#481619]/50 bg-[#E0DDD2]/30 px-1.5 py-0.5 rounded border border-[#E0DDD2]/50">{p.rangeLabel}</span>
                                        </div>

                                        <div className="flex items-center gap-3">
                                            <div className="flex items-center gap-1 text-[10px] font-bold text-[#481619]/40 bg-[#E0DDD2]/20 px-1.5 py-0.5 rounded-md">
                                                <User size={10} />
                                                <span>{done}/{total}</span>
                                            </div>
                                            <div className="flex items-center gap-1 text-[10px] font-bold text-[#481619]/40 bg-[#E0DDD2]/20 px-1.5 py-0.5 rounded-md">
                                                <Wind size={10} />
                                                <span>{envDone}/{envTotal}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Reorder & Delete Controls */}
                                    <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-all absolute right-2 top-2 bg-white/80 backdrop-blur-sm p-1 rounded-lg shadow-sm border border-[#E0DDD2]/50">
                                        <button
                                            onClick={(e) => handleMovePhase(e, originalIndex, -1)}
                                            disabled={originalIndex === 0}
                                            className="p-1 rounded hover:bg-[#E0DDD2] text-[#481619]/40 hover:text-[#481619]"
                                            title="Move Up"
                                        >
                                            <ArrowUp size={12} />
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handlePhaseDelete(p.id);
                                            }}
                                            className="p-1 rounded hover:bg-red-50 text-[#481619]/20 hover:text-red-600"
                                            title="Delete Position"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                        <button
                                            onClick={(e) => handleMovePhase(e, originalIndex, 1)}
                                            disabled={originalIndex === phases.length - 1}
                                            className="p-1 rounded hover:bg-[#E0DDD2] text-[#481619]/40 hover:text-[#481619]"
                                            title="Move Down"
                                        >
                                            <ArrowDown size={12} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="flex-1 flex flex-col min-w-0 bg-[#E0DDD2]/20 h-full overflow-hidden">
                    {selectedPhase ? (
                        <div className="h-full flex flex-col overflow-y-auto p-8">

                            {/* Image Hero Section - Moved to Top */}
                            {/* Image Hero Section - Moved to Top */}
                            <div className="mb-8 relative group/hero">
                                {(() => {
                                    const images = selectedPhase.images || (selectedPhase.imageUrl ? [selectedPhase.imageUrl] : []);
                                    const hasImages = images.length > 0;
                                    const currentImg = images[currentImageIndex] || images[0];
                                    const isAdmin = user && (user.role === 'admin' || (user.name && user.name.toLowerCase().includes('vahid')));

                                    const handleImageUpload = async (e) => {
                                        const file = e.target.files[0];
                                        if (!file) return;

                                        try {
                                            const response = await fileAPI.upload(file);
                                            const newImages = [...images, response.fileUrl];
                                            const updatedPhase = { ...selectedPhase, images: newImages, imageUrl: newImages[0] }; // Sync imageUrl for backward compat

                                            const newPhases = phases.map(p => p.id === selectedPhaseId ? updatedPhase : p);
                                            setPhases(newPhases);
                                            scenarioService.updatePhase(selectedPhaseId, { images: newImages, imageUrl: newImages[0] });
                                            setCurrentImageIndex(newImages.length - 1); // Switch to new image
                                        } catch (error) {
                                            console.error("Failed to upload image:", error);
                                            alert("Failed to upload image.");
                                        }
                                    };

                                    const handleDeleteImage = (e) => {
                                        e.stopPropagation();
                                        if (!confirm("Delete this image?")) return;

                                        const newImages = images.filter((_, i) => i !== currentImageIndex);
                                        const updatedPhase = { ...selectedPhase, images: newImages, imageUrl: newImages.length > 0 ? newImages[0] : "" };

                                        const newPhases = phases.map(p => p.id === selectedPhaseId ? updatedPhase : p);
                                        setPhases(newPhases);
                                        scenarioService.updatePhase(selectedPhaseId, { images: newImages, imageUrl: updatedPhase.imageUrl });
                                        setCurrentImageIndex(prev => Math.max(0, prev - 1));
                                    };

                                    return (
                                        <div className="bg-white rounded-2xl border-2 border-dashed border-[#E0DDD2] flex flex-col items-center justify-center text-center overflow-hidden hover:border-[#6078EA]/50 transition-colors relative h-[320px]">
                                            {hasImages ? (
                                                <div className="relative w-full h-full bg-black/5 group/img"
                                                    onClick={() => setFullscreenImage(currentImg)}
                                                >
                                                    <img
                                                        src={currentImg}
                                                        alt="Position"
                                                        className="w-full h-full object-contain cursor-pointer"
                                                    />

                                                    {/* Navigation Arrows */}
                                                    {images.length > 1 && (
                                                        <>
                                                            <button
                                                                className="absolute left-2 top-1/2 -translate-y-1/2 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors z-10"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setCurrentImageIndex(prev => (prev - 1 + images.length) % images.length);
                                                                }}
                                                            >
                                                                <ChevronDown size={20} className="rotate-90" />
                                                            </button>
                                                            <button
                                                                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors z-10"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setCurrentImageIndex(prev => (prev + 1) % images.length);
                                                                }}
                                                            >
                                                                <ChevronRight size={20} />
                                                            </button>

                                                            {/* Dots Indicator */}
                                                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10 px-3 py-1.5 bg-black/30 backdrop-blur-sm rounded-full">
                                                                {images.map((_, idx) => (
                                                                    <div
                                                                        key={idx}
                                                                        className={cx(
                                                                            "w-2 h-2 rounded-full transition-all",
                                                                            idx === currentImageIndex ? "bg-white scale-125" : "bg-white/50"
                                                                        )}
                                                                    />
                                                                ))}
                                                            </div>
                                                        </>
                                                    )}

                                                    {/* Hover overlay hint */}
                                                    <div className="absolute inset-0 bg-[#481619]/0 group-hover/img:bg-[#481619]/10 transition-all flex items-center justify-center pointer-events-none">
                                                        <div className="opacity-0 group-hover/img:opacity-100 bg-black/50 text-white px-3 py-1.5 rounded-full text-xs font-medium backdrop-blur-md transition-opacity">
                                                            Click to view full screen
                                                        </div>
                                                    </div>

                                                    {/* Admin Controls: Delete */}
                                                    {isAdmin && (
                                                        <button
                                                            className="absolute top-3 right-3 p-2 bg-white/90 rounded-xl text-red-600 shadow-lg opacity-0 group-hover/img:opacity-100 transition-all hover:scale-105 hover:bg-red-50 z-20"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setDeleteConfirm({
                                                                    isOpen: true,
                                                                    title: "Delete Image",
                                                                    message: "Are you sure you want to delete this image?",
                                                                    onConfirm: () => {
                                                                        const newImages = images.filter((_, i) => i !== currentImageIndex);
                                                                        const updatedPhase = { ...selectedPhase, images: newImages, imageUrl: newImages.length > 0 ? newImages[0] : "" };

                                                                        const newPhases = phases.map(p => p.id === selectedPhaseId ? updatedPhase : p);
                                                                        setPhases(newPhases);
                                                                        scenarioService.updatePhase(selectedPhaseId, { images: newImages, imageUrl: updatedPhase.imageUrl });
                                                                        setCurrentImageIndex(prev => Math.max(0, prev - 1));
                                                                    }
                                                                });
                                                            }}
                                                            title="Delete Image"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="py-12 flex flex-col items-center pointer-events-none">
                                                    <div className="w-16 h-16 bg-[#E0DDD2]/30 rounded-full flex items-center justify-center mb-4 text-[#481619]/40">
                                                        <FileText size={32} />
                                                    </div>
                                                    <h3 className="text-lg font-bold text-[#481619]">Active Visuals</h3>
                                                    <p className="text-[#481619]/60 text-sm mt-1 max-w-sm mx-auto">
                                                        No images added yet.
                                                    </p>
                                                </div>
                                            )}

                                            {/* Admin Controls: Add Image */}
                                            {isAdmin && images.length < 5 && (
                                                <>
                                                    <input
                                                        type="file"
                                                        ref={fileInputRef}
                                                        className="hidden"
                                                        accept="image/*"
                                                        onChange={handleImageUpload}
                                                    />
                                                    <button
                                                        className="absolute top-3 left-3 p-2 bg-[#481619] text-white rounded-xl shadow-lg opacity-0 group-hover/hero:opacity-100 transition-all hover:scale-105 hover:bg-[#6078EA] z-20 flex items-center gap-2"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            fileInputRef.current?.click();
                                                        }}
                                                        title="Add Image"
                                                    >
                                                        <Plus size={16} />
                                                        <span className="text-xs font-bold">Add Image</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>

                            <div className="mb-8">
                                <div className="flex items-start gap-4 mb-4">
                                    <div className="w-12 h-12 bg-[#481619] text-white rounded-xl flex items-center justify-center shadow-lg shadow-[#481619]/20 text-xl font-bold shrink-0">
                                        {/* Dynamic Number based on index */}
                                        {String(phases.findIndex(p => p.id === selectedPhase.id) + 1).padStart(2, "0")}
                                    </div>
                                    <div>
                                        <h1 className="text-3xl font-bold text-[#481619] tracking-tight">{selectedPhase.name}</h1>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="bg-[#E0DDD2]/40 text-[#481619]/80 px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wider border border-[#E0DDD2]">{selectedPhase.rangeLabel}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white p-6 rounded-2xl border border-[#E0DDD2] shadow-sm">
                                    <h4 className="text-xs font-bold text-[#481619]/40 uppercase tracking-widest mb-2">Description</h4>
                                    <p className="text-[#481619]/90 text-base leading-relaxed whitespace-pre-line">
                                        {selectedPhase.description || "No description provided for this position."}
                                    </p>
                                </div>
                            </div>

                            {/* Characters Section */}
                            <div className="mb-10">
                                <div className="flex items-center justify-between mb-4">
                                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                        <span className="w-8 h-8 rounded-lg bg-[#481619]/10 flex items-center justify-center text-[#481619]">
                                            <User size={18} />
                                        </span>
                                        Characters
                                    </h2>
                                    <button
                                        onClick={() => setAddCharacterOpen(true)}
                                        className="px-4 py-2 bg-[#481619] text-white rounded-xl hover:bg-[#6078EA] font-bold shadow-lg shadow-[#481619]/20 hover:scale-105 transition-all flex items-center gap-2 group"
                                    >
                                        <div className="bg-white/20 p-1 rounded-lg group-hover:bg-white/30 transition-colors">
                                            <Plus size={14} />
                                        </div>
                                        <span>Add Character</span>
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                    {selectedPhase.characters?.map((c) => (
                                        <CharacterCardRow
                                            key={c.id}
                                            c={c}
                                            onClick={() => handleCharacterClick(c)}
                                            onDelete={() => handleCharacterDelete(c.id)}
                                        />
                                    ))}
                                    {(!selectedPhase.characters || selectedPhase.characters.length === 0) && (
                                        <button
                                            onClick={() => setAddCharacterOpen(true)}
                                            className="col-span-full py-12 text-center text-gray-400 bg-white rounded-xl border-2 border-dashed border-gray-200 hover:border-[#6078EA]/50 hover:bg-[#6078EA]/5 transition-all flex flex-col items-center gap-3 group"
                                        >
                                            <div className="w-12 h-12 rounded-full bg-gray-50 flex items-center justify-center group-hover:bg-[#6078EA]/10 group-hover:text-[#6078EA] transition-colors">
                                                <Plus size={24} />
                                            </div>
                                            <span className="font-medium">No characters yet. Click to add one.</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Environment Section */}
                            <div className="mb-10">
                                <div className="flex items-center justify-between mb-4">
                                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                        <span className="w-8 h-8 rounded-lg bg-[#481619]/10 flex items-center justify-center text-[#481619]">
                                            <Wind size={18} />
                                        </span>
                                        Environment & FX
                                    </h2>
                                    <button
                                        onClick={() => setAddEnvironmentOpen(true)}
                                        className="px-4 py-2 bg-white border-2 border-gray-200 text-gray-700 rounded-xl hover:border-[#481619]/30 hover:text-[#481619] font-bold hover:bg-[#E0DDD2]/20 transition-all flex items-center gap-2"
                                    >
                                        <Plus size={16} /> Add Environment
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {selectedPhase.environment?.map((e) => (
                                        <EnvironmentRow
                                            key={e.id}
                                            item={e}
                                            onClick={() => { }}
                                            onDelete={() => handleEnvDelete(e.id)}
                                        />
                                    ))}
                                    {(!selectedPhase.environment || selectedPhase.environment.length === 0) && (
                                        <button
                                            onClick={() => setAddEnvironmentOpen(true)}
                                            className="col-span-full py-8 text-center text-gray-400 bg-white rounded-xl border-2 border-dashed border-gray-200 hover:border-[#481619]/30 hover:bg-[#E0DDD2]/20 transition-all flex flex-col items-center gap-2 group"
                                        >
                                            <span className="font-medium text-xs">No environment items.</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 space-y-4">
                            <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center">
                                <Layers size={32} />
                            </div>
                            <p className="font-medium">Select or create a position to begin</p>
                            <button onClick={() => setAddPositionOpen(true)} className="px-6 py-2 bg-[#6078EA] text-white rounded-xl font-bold hover:bg-[#4a5fc1] transition-all">
                                Create First Position
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Modals */}
            {isAddPositionOpen && <AddPositionModal onClose={() => setAddPositionOpen(false)} onConfirm={handleConfirmAddPosition} />}
            {isAddCharacterOpen && <AddCharacterModal onClose={() => setAddCharacterOpen(false)} onConfirm={handleConfirmAddCharacter} users={Array.isArray(users) ? users : []} existingCharacters={uniqueCharacters} />}
            {isAddEnvironmentOpen && <AddEnvironmentModal onClose={() => setAddEnvironmentOpen(false)} onConfirm={handleConfirmAddEnvironment} />}

            {/* Delete Confirmation Modal */}
            <DeleteConfirmModal
                isOpen={deleteConfirm.isOpen}
                onClose={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
                onConfirm={deleteConfirm.onConfirm}
                title={deleteConfirm.title}
                message={deleteConfirm.message}
            />

            {/* Fullscreen Image Modal - Simple Zoomable Overlay */}
            {fullscreenImage && (
                <div
                    className="fixed inset-0 z-[200] bg-[#481619]/90 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
                    onClick={() => setFullscreenImage(null)}
                >
                    <button
                        className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors"
                        onClick={() => setFullscreenImage(null)}
                    >
                        <X size={32} />
                    </button>
                    <img
                        src={fullscreenImage}
                        alt="Full View"
                        className="max-w-[95vw] max-h-[95vh] object-contain shadow-2xl rounded-lg"
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    );
}
