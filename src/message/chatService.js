import { io } from "socket.io-client";
import API_BASE_URL from "../config/apiConfig";
import { getAccessToken, getStoredUser } from "../utils/auth";
import api from "../utils/api";
import {
  buildConversationsFromMessages,
  buildConversationFromMessage,
  extractConversationsPayload,
  extractMessagesPayload,
  mergeMessages,
  normalizeConversation,
  normalizeMessage,
  resolveUserId,
} from "./chatUtils";

const SOCKET_EVENTS = [
  "message",
  "newMessage",
  "receiveMessage",
  "receive_message",
  "chat:message",
  "chat:conversation-updated",
  "chat-message",
  "support:message",
  "support:new-message",
];

const SOCKET_CONVERSATION_EVENTS = [
  "conversation:update",
  "chat:conversation",
  "support:conversation",
  "chat:conversation-updated",
  "chat:conversation-read",
  "chat:messages-read",
];

let readEndpointAvailable = true;

const normalizeSocketMessagePayload = (payload) => {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload.map(normalizeMessage);
  }

  if (Array.isArray(payload.messages)) {
    return payload.messages.map(normalizeMessage);
  }

  if (payload.message && typeof payload.message === "object") {
    return [normalizeMessage(payload.message)];
  }

  return [normalizeMessage(payload)];
};

const createFreshRequestConfig = () => ({
  headers: {
    "Cache-Control": "no-cache, no-store, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  },
  params: {
    _ts: Date.now(),
  },
});

const isNotFoundError = (error) => error?.response?.status === 404;

const tryGetFirstNonEmptyPayload = async (
  endpoints = [],
  isPayloadUseful = () => false,
) => {
  let lastResponseData = null;
  let lastError = null;

  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint, createFreshRequestConfig());
      lastResponseData = response.data;

      if (isPayloadUseful(response.data)) {
        return response.data;
      }
    } catch (error) {
      lastError = error;
      continue;
    }
  }

  if (lastResponseData) {
    return lastResponseData;
  }

  throw lastError || new Error("Unable to fetch chat data.");
};

export const fetchCustomerMessages = async (userId) => {
  const responseData = await tryGetFirstNonEmptyPayload(
    [
      `/api/messages/customer/${userId}`,
      `/api/messages/customer`,
      `/api/messages/chat/${userId}`,
      `/api/messages/chat?userId=${userId}`,
      "/api/messages/chat",
    ],
    (payload) => extractMessagesPayload(payload).length > 0,
  );

  return filterMessagesForUserFallback(extractMessagesPayload(responseData), userId);
};

export const fetchUserConversationMessages = async (userId) => {
  const responseData = await tryGetFirstNonEmptyPayload(
    [
      `/api/messages/customer/${userId}`,
      `/api/messages/customer`,
      `/api/messages/chat/${userId}`,
      `/api/messages/chat?userId=${userId}`,
      "/api/messages/chat",
    ],
    (payload) => extractMessagesPayload(payload).length > 0,
  );

  return filterMessagesForUserFallback(extractMessagesPayload(responseData), userId);
};

export const fetchConversationMessages = async ({
  conversationId = "",
  userId = "",
} = {}) => {
  if (!userId && !conversationId) {
    return [];
  }

  // Only query endpoints that are tied to the selected conversation or user.
  // Avoid generic chat-list fallbacks here because they can leak another
  // user's messages into the active admin thread.
  const endpoints = [
    ...(conversationId
      ? [
          `/api/messages/admin/conversations/${conversationId}/messages`,
          `/api/messages/conversations/${conversationId}/messages`,
          `/api/messages/chat?conversationId=${conversationId}`,
        ]
      : []),
    ...(userId
      ? [
          `/api/messages/admin/${userId}`,
          `/api/messages/chat/${userId}`,
          `/api/messages/chat?userId=${userId}`,
          `/api/messages/customer/${userId}`,
        ]
      : []),
  ];

  let lastNon404Error = null;

  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint, createFreshRequestConfig());
      const extractedMessages = extractMessagesPayload(response.data);
      const normalizedMessages = userId
        ? filterMessagesForUserFallback(extractedMessages, userId)
        : mergeMessages(extractedMessages);

      // Accept empty payloads as a valid "no chat yet" state.
      return normalizedMessages;
    } catch (error) {
      if (isNotFoundError(error)) {
        continue;
      }

      lastNon404Error = error;
    }
  }

  if (lastNon404Error) {
    throw lastNon404Error;
  }

  return [];
};

export const fetchAdminConversations = async () => {
  const responseData = await tryGetFirstNonEmptyPayload(
    [
      "/api/messages/chat",
      "/api/messages/chats",
      "/api/messages/customer",
      "/api/messages/conversations",
    ],
    (payload) =>
      extractConversationsPayload(payload).length > 0 ||
      extractMessagesPayload(payload).length > 0,
  );
  const extractedConversations = extractConversationsPayload(responseData).map(normalizeConversation);
  const conversations =
    extractedConversations.length > 0
      ? extractedConversations
      : buildConversationsFromMessages(extractMessagesPayload(responseData));

  // Helpful while verifying the admin flow against the backend payload shape.
  console.debug("[chat] admin conversations fetched", conversations);

  return conversations;
};

const filterMessagesForUserFallback = (messages, userId) =>
  mergeMessages(messages).filter(
    (message) =>
      String(
        message.senderRole === "user"
          ? message.senderId
          : message.receiverId || message.userId || message.customerId || "",
      ) === String(userId),
  );

export const sendChatMessage = async (payload) => {
  const response = await api.post("/api/messages/send", payload);
  const responsePayload =
    response.data?.data ||
    response.data?.conversation ||
    response.data?.chat ||
    (typeof response.data?.message === "object" ? response.data.message : null) ||
    response.data?.data ||
    response.data ||
    {};

  return normalizeMessage(
    {
      ...payload,
      ...responsePayload,
      sender: responsePayload.sender || payload.sender,
      receiver: responsePayload.receiver || payload.receiver,
    },
  );
};

export const sendAdminChatMessage = async ({
  userId,
  message,
  chatId,
  conversationId,
}) => {
  const payload = {
    message,
    receiverId: userId,
    receiver_id: userId,
    userId,
    user_id: userId,
    customerId: userId,
    customer_id: userId,
    conversationId: conversationId || chatId || "",
    conversation_id: conversationId || chatId || "",
    chatId: chatId || conversationId || "",
    chat_id: chatId || conversationId || "",
    senderRole: "admin",
    role: "admin",
  };

  if (conversationId || chatId) {
    const replyConversationId = conversationId || chatId;
    try {
      const response = await api.post(
        `/api/messages/conversations/${replyConversationId}/reply`,
        payload,
      );
      const responsePayload =
        response.data?.data ||
        response.data?.conversation ||
        response.data?.chat ||
        (typeof response.data?.message === "object" ? response.data.message : null) ||
        response.data ||
        {};

      return normalizeMessage({
        ...payload,
        ...responsePayload,
      });
    } catch (error) {
      // Some backends expose the thread read API but still expect replies
      // through the generic send endpoint keyed by the target user.
      if (error.response?.status && error.response.status < 500) {
        throw error;
      }
    }
  }

  return sendChatMessage(payload);
};

export const markConversationAsRead = async (
  targetId,
  { conversationId = "", userId = "" } = {},
) => {
  const resolvedConversationId = conversationId || "";
  const resolvedUserId = userId || (!conversationId ? targetId : "");

  if (!readEndpointAvailable && !resolvedConversationId) {
    return false;
  }

  const payload = resolvedConversationId
    ? {
        conversationId: resolvedConversationId,
        chatId: resolvedConversationId,
        id: resolvedConversationId,
      }
    : {
        userId: resolvedUserId || targetId,
        user_id: resolvedUserId || targetId,
        receiverId: resolvedUserId || targetId,
        receiver_id: resolvedUserId || targetId,
      };
  const endpoints = resolvedConversationId
    ? [
        {
          method: "post",
          url: `/api/messages/admin/conversations/${resolvedConversationId}/read`,
        },
        {
          method: "patch",
          url: `/api/messages/admin/conversations/${resolvedConversationId}/read`,
        },
        {
          method: "post",
          url: `/api/messages/conversations/${resolvedConversationId}/read`,
        },
        {
          method: "patch",
          url: `/api/messages/conversations/${resolvedConversationId}/read`,
        },
        { method: "post", url: `/api/messages/read/${resolvedConversationId}` },
        { method: "patch", url: `/api/messages/read/${resolvedConversationId}` },
        { method: "post", url: `/api/messages/mark-read/${resolvedConversationId}` },
        { method: "patch", url: `/api/messages/mark-read/${resolvedConversationId}` },
      ]
    : [
        { method: "post", url: `/api/messages/read/${resolvedUserId || targetId}` },
        { method: "post", url: `/api/messages/mark-read/${resolvedUserId || targetId}` },
        { method: "patch", url: `/api/messages/read/${resolvedUserId || targetId}` },
        { method: "patch", url: "/api/messages/read" },
        { method: "post", url: "/api/messages/read" },
        { method: "patch", url: "/api/messages/mark-read" },
        { method: "post", url: "/api/messages/mark-read" },
      ];

  for (const endpoint of endpoints) {
    try {
      await api({
        method: endpoint.method,
        url: endpoint.url,
        data: payload,
      });
      return true;
    } catch (error) {
      if (error.response?.status === 404) {
        continue;
      }
    }
  }

  if (!resolvedConversationId) {
    readEndpointAvailable = false;
  }
  return false;
};

export const deleteAdminConversation = async ({
  conversationId = "",
  userId = "",
} = {}) => {
  if (!conversationId && !userId) {
    throw new Error("A conversation id or user id is required.");
  }

  const endpoints = [
    ...(conversationId
      ? [
          `/api/messages/admin/conversations/${conversationId}`,
          `/api/messages/conversations/${conversationId}`,
          `/api/messages/chat/${conversationId}`,
        ]
      : []),
    ...(userId
      ? [
          `/api/messages/admin/${userId}`,
          `/api/messages/chat/${userId}`,
        ]
      : []),
  ];

  let lastError = null;

  for (const endpoint of endpoints) {
    try {
      await api.delete(endpoint);
      return true;
    } catch (error) {
      lastError = error;

      if (error?.response?.status === 404) {
        continue;
      }
    }
  }

  throw lastError || new Error("Unable to delete this conversation.");
};

export const createChatSocket = ({
  role,
  userId,
  activeConversationId,
  onMessage,
  onConversation,
}) => {
  const currentUser = getStoredUser();
  const currentUserId = resolveUserId(currentUser || {}) || userId;
  const authToken = getAccessToken();
  const canUseSocket = Boolean(currentUserId) && (Boolean(authToken) || role === "user");

  if (!canUseSocket) {
    return () => {};
  }

  const socket = io(API_BASE_URL, {
    withCredentials: true,
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 3,
    timeout: 4000,
    transports: ["polling", "websocket"],
    auth: {
      token: authToken,
      userId: currentUserId,
      role,
    },
    query: {
      token: authToken,
      userId: currentUserId,
      role,
    },
  });

  const registerRooms = () => {
    if (role === "admin") {
      socket.emit("chat:join-admin");
    }

    if (activeConversationId) {
      socket.emit("chat:join", { conversationId: activeConversationId });
      socket.emit("chat:join-conversation", {
        conversationId: activeConversationId,
      });
    }
  };

  socket.on("connect", registerRooms);
  socket.on("connect_error", () => {
    socket.io.opts.transports = ["polling"];
  });

  SOCKET_EVENTS.forEach((eventName) => {
    socket.on(eventName, (payload) => {
      const derivedConversation = payload?.conversation
        ? normalizeConversation(payload.conversation)
        : null;

      normalizeSocketMessagePayload(payload).forEach((message) => {
        onMessage?.(
          message,
          derivedConversation || buildConversationFromMessage(message),
        );
      });
    });
  });

  SOCKET_CONVERSATION_EVENTS.forEach((eventName) => {
    socket.on(eventName, (payload) => {
      const conversation = normalizeConversation(payload?.conversation || payload);
      onConversation?.(conversation);
    });
  });

  return () => {
    socket.off("connect", registerRooms);
    socket.off("connect_error");
    SOCKET_EVENTS.forEach((eventName) => socket.off(eventName));
    SOCKET_CONVERSATION_EVENTS.forEach((eventName) => socket.off(eventName));
    socket.disconnect();
  };
};
