import { M } from "@/dist/assets/icons-D3WHchad";
import { supabase } from "../lib/supabaseClient";

export interface Community {
  id: string;
  name: string;
  description: string;
  stress_source: string;
  is_active: boolean;
  created_at: string;
}

export interface CommunityMessage {
  id: string;
  community_id: string;
  user_id: string;
  content: string;
  is_anonymous: boolean;
  created_at: string;
  display_name: string | null;
}

interface CommunityListResponse {
  communities: Community[];
  user_communities: string[]; // IDs user belongs to
}

interface CommunityMessageListResponse {
  messages: CommunityMessage[];
  total: number;
}

/**
 * List all communities, optionally filtered by stress source.
 */
export async function listCommunities(stressSource?: string): Promise<CommunityListResponse> {
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch all active communities (optionally filtered by stress source)
  let query = supabase.from("problem_communities").select("*").eq("is_active", true);
  if (stressSource) {
    query = query.eq("stress_source", stressSource);
  }
  const { data : communities , error : commError} = await query;
  if(commError) throw commError;

  // Fetch which communities the current user has joined
  let userCommunities: string[] = [];
  if(user){
    const { data :memberships} = await supabase
    .from("community_memberships")
    .select("community_id")
    .eq("user_id",user.id)
    
    userCommunities = (memberships ?? []).map((m:{community_id:string})=>m.community_id)
  }

  return {
    communities: (communities ?? []) as Community[],
    user_communities: userCommunities,
  };



}

export async function joinCommunity(communityId: string, isAnonymous: boolean = true): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { error } = await supabase
    .from("community_memberships")
    .insert({community_id:communityId , user_id:user.id , is_anonymous: isAnonymous})
  
    if (error) throw error
}

export async function getCommunityMessages(
  communityId: string,
  limit: number = 50,
  offset: number = 0
): Promise<CommunityMessageListResponse> {
  const { data, error, count } = await supabase
    .from("community_messages")
    .select("*", { count: "exact" })
    .eq("community_id", communityId)
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return {
    messages: (data ?? []) as CommunityMessage[],
    total: count ?? 0,
  };

}