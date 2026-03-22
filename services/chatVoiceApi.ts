import { api } from "./apiClient";
import type { ChatMessageDTO } from "./chatApi";

interface VoiceChatResponse {
  user_message: ChatMessageDTO;
  ai_response: ChatMessageDTO;
  audio_url: string | null;
}

// Send a voice message (audio file) and receive transcript + AI reply
export async function sendConversationVoice(
  conversationId: number,
  audioFile: File,
  includeAudio: boolean = false
): Promise<VoiceChatResponse> {
  const formData = new FormData();
  formData.append("audio", audioFile);
  formData.append("include_audio", includeAudio ? "true" : "false");

  const res = await api.post<VoiceChatResponse>(
    `/api/chat/conversations/${conversationId}/voice`,
    formData,
    {
      // Override default JSON header so FastAPI sees proper multipart/form-data
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );
  return res.data;
}

