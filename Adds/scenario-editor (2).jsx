import React, { useState, useMemo, useEffect } from 'react';
import { 
  User, Wind, Play, Pause, RotateCcw,
  Clock, Trash2, Repeat, Layers, AlertTriangle,
  X, Image, FileText, Save, ExternalLink, Plus, Pencil, Check
} from 'lucide-react';

const initialData = {
  positions: [
    {
      id: 1,
      name: 'At the Gate',
      time: '00:00 - 00:45',
      duration: 45,
      description: 'Phaeton standing at stone gate entrance. Early morning, oil field atmosphere.',
      characters: [
        {
          id: 'c1',
          name: 'İsrafil',
          role: 'Driver',
          position: 'Driver seat',
          status: 'done',
          assignee: 'Anar',
          sequence: [
            { 
              id: 'a1', 
              type: 'self', 
              name: 'Idle sitting', 
              start: 0, 
              duration: 15, 
              loop: true, 
              status: 'done',
              description: 'İsrafil sits calmly on the driver seat, occasionally shifting weight. Hands rest on knees.',
              notes: 'Use subtle breathing animation. Reference: elderly_sit_idle_01.fbx'
            },
            { 
              id: 'a2', 
              type: 'self', 
              name: 'Check reins', 
              start: 20, 
              duration: 5, 
              loop: false, 
              status: 'done',
              description: 'Picks up leather reins, examines them briefly, adjusts grip.',
              notes: 'Hands interaction with reins prop required.'
            },
            { 
              id: 'a3', 
              type: 'self', 
              name: 'Look around', 
              start: 25, 
              duration: 10, 
              loop: false, 
              status: 'in-progress',
              description: 'Slowly turns head left to right, surveying the oil field. Eyes squint slightly against morning sun.',
              notes: 'Head tracking should feel natural, not robotic.'
            },
            { 
              id: 'a3b', 
              type: 'environment', 
              name: 'Dust Kicks up', 
              start: 25, 
              duration: 2, 
              status: 'todo',
              description: 'Small dust particles rise from ground near horse hooves as wind passes.',
              notes: 'Particle system - light brown, dissipates upward.'
            }
          ]
        }
      ]
    }
  ],
  team: ['Anar', 'Rufat', 'Elvin', 'Nicat']
};

const TYPE_CONFIG = {
  self: { bg: 'bg-blue-500', light: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', icon: User, label: 'Action' },
  environment: { bg: 'bg-purple-500', light: 'bg-purple-50', border: 'border-purple-200', text: 'text-purple-700', icon: Wind, label: 'Env/VFX' },
  character: { bg: 'bg-amber-500', light: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', icon: Layers, label: 'Interaction' },
};

const LABEL_WIDTH = 80;

// --- Detail Panel ---
const AnimationDetailPanel = ({ anim, onClose, onUpdate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({});

  useEffect(() => {
    if (anim) {
      setEditForm({
        start: anim.start,
        duration: anim.duration,
        loop: anim.loop || false,
        description: anim.description || '',
        notes: anim.notes || ''
      });
      setIsEditing(false);
    }
  }, [anim?.id]);

  if (!anim) return null;
  
  const config = TYPE_CONFIG[anim.type];
  const ConfigIcon = config.icon;
  const isInProgress = anim.status === 'in-progress';

  const handleSave = () => {
    onUpdate(anim.id, {
      start: parseFloat(editForm.start) || 0,
      duration: parseFloat(editForm.duration) || 1,
      loop: editForm.loop,
      description: editForm.description,
      notes: editForm.notes
    });
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditForm({
      start: anim.start,
      duration: anim.duration,
      loop: anim.loop || false,
      description: anim.description || '',
      notes: anim.notes || ''
    });
    setIsEditing(false);
  };

  return (
    <div className="bg-white border-l border-gray-200 w-80 flex-shrink-0 overflow-y-auto">
      <div className={`p-4 border-b ${config.light}`}>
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
          <button onClick={onClose} className="p-1.5 hover:bg-white/50 rounded-lg text-gray-500">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {!isEditing ? (
          <button
            onClick={() => setIsEditing(true)}
            className="w-full py-2.5 bg-violet-50 hover:bg-violet-100 text-violet-700 rounded-lg text-sm font-medium flex items-center justify-center gap-2 border border-violet-200 transition-colors"
          >
            <Pencil size={14} />
            Edit Animation
          </button>
        ) : (
          <div className="flex gap-2">
            <button onClick={handleCancel} className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium transition-colors">
              Cancel
            </button>
            <button onClick={handleSave} className="flex-1 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors">
              <Check size={14} /> Save
            </button>
          </div>
        )}

        {!isEditing ? (
          <div className="flex gap-4">
            <div className="flex-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Start</label>
              <p className="text-lg font-mono font-bold text-gray-900">{anim.start}s</p>
            </div>
            <div className="flex-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Duration</label>
              <p className="text-lg font-mono font-bold text-gray-900">{isInProgress ? '—' : anim.duration + 's'}</p>
            </div>
            <div className="flex-1">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Loop</label>
              <p className="text-lg font-bold text-gray-900">{anim.loop ? 'Yes' : 'No'}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Start (sec)</label>
                <input
                  type="number" min="0" step="1" value={editForm.start}
                  onChange={(e) => setEditForm({...editForm, start: e.target.value})}
                  className="w-full px-3 py-2 text-lg font-mono font-bold text-gray-900 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Duration (sec)</label>
                <input
                  type="number" min="0.1" step="0.5" value={editForm.duration}
                  onChange={(e) => setEditForm({...editForm, duration: e.target.value})}
                  className="w-full px-3 py-2 text-lg font-mono font-bold text-gray-900 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">Loop</label>
              <button
                onClick={() => setEditForm({...editForm, loop: !editForm.loop})}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-colors ${editForm.loop ? 'bg-violet-50 border-violet-200 text-violet-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}
              >
                <span className="font-medium">{editForm.loop ? 'Looping enabled' : 'No loop'}</span>
                <div className={`w-10 h-6 rounded-full p-1 transition-colors ${editForm.loop ? 'bg-violet-500' : 'bg-gray-300'}`}>
                  <div className={`w-4 h-4 rounded-full bg-white shadow-sm transform transition-transform ${editForm.loop ? 'translate-x-4' : 'translate-x-0'}`} />
                </div>
              </button>
            </div>
          </div>
        )}

        <div>
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">Status</label>
          <select 
            value={anim.status} 
            onChange={(e) => onUpdate(anim.id, { status: e.target.value })}
            className={`w-full text-sm px-3 py-2.5 rounded-lg border font-medium cursor-pointer
              ${anim.status === 'done' ? 'bg-green-50 border-green-200 text-green-700' : 
                anim.status === 'in-progress' ? 'bg-amber-50 border-amber-200 text-amber-700' : 
                'bg-gray-50 border-gray-200 text-gray-600'}`}
          >
            <option value="todo">To Do</option>
            <option value="in-progress">In Progress</option>
            <option value="done">Done</option>
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
            <FileText size={10} className="inline mr-1" /> Description
          </label>
          {!isEditing ? (
            <p className="text-sm text-gray-700 leading-relaxed bg-gray-50 p-3 rounded-lg">
              {anim.description || 'No description added yet.'}
            </p>
          ) : (
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm({...editForm, description: e.target.value})}
              rows={4} placeholder="Describe what happens in this animation..."
              className="w-full px-3 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
            />
          )}
        </div>

        <div>
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">Technical Notes</label>
          {!isEditing ? (
            anim.notes ? (
              <p className="text-xs text-gray-600 bg-amber-50 border border-amber-100 p-3 rounded-lg">{anim.notes}</p>
            ) : (
              <p className="text-xs text-gray-400 bg-gray-50 p-3 rounded-lg italic">No technical notes.</p>
            )
          ) : (
            <textarea
              value={editForm.notes}
              onChange={(e) => setEditForm({...editForm, notes: e.target.value})}
              rows={3} placeholder="Add technical notes, file references, etc..."
              className="w-full px-3 py-2 text-xs text-gray-700 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
            />
          )}
        </div>

        <div>
          <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
            <Image size={10} className="inline mr-1" /> Reference
          </label>
          <div className="aspect-video bg-gray-100 rounded-lg border-2 border-dashed border-gray-200 flex flex-col items-center justify-center text-gray-400 hover:border-violet-300 hover:bg-violet-50/50 cursor-pointer transition-colors">
            <Image size={24} className="mb-2" />
            <span className="text-xs font-medium">Click to add reference</span>
          </div>
        </div>

        <button 
          onClick={() => { onUpdate(anim.id, null, true); onClose(); }}
          className="w-full py-2.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center justify-center gap-2 border border-red-200"
        >
          <Trash2 size={14} /> Delete Animation
        </button>
      </div>
    </div>
  );
};

// --- Timeline Track Row ---
const TimelineRow = ({ label, anims, totalDuration, onSelect, selectedId }) => {
  const visibleAnims = anims.filter(a => a.status !== 'in-progress');

  return (
    <div className="flex h-12 border-b border-gray-100">
      <div className="flex-shrink-0 flex items-center px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-50 border-r border-gray-200" style={{ width: LABEL_WIDTH }}>
        {label}
      </div>
      <div className="flex-1 relative bg-gray-50/30">
        {visibleAnims.map(anim => {
          const left = (anim.start / totalDuration) * 100;
          const width = (anim.duration / totalDuration) * 100;
          const config = TYPE_CONFIG[anim.type];
          const isSelected = anim.id === selectedId;
          
          return (
            <button
              key={anim.id}
              onClick={() => onSelect(anim)}
              className={`absolute top-1.5 bottom-1.5 rounded border text-xs text-left px-2 overflow-hidden shadow-sm transition-all hover:z-20
                ${isSelected ? `${config.bg} text-white border-transparent ring-2 ring-violet-400` : `${config.light} ${config.border} ${config.text}`}`}
              style={{ left: `${left}%`, width: `${width}%`, minWidth: 50 }}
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

// --- Main Timeline ---
const SequenceReview = ({ sequence, duration, onUpdateAnim, selectedAnim, onSelectAnim }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const sortedSequence = useMemo(() => [...sequence].sort((a, b) => a.start - b.start), [sequence]);
  
  const completedAnims = sortedSequence.filter(a => a.status !== 'in-progress');
  const primaryTrack = completedAnims.filter(a => a.type === 'self');
  const secondaryTrack = completedAnims.filter(a => a.type !== 'self');

  const timelineEnd = useMemo(() => {
    if (completedAnims.length === 0) return 30;
    return Math.max(...completedAnims.map(a => a.start + a.duration), 30);
  }, [completedAnims]);

  const gaps = useMemo(() => {
    const gapList = [];
    let lastEnd = 0;
    [...primaryTrack].sort((a, b) => a.start - b.start).forEach(anim => {
      if (anim.start > lastEnd) gapList.push({ start: lastEnd, duration: anim.start - lastEnd });
      lastEnd = Math.max(lastEnd, anim.start + anim.duration);
    });
    return gapList;
  }, [primaryTrack]);

  useEffect(() => {
    let interval;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime(prev => {
          if (prev >= timelineEnd) { setIsPlaying(false); return 0; }
          return prev + 0.1;
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying, timelineEnd]);

  const formatTime = (t) => Math.floor(t) + '.' + Math.floor((t % 1) * 10);
  const roundedTime = Math.round(currentTime * 10) / 10;

  // Ruler marks
  const step = timelineEnd <= 30 ? 5 : 10;
  const rulerMarks = [];
  for (let i = 0; i <= timelineEnd; i += step) rulerMarks.push(i);

  const handleTimelineClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const newTime = (clickX / rect.width) * timelineEnd;
    setCurrentTime(Math.max(0, Math.min(newTime, timelineEnd)));
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setIsPlaying(!isPlaying)}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${isPlaying ? 'bg-red-100 text-red-600' : 'bg-violet-600 text-white hover:bg-violet-700'}`}
          >
            {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
          </button>
          <div>
            <div className="text-2xl font-mono font-bold text-gray-800">
              {formatTime(currentTime)}<span className="text-sm text-gray-400">s</span>
              <span className="text-sm text-gray-300 font-normal"> / {timelineEnd}s</span>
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

      {/* Timeline Area */}
      <div className="border-b border-gray-200">
        {/* Ruler */}
        <div className="flex h-7 border-b border-gray-100">
          <div className="flex-shrink-0 bg-gray-50 border-r border-gray-200" style={{ width: LABEL_WIDTH }} />
          <div className="flex-1 relative cursor-crosshair" onClick={handleTimelineClick}>
            {rulerMarks.map(t => (
              <div key={t} className="absolute top-0 bottom-0" style={{ left: `${(t / timelineEnd) * 100}%` }}>
                <span className="absolute top-1 left-0 -translate-x-1/2 text-[10px] text-gray-400">{t}s</span>
                <div className="absolute top-5 bottom-0 w-px bg-gray-200" />
              </div>
            ))}
            {/* Playhead */}
            <div className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-30" style={{ left: `${(currentTime / timelineEnd) * 100}%` }}>
              <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 bg-red-500 text-white text-[9px] px-1 rounded">{formatTime(currentTime)}</div>
            </div>
          </div>
        </div>

        {/* Tracks */}
        <div className="relative">
          <TimelineRow label="Actions" anims={primaryTrack} totalDuration={timelineEnd} onSelect={onSelectAnim} selectedId={selectedAnim?.id} />
          {secondaryTrack.length > 0 && (
            <TimelineRow label="Effects" anims={secondaryTrack} totalDuration={timelineEnd} onSelect={onSelectAnim} selectedId={selectedAnim?.id} />
          )}

          {/* Gap overlays */}
          <div className="absolute inset-0 pointer-events-none" style={{ left: LABEL_WIDTH }}>
            {gaps.map((g, i) => (
              <div key={i} className="absolute top-0 bottom-0 bg-red-100/40 border-x border-red-200"
                style={{ left: `${(g.start / timelineEnd) * 100}%`, width: `${(g.duration / timelineEnd) * 100}%` }} />
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="max-h-72 overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-gray-50 text-xs text-gray-500 font-medium uppercase sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 border-b border-gray-200">Start</th>
              <th className="px-4 py-3 border-b border-gray-200 w-full">Animation / Event</th>
              <th className="px-4 py-3 border-b border-gray-200">Duration</th>
              <th className="px-4 py-3 border-b border-gray-200">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {sortedSequence.map((anim, idx) => {
              const prev = sortedSequence[idx-1];
              const isGap = prev && prev.status !== 'in-progress' && anim.status !== 'in-progress' && (prev.start + prev.duration) < anim.start;
              const isActive = anim.status !== 'in-progress' && roundedTime >= anim.start && roundedTime < (anim.start + anim.duration);
              const isSelected = selectedAnim?.id === anim.id;
              const ConfigIcon = TYPE_CONFIG[anim.type].icon;
              const isInProgress = anim.status === 'in-progress';

              return (
                <React.Fragment key={anim.id}>
                  {isGap && (
                    <tr className="bg-red-50/30">
                      <td colSpan="4" className="px-4 py-1 text-center">
                        <span className="inline-flex items-center gap-1 text-[10px] text-red-400 font-medium">
                          <Clock size={10} /> Gap: {anim.start - (prev.start + prev.duration)}s
                        </span>
                      </td>
                    </tr>
                  )}
                  <tr onClick={() => onSelectAnim(anim)} className={`cursor-pointer transition-colors ${isSelected ? 'bg-violet-100' : isActive ? 'bg-violet-50' : 'hover:bg-gray-50'}`}>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{anim.start}s</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${TYPE_CONFIG[anim.type].light} ${TYPE_CONFIG[anim.type].text}`}>
                          <ConfigIcon size={16} />
                        </div>
                        <div>
                          <p className={`text-sm font-medium ${isSelected ? 'text-violet-700' : 'text-gray-900'}`}>{anim.name}</p>
                          <p className="text-[10px] text-gray-500 uppercase tracking-wide">{TYPE_CONFIG[anim.type].label}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {isInProgress ? <span className="text-gray-400">—</span> : <>{anim.duration}s {anim.loop && <Repeat size={12} className="inline ml-1 text-gray-400" />}</>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${anim.status === 'done' ? 'bg-green-100 text-green-700' : anim.status === 'in-progress' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
                        {anim.status === 'in-progress' ? 'In Prog' : anim.status === 'done' ? 'Done' : 'To Do'}
                      </span>
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
            <tr>
              <td colSpan="4" className="px-4 py-2 bg-gray-50">
                <button className="w-full py-2 border border-dashed border-gray-300 rounded-lg text-xs font-medium text-gray-500 hover:border-violet-400 hover:text-violet-600 hover:bg-white transition-all flex items-center justify-center gap-2">
                  <Plus size={14} /> Add Animation
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

// --- Main ---
export default function ScenarioEditor() {
  const [data, setData] = useState(initialData);
  const [selectedAnim, setSelectedAnim] = useState(null);

  const currentPosition = data.positions[0];
  const currentCharacter = currentPosition.characters[0];

  const handleUpdateAnimation = (animId, changes, isDelete = false) => {
    const updatedChars = currentPosition.characters.map(char => {
      let newSequence = isDelete 
        ? char.sequence.filter(a => a.id !== animId)
        : char.sequence.map(a => a.id === animId ? { ...a, ...changes } : a);
      return { ...char, sequence: newSequence };
    });

    const updatedPositions = data.positions.map(p => 
      p.id === currentPosition.id ? { ...p, characters: updatedChars } : p
    );

    setData({ ...data, positions: updatedPositions });
    
    if (selectedAnim && !isDelete) {
      const updated = updatedChars[0].sequence.find(a => a.id === animId);
      if (updated) setSelectedAnim(updated);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-xl flex items-center justify-center shadow-sm">
              <User size={20} className="text-white" />
            </div>
            <div>
              <h1 className="font-bold text-gray-900">{currentCharacter.name}</h1>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <span className="font-medium text-violet-600">{currentPosition.name}</span>
                <span className="text-gray-300">•</span>
                <span>{currentPosition.time}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium flex items-center gap-2">
              <ExternalLink size={16} /> Preview
            </button>
            <button className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 flex items-center gap-2">
              <Save size={16} /> Save
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <div className="flex-1 max-w-5xl mx-auto px-6 py-8">
          <div className="bg-white border border-gray-200 rounded-xl p-5 mb-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${currentCharacter.status === 'done' ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-500'}`}>
                <User size={24} />
              </div>
              <div>
                <p className="text-sm text-gray-500">{currentCharacter.role} • {currentCharacter.position}</p>
                <p className="text-xs text-gray-400 mt-1">{currentCharacter.sequence.length} animations in this position</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-500">Assigned to:</span>
              <div className="px-3 py-1.5 bg-orange-100 text-orange-700 rounded-full text-sm font-medium">{currentCharacter.assignee}</div>
            </div>
          </div>

          <SequenceReview 
            sequence={currentCharacter.sequence} 
            duration={currentPosition.duration}
            onUpdateAnim={handleUpdateAnimation}
            selectedAnim={selectedAnim}
            onSelectAnim={setSelectedAnim}
          />

          <div className="flex gap-6 mt-6 text-xs text-gray-500">
            <div className="flex items-center gap-2"><div className="w-3 h-3 bg-blue-500 rounded" /> Action</div>
            <div className="flex items-center gap-2"><div className="w-3 h-3 bg-purple-500 rounded" /> Environment/VFX</div>
            <div className="flex items-center gap-2"><div className="w-3 h-3 bg-red-400 rounded" /> Gap Warning</div>
          </div>
        </div>

        {selectedAnim && (
          <AnimationDetailPanel anim={selectedAnim} onClose={() => setSelectedAnim(null)} onUpdate={handleUpdateAnimation} />
        )}
      </div>
    </div>
  );
}
