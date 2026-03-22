
import React, { useState } from 'react';
import { CheckCircle2, Circle, Sparkles, Pencil, Plus, Trash2, X, Check } from 'lucide-react';
import { SmallPromise } from '../types';

interface SmallPromisesProps {
  promises: SmallPromise[];
  onToggle: (id: string) => void;
  onAdd?: (text: string) => void;
  onEdit?: (id: string, newText: string) => void;
  onDelete?: (id: string) => void;
  maxPromises?: number;
}

const SmallPromises: React.FC<SmallPromisesProps> = ({ promises, onToggle, onAdd, onEdit, onDelete, maxPromises = 5 }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [newPromiseText, setNewPromiseText] = useState('');

  const handleStartEdit = (promise: SmallPromise) => {
    if (!onEdit) return;
    setEditingId(promise.id);
    setEditingText(promise.text);
  };

  const handleSaveEdit = () => {
    if (!onEdit || !editingId) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;
    onEdit(editingId, trimmed);
    setEditingId(null);
    setEditingText('');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingText('');
  };

  const handleAdd = () => {
    if (!onAdd) return;
    const trimmed = newPromiseText.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setNewPromiseText('');
  };

  const canAddMore = promises.length < maxPromises;

  return (
    <div className="glass p-8 rounded-[40px] shadow-xl border border-slate-50 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Sparkles size={18} className="text-amber-500" /> Small Promises
        </h3>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          {promises.filter(p => p.completed).length} / {promises.length} Kept
        </span>
      </div>

      <div className="space-y-3">
        {promises.map((promise) => (
          <div
            key={promise.id}
            className={`w-full flex items-center gap-3 p-3 rounded-3xl border transition-all duration-300 group ${
              promise.completed 
                ? 'bg-teal-50 border-teal-100 text-teal-700' 
                : 'bg-white border-slate-100 text-slate-600 hover:border-teal-200'
            }`}
          >
            <button
              type="button"
              onClick={() => onToggle(promise.id)}
              className="shrink-0 flex items-center justify-center"
          >
            {promise.completed ? (
                <CheckCircle2 size={20} className="text-teal-500" />
            ) : (
                <Circle size={20} className="text-slate-300 group-hover:text-teal-400" />
              )}
            </button>

            {editingId === promise.id ? (
              <div className="flex-1 flex items-center gap-2">
                <input
                  autoFocus
                  className="flex-1 text-sm px-2 py-1 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-300 bg-white"
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveEdit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleCancelEdit();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="p-1 rounded-full bg-teal-500 text-white hover:bg-teal-600"
                  aria-label="Save promise"
                >
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="p-1 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                  aria-label="Cancel edit"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <>
                <span className={`flex-1 text-sm font-medium transition-all ${promise.completed ? 'line-through opacity-60' : ''}`}>
              {promise.text}
            </span>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => handleStartEdit(promise)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors"
                    aria-label="Edit promise"
                  >
                    <Pencil size={14} />
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(promise.id)}
                    className="p-1.5 rounded-full text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors"
                    aria-label="Delete promise"
                  >
                    <Trash2 size={14} />
          </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {onAdd && (
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newPromiseText}
              onChange={(e) => setNewPromiseText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder={canAddMore ? "Add a tiny, kind promise..." : "Max 5 promises reached"}
              disabled={!canAddMore}
              className="flex-1 text-xs md:text-sm px-3 py-2 rounded-2xl border border-dashed border-slate-200 bg-white/70 focus:outline-none focus:ring-2 focus:ring-teal-300 disabled:bg-slate-50 disabled:text-slate-400"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!canAddMore || !newPromiseText.trim()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-semibold bg-teal-500 text-white shadow-sm hover:bg-teal-600 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus size={14} />
              Add
            </button>
          </div>
          <p className="text-[10px] text-slate-400 text-center">
            Keep it tiny and gentle – little promises, not big tasks.
          </p>
        </div>
      )}
      
      <p className="text-[10px] text-slate-400 text-center italic">
        "One small promise kept to yourself builds an ocean of trust."
      </p>
    </div>
  );
};

export default SmallPromises;
