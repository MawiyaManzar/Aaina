import React, { useState, useRef, useEffect } from 'react';
import { Send, Wifi, WifiOff, AlertCircle, Users } from 'lucide-react';
import { CommunityMessage } from '../services/communityApi';
import { connectToCommunity, sendMessage, disconnect, WebSocketCallbacks } from '../services/communityWebSocket';
import { getCommunityMessages } from '../services/communityApi';

interface CommunityChatProps {
  communityId: number;
  communityName: string;
  isAuthenticated: boolean;
  isGuest: boolean;
  onUpgradeFromGuest?: () => void;
}

type ConnectionState = "disconnected" | "connecting" | "connected" | "error";

// Default avatar component
const DefaultAvatar: React.FC<{ name: string; size?: number }> = ({ name, size = 32 }) => {
  const initial = name.charAt(0).toUpperCase();
  const colors = [
    'bg-teal-500',
    'bg-blue-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-indigo-500',
  ];
  const colorIndex = name.charCodeAt(0) % colors.length;
  
  return (
    <div
      className={`${colors[colorIndex]} text-white rounded-full flex items-center justify-center font-bold text-xs`}
      style={{ width: size, height: size }}
    >
      {initial}
    </div>
  );
};

// Format timestamp to relative or absolute
const formatTimestamp = (timestamp: string): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  
  return date.toLocaleDateString();
};

const CommunityChat: React.FC<CommunityChatProps> = ({
  communityId,
  communityName,
  isAuthenticated,
  isGuest,
  onUpgradeFromGuest,
}) => {
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [input, setInput] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [connectionState, setConnectionState] = useState<ConnectionState>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [shouldConnect, setShouldConnect] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load message history on mount
  useEffect(() => {
    if (!isAuthenticated || isGuest) return;

    const loadHistory = async () => {
      setIsLoadingHistory(true);
      try {
        const response = await getCommunityMessages(communityId, 50, 0);
        // Messages come in descending order, reverse for display
        setMessages(response.messages.reverse());
      } catch (err: any) {
        console.error("Failed to load message history:", err);
        setError("Failed to load message history");
      } finally {
        setIsLoadingHistory(false);
      }
    };

    loadHistory();
  }, [communityId, isAuthenticated, isGuest]);

  // Initialize connection trigger
  useEffect(() => {
    if (isAuthenticated && !isGuest) {
      setShouldConnect(true);
    } else {
      setShouldConnect(false);
      disconnect(wsRef.current);
      wsRef.current = null;
    }
  }, [isAuthenticated, isGuest, communityId]);

  // Connect WebSocket
  useEffect(() => {
    if (!shouldConnect) return;

    const token = localStorage.getItem("access_token");
    if (!token) {
      setError("Not authenticated");
      setConnectionState("error");
      return;
    }

    setConnectionState("connecting");
    setError(null);

    const callbacks: WebSocketCallbacks = {
      onMessage: (message) => {
        setMessages((prev) => {
          // Deduplicate by ID
          if (prev.some((m) => m.id === message.id)) {
            return prev;
          }
          return [...prev, message];
        });
      },
      onError: (errorMsg) => {
        setError(errorMsg);
        setConnectionState("error");
      },
      onSystemMessage: (content) => {
        // Show system messages as a special message type
        // For now, we'll just log it - could show as a toast or inline message
        console.log("System message:", content);
      },
      onStateChange: (state) => {
        setConnectionState(state);
      },
    };

    try {
      const ws = connectToCommunity(communityId, token, callbacks);
      wsRef.current = ws;
    } catch (err: any) {
      console.error("Failed to connect WebSocket:", err);
      setError(err.message || "Failed to connect");
      setConnectionState("error");
    }

    return () => {
      disconnect(wsRef.current);
      wsRef.current = null;
    };
  }, [shouldConnect, communityId]);

  const handleSend = () => {
    if (!input.trim() || !wsRef.current || connectionState !== "connected") return;

    try {
      sendMessage(wsRef.current, input, isAnonymous);
      setInput("");
    } catch (err: any) {
      setError(err.message || "Failed to send message");
    }
  };

  const handleReconnect = () => {
    if (wsRef.current) {
      disconnect(wsRef.current);
      wsRef.current = null;
    }
    setError(null);
    // Trigger reconnection by toggling shouldConnect
    setShouldConnect(false);
    setTimeout(() => {
      setShouldConnect(true);
    }, 100);
  };

  // Connection status badge
  const getStatusBadge = () => {
    switch (connectionState) {
      case "connected":
        return (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-50 border border-emerald-200">
            <Wifi size={12} className="text-emerald-600" />
            <span className="text-[10px] font-medium text-emerald-700">Connected</span>
          </div>
        );
      case "connecting":
        return (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-50 border border-amber-200">
            <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-medium text-amber-700">Connecting...</span>
          </div>
        );
      case "error":
        return (
          <button
            onClick={handleReconnect}
            className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-red-50 border border-red-200 hover:bg-red-100"
          >
            <WifiOff size={12} className="text-red-600" />
            <span className="text-[10px] font-medium text-red-700">Reconnect</span>
          </button>
        );
      default:
        return (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-50 border border-slate-200">
            <WifiOff size={12} className="text-slate-500" />
            <span className="text-[10px] font-medium text-slate-600">Disconnected</span>
          </div>
        );
    }
  };

  if (isGuest) {
    return (
      <div className="flex flex-col h-[60vh] md:h-[550px] w-full max-w-2xl mx-auto glass rounded-[32px] overflow-hidden shadow-2xl">
        <div className="p-6 text-center space-y-4">
          <AlertCircle className="mx-auto text-slate-400" size={48} />
          <h3 className="text-lg font-semibold text-slate-700">Sign in to join the conversation</h3>
          <p className="text-sm text-slate-500">
            Real-time community chat requires authentication. Sign in to connect with others in your community.
          </p>
          {onUpgradeFromGuest && (
            <button
              onClick={onUpgradeFromGuest}
              className="px-6 py-3 bg-teal-500 text-white rounded-full font-semibold hover:bg-teal-600 transition-all"
            >
              Sign in / Create account
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[60vh] md:h-[550px] w-full max-w-2xl mx-auto glass rounded-[32px] overflow-hidden shadow-2xl relative">
      {/* Header */}
      <div className="p-4 border-b flex items-center justify-between bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 md:w-12 md:h-12 rounded-full overflow-hidden flex items-center justify-center ring-2 ring-teal-100 bg-teal-500">
            <Users className="text-white" size={20} />
          </div>
          <div>
            <h2 className="font-semibold text-slate-700 text-sm md:text-base">{communityName}</h2>
            <p className="text-[10px] text-slate-500">Community chat</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {getStatusBadge()}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-100 text-red-800 text-[11px] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertCircle size={12} />
            {error}
          </span>
          {connectionState === "error" && (
            <button
              onClick={handleReconnect}
              className="px-2 py-1 rounded-full bg-red-100 text-red-800 font-semibold text-[10px] hover:bg-red-200"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/30">
        {isLoadingHistory && (
          <div className="text-center text-sm text-slate-500 py-4">Loading message history...</div>
        )}
        
        {messages.length === 0 && !isLoadingHistory && (
          <div className="text-center text-sm text-slate-500 py-8">
            No messages yet. Be the first to say something!
          </div>
        )}

        {messages.map((msg) => {
          const displayName = msg.is_anonymous ? "Anonymous" : (msg.display_name || "User");
          const isOwnMessage = false; // TODO: Compare with current user ID if available

          return (
            <div key={msg.id} className={`flex gap-3 ${isOwnMessage ? 'flex-row-reverse' : ''}`}>
              <div className="shrink-0">
                <DefaultAvatar name={displayName} size={32} />
              </div>
              <div className={`flex-1 ${isOwnMessage ? 'items-end' : ''}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold text-slate-700">{displayName}</span>
                  <span className="text-[10px] text-slate-400">{formatTimestamp(msg.created_at)}</span>
                </div>
                <div
                  className={`inline-block px-4 py-2.5 rounded-[20px] ${
                    isOwnMessage
                      ? 'bg-teal-500 text-white rounded-br-none'
                      : 'bg-white border text-slate-700 rounded-bl-none'
                  } shadow-sm`}
                >
                  <p className="text-xs md:text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 bg-white border-t flex gap-2 sticky bottom-0">
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[10px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="rounded"
            />
            <span>Anonymous</span>
          </label>
        </div>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder={connectionState === "connected" ? "Type a message..." : "Type a message... (connect to send)"}
          className="flex-1 bg-slate-50 px-5 py-2.5 rounded-full border border-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-400 transition-all text-xs md:text-sm text-slate-900 placeholder:text-slate-400"
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || connectionState !== "connected"}
          className="p-3 bg-teal-500 text-white rounded-full hover:bg-teal-600 disabled:opacity-30 transition-all shadow-md active:scale-90 shrink-0"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
};

export default CommunityChat;
