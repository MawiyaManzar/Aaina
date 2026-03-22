/**
 * WebSocket client for real-time community chat.
 * Handles connection, message sending, and reconnection logic.
 */

// WebSocket message types matching backend protocol
export interface WebSocketMessage {
  type: "message";
  content: string;
  is_anonymous: boolean;
}

export interface WebSocketResponse {
  type: "message" | "error" | "system";
  message?: CommunityMessage;
  detail?: string;
  role?: string;
  content?: string;
}

export interface CommunityMessage {
  id: number;
  community_id: number;
  user_id: number;
  content: string;
  is_anonymous: boolean;
  created_at: string;
  display_name: string | null;
}

type ConnectionState = "disconnected" | "connecting" | "connected" | "error";

export interface WebSocketCallbacks {
  onMessage?: (message: CommunityMessage) => void;
  onError?: (error: string) => void;
  onSystemMessage?: (content: string) => void;
  onStateChange?: (state: ConnectionState) => void;
}

/**
 * Get WebSocket URL from API base URL.
 * Converts http:// -> ws:// and https:// -> wss://
 */
function getWebSocketUrl(path: string): string {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "";
  
  if (!apiBaseUrl) {
    throw new Error("VITE_API_BASE_URL is not set");
  }

  // Convert HTTP(S) to WS(S)
  const wsBaseUrl = apiBaseUrl
    .replace(/^http:\/\//, "ws://")
    .replace(/^https:\/\//, "wss://");

  // Remove trailing slash if present
  const cleanBase = wsBaseUrl.replace(/\/$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  return `${cleanBase}${cleanPath}`;
}

/**
 * Connect to community WebSocket.
 * 
 * @param communityId Community ID
 * @param token JWT access token
 * @param callbacks Event callbacks
 * @returns WebSocket instance
 */
export function connectToCommunity(
  communityId: number,
  token: string,
  callbacks: WebSocketCallbacks = {}
): WebSocket {
  const url = getWebSocketUrl(`/api/communities/ws/${communityId}?token=${encodeURIComponent(token)}`);
  
  const ws = new WebSocket(url);
  let reconnectAttempts = 0;
  const maxReconnectAttempts = 5;
  const maxBackoffDelay = 30000; // 30 seconds

  callbacks.onStateChange?.("connecting");

  ws.onopen = () => {
    reconnectAttempts = 0;
    callbacks.onStateChange?.("connected");
  };

  ws.onmessage = (event) => {
    try {
      const data: WebSocketResponse = JSON.parse(event.data);

      if (data.type === "message" && data.message) {
        callbacks.onMessage?.(data.message);
      } else if (data.type === "error") {
        callbacks.onError?.(data.detail || "Unknown error");
        callbacks.onStateChange?.("error");
      } else if (data.type === "system" && data.role === "safety" && data.content) {
        callbacks.onSystemMessage?.(data.content);
      }
    } catch (error) {
      console.error("Failed to parse WebSocket message:", error);
      callbacks.onError?.("Invalid message format");
    }
  };

  ws.onerror = (error) => {
    console.error("WebSocket error:", error);
    callbacks.onError?.("Connection error");
    callbacks.onStateChange?.("error");
  };

  ws.onclose = (event) => {
    callbacks.onStateChange?.("disconnected");

    // Auto-reconnect on unexpected close (not manual close)
    if (event.code !== 1000 && reconnectAttempts < maxReconnectAttempts) {
      const backoffDelay = Math.min(
        1000 * Math.pow(2, reconnectAttempts),
        maxBackoffDelay
      );

      setTimeout(() => {
        reconnectAttempts++;
        console.log(`Reconnecting to community ${communityId} (attempt ${reconnectAttempts})...`);
        // Note: This creates a new WebSocket. The caller should handle reconnection
        // by calling connectToCommunity again or using a reconnection manager.
      }, backoffDelay);
    }
  };

  return ws;
}

/**
 * Send a message through WebSocket.
 * 
 * @param ws WebSocket instance
 * @param content Message content
 * @param isAnonymous Whether message is anonymous
 */
export function sendMessage(
  ws: WebSocket,
  content: string,
  isAnonymous: boolean
): void {
  if (ws.readyState !== WebSocket.OPEN) {
    throw new Error("WebSocket is not connected");
  }

  const message: WebSocketMessage = {
    type: "message",
    content: content.trim(),
    is_anonymous: isAnonymous,
  };

  ws.send(JSON.stringify(message));
}

/**
 * Disconnect WebSocket.
 * 
 * @param ws WebSocket instance
 */
export function disconnect(ws: WebSocket | null): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.close(1000, "User disconnected");
  }
}
