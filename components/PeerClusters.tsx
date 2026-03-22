
import React, { useState, useEffect } from 'react';
import { Users, Info, Heart, ShieldCheck, ChevronRight } from 'lucide-react';
import { StressSource } from '../types';
import { listCommunities, joinCommunity, Community } from '../services/communityApi';
import CommunityChat from './CommunityChat';

interface PeerClustersProps {
  source: StressSource;
  empathyPoints: number;
  onEmpathyGain: (amount: number) => void;
  isAuthenticated: boolean;
  isGuest: boolean;
  userId?: string | null;
  onUpgradeFromGuest?: () => void;
}

const PeerClusters: React.FC<PeerClustersProps> = ({
  source,
  empathyPoints,
  onEmpathyGain,
  isAuthenticated,
  isGuest,
  userId,
  onUpgradeFromGuest,
}) => {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [userCommunityIds, setUserCommunityIds] = useState<number[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load communities on mount
  useEffect(() => {
    if (!isAuthenticated || isGuest) return;

    const loadCommunities = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await listCommunities();
        setCommunities(response.communities);
        setUserCommunityIds(response.user_communities);

        // Auto-select first community user belongs to, or first available
        if (response.user_communities.length > 0) {
          setSelectedCommunityId(response.user_communities[0]);
        } else if (response.communities.length > 0) {
          setSelectedCommunityId(response.communities[0].id);
        }
      } catch (err: any) {
        console.error("Failed to load communities:", err);
        setError("Failed to load communities");
      } finally {
        setIsLoading(false);
      }
    };

    loadCommunities();
  }, [isAuthenticated, isGuest]);

  const handleJoinCommunity = async (communityId: number) => {
    if (!isAuthenticated || isGuest) return;

    try {
      await joinCommunity(communityId, true);
      setUserCommunityIds((prev) => [...prev, communityId]);
      setSelectedCommunityId(communityId);
    } catch (err: any) {
      console.error("Failed to join community:", err);
      setError("Failed to join community");
    }
  };

  const selectedCommunity = communities.find((c) => c.id === selectedCommunityId);
  const isMember = selectedCommunityId ? userCommunityIds.includes(selectedCommunityId) : false;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Community Empathy Stats */}
      <div className="glass p-6 rounded-[40px] border border-emerald-100 bg-gradient-to-r from-emerald-50/50 to-teal-50/50 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 bg-white rounded-3xl flex items-center justify-center shadow-lg shadow-emerald-100 text-emerald-500">
            <Heart size={32} fill="currentColor" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">Your Empathy Legacy</h3>
            <p className="text-sm text-slate-500 font-medium">Helping others ground themselves.</p>
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-black text-emerald-600 tracking-tighter">{empathyPoints}</span>
          <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Points</span>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
          <ShieldCheck className="text-emerald-500" size={24} /> Community Chat
        </h2>
        <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
          {isAuthenticated && !isGuest ? "Real-time" : "Sign in required"}
        </span>
      </div>

      {/* Community Selector (if multiple communities) */}
      {communities.length > 1 && (
        <div className="glass p-4 rounded-[32px] border border-slate-100">
          <p className="text-xs font-semibold text-slate-600 mb-3 uppercase tracking-wide">Select Community</p>
          <div className="space-y-2">
            {communities.map((community) => {
              const isSelected = selectedCommunityId === community.id;
              const isUserMember = userCommunityIds.includes(community.id);

              return (
                <button
                  key={community.id}
                  onClick={() => setSelectedCommunityId(community.id)}
                  className={`w-full p-4 rounded-2xl border-2 transition-all text-left ${
                    isSelected
                      ? "border-emerald-300 bg-emerald-50"
                      : "border-slate-100 bg-white hover:border-emerald-100"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-bold text-slate-800">{community.name}</h4>
                        {isUserMember && (
                          <span className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Member
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-1">{community.description}</p>
                    </div>
                    <ChevronRight
                      size={20}
                      className={`text-slate-400 transition-transform ${
                        isSelected ? "rotate-90" : ""
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Community Info Card */}
      {selectedCommunity && (
        <div className="glass p-6 rounded-[32px] border-2 border-emerald-50 bg-white shadow-xl">
          <div className="flex items-start justify-between mb-4">
            <div className="space-y-1">
              <span className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.3em]">
                Community
              </span>
              <h3 className="text-2xl font-bold text-slate-800 tracking-tight">
                {selectedCommunity.name}
              </h3>
            </div>
            {!isMember && isAuthenticated && !isGuest && (
              <button
                onClick={() => handleJoinCommunity(selectedCommunity.id)}
                className="px-4 py-2 bg-emerald-500 text-white rounded-full font-semibold text-xs hover:bg-emerald-600 transition-all"
              >
                Join Community
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500 leading-relaxed">{selectedCommunity.description}</p>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="glass p-4 rounded-[24px] border border-red-200 bg-red-50">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="glass p-8 rounded-[32px] text-center">
          <p className="text-sm text-slate-500">Loading communities...</p>
        </div>
      )}

      {/* Community Chat Component */}
      {selectedCommunity && (
        <CommunityChat
          communityId={selectedCommunity.id}
          communityName={selectedCommunity.name}
          isAuthenticated={isAuthenticated}
          isGuest={isGuest}
          onUpgradeFromGuest={onUpgradeFromGuest}
        />
      )}

      {/* No Communities Message */}
      {!isLoading && communities.length === 0 && isAuthenticated && !isGuest && (
        <div className="glass p-8 rounded-[32px] text-center">
          <p className="text-sm text-slate-500">No communities available at the moment.</p>
        </div>
      )}

      {/* Educational Footer */}
      <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-[32px]">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-white text-emerald-600 rounded-2xl shadow-sm">
            <Info size={20} />
          </div>
          <div>
            <h3 className="font-bold text-emerald-900 text-sm mb-1">About Community Chat</h3>
            <p className="text-xs text-emerald-700 leading-relaxed">
              Connect with others who share similar experiences. All messages are anonymous by default, and you can choose to reveal your identity per message.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PeerClusters;
