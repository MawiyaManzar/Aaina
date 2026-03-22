
import React, { useState, useRef } from 'react';
import { Mic, Square, Play, Save, Volume2 } from 'lucide-react';

interface DailyReminderProps {
  initialText: string;
  onSaveText: (text: string) => void;
}

const DailyReminder: React.FC<DailyReminderProps> = ({ initialText, onSaveText }) => {
  const [text, setText] = useState(initialText);
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/ogg; codecs=opus' });
        setAudioUrl(URL.createObjectURL(blob));
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone access denied", err);
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const playRecording = () => {
    if (audioUrl) {
      new Audio(audioUrl).play();
    }
  };

  return (
    <div className="glass p-8 rounded-[40px] shadow-xl border border-slate-50 flex flex-col gap-6">
      <h3 className="font-bold text-slate-800 flex items-center gap-2">
        <Volume2 size={18} className="text-teal-500" /> Journals
      </h3>

      <div className="space-y-4">
        <div className="relative">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write your journal entry for today or use the mic to record a voice note..."
            className="w-full p-5 pr-28 rounded-3xl border border-slate-100 bg-white/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm text-slate-900 min-h-[100px] transition-all leading-relaxed"
          />
          {/* Inline audio controls so users can record instead of typing */}
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {audioUrl && !isRecording && (
              <button
                onClick={playRecording}
                type="button"
                className="p-2 bg-white text-indigo-500 rounded-full border border-indigo-100 hover:bg-indigo-50 transition-all"
              >
                <Play size={16} fill="currentColor" />
              </button>
            )}
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              className={`p-2 rounded-full transition-all shadow-md active:scale-95 ${
                isRecording ? 'bg-rose-500 text-white animate-pulse' : 'bg-teal-500 text-white hover:bg-teal-600'
              }`}
            >
              {isRecording ? <Square size={16} fill="currentColor" /> : <Mic size={16} />}
            </button>
          <button 
            onClick={() => onSaveText(text)}
            type="button"
            className="absolute bottom-4 right-4 p-2 bg-teal-500 text-white rounded-xl shadow-lg hover:bg-teal-600 transition-all active:scale-95"
          >
            <Save size={16} />
          </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DailyReminder;
