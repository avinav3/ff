import { getStoredUser } from "../utils/auth";

export const resolveUserId = (user = {}) => {
  if (typeof user === "string" || typeof user === "number") {
    return String(user);
  }

  return (
    user.customerId ||
    user.customer_id ||
    user.userId ||
    user.user_id ||
    user._id ||
    user.id ||
    user.participantId ||
    user.participant_id ||
    user.senderId ||
    user.sender_id ||
    user.receiverId ||
    user.receiver_id ||
    user.adminId ||
    user.admin_id ||
    ""
  );
};

const resolveUserName = (user = {}) =>
  user.name ||
  user.fullName ||
  user.username ||
  user.displayName ||
  user.email ||
  "";

const resolveTimestamp = (value) => {
  if (!value) {
    return "";
  }

  const parsedDate = new Date(value);
  return Number.isNaN(parsedDate.getTime()) ? "" : parsedDate.toISOString();
};

export const getMessageKey = (message = {}) =>
  String(
    message._id ||
      message.id ||
      message.messageId ||
      message.tempId ||
      `${message.chatId || message.conversationId || ""}-${resolveUserId(message.sender || {}) || message.senderId || message.adminId || ""}-${resolveUserId(message.receiver || {}) || message.receiverId || message.userId || message.customerId || ""}-${message.senderRole || message.role || ""}-${message.message || message.text || message.content || ""}-${resolveTimestamp(
        message.createdAt || message.timestamp || message.updatedAt,
      )}`,
  );

export const normalizeMessage = (message = {}) => {
  const currentUser = getStoredUser();
  const sender =
    typeof message.sender === "object" && message.sender ? message.sender : {};
  const receiver =
    typeof message.receiver === "object" && message.receiver ? message.receiver : {};
  const currentUserId = resolveUserId(currentUser || {});
  const explicitRole = String(
    message.senderRole ||
      sender.role ||
      message.role ||
      message.fromRole ||
      message.userType ||
      message.sender_type ||
      message.senderType ||
      (message.adminId || message.admin_id || message.admin ? "admin" : "") ||
      "",
  ).toLowerCase();
  const senderId =
    explicitRole === "admin"
      ? (
          message.adminId ||
          message.admin_id ||
          resolveUserId(message.admin || {}) ||
          resolveUserId(sender) ||
          message.senderId ||
          message.sender_id ||
          resolveUserId(message.from || {})
        )
      : (
          message.senderId ||
          message.sender_id ||
          resolveUserId(sender) ||
          resolveUserId(message.user || {}) ||
          resolveUserId(message.customer || {}) ||
          resolveUserId(message.from || {})
        );
  const receiverId =
    explicitRole === "admin"
      ? (
          message.receiverId ||
          message.receiver_id ||
          message.userId ||
          message.user_id ||
          message.customerId ||
          message.customer_id ||
          resolveUserId(receiver) ||
          resolveUserId(message.user || {}) ||
          resolveUserId(message.customer || {}) ||
          resolveUserId(message.to || {}) ||
          resolveUserId(message.recipient || {}) ||
          resolveUserId(message.participant || {})
        )
      : (
          message.receiverId ||
          message.receiver_id ||
          message.userId ||
          message.user_id ||
          message.customerId ||
          message.customer_id ||
          resolveUserId(receiver) ||
          resolveUserId(message.to || {}) ||
          resolveUserId(message.customer || {}) ||
          resolveUserId(message.recipient || {}) ||
          resolveUserId(message.participant || {})
        );
  const currentRole = String(currentUser?.role || "").toLowerCase();
  const senderRole =
    explicitRole === "admin" ||
    explicitRole === "support" ||
    explicitRole === "moderator"
      ? "admin"
      : explicitRole === "user" || explicitRole === "customer"
        ? "user"
        : currentUserId && senderId && currentUserId === senderId
          ? currentRole === "admin"
            ? "admin"
            : "user"
          : currentUserId && senderId && currentUserId !== senderId
            ? currentRole === "admin"
              ? "user"
              : "admin"
          : "user";

  const normalizedMessage = {
    ...message,
    senderId,
    receiverId,
    senderRole,
    message:
      message.message ||
      message.text ||
      message.content ||
      message.lastMessage ||
      "",
    createdAt:
      resolveTimestamp(
        message.createdAt || message.timestamp || message.updatedAt,
      ) || new Date().toISOString(),
    readAt: resolveTimestamp(message.readAt || message.read_at),
    isRead: Boolean(message.isRead || message.read || message.readAt || message.read_at),
    chatId:
      message.chatId ||
      message.chat_id ||
      message.conversationId ||
      message.conversation_id ||
      "",
  };

  return {
    ...normalizedMessage,
    _key: getMessageKey(normalizedMessage),
  };
};

export const resolveConversationUserIdFromMessage = (message = {}) => {
  const normalizedMessage = normalizeMessage(message);

  return String(
    normalizedMessage.senderRole === "user"
      ? normalizedMessage.senderId
      : normalizedMessage.receiverId ||
          normalizedMessage.userId ||
          normalizedMessage.customerId ||
          "",
  );
};

export const filterMessagesForUser = (messages = [], userId) => {
  const resolvedUserId = String(userId || "");

  if (!resolvedUserId) {
    return [];
  }

  return mergeMessages(
    messages.filter(
      (message) =>
        resolveConversationUserIdFromMessage(message) === resolvedUserId,
    ),
  );
};

export const mergeMessages = (messages = []) => {
  const dedupedMessages = new Map();

  messages.forEach((message) => {
    const normalizedMessage = normalizeMessage(message);
    dedupedMessages.set(normalizedMessage._key, normalizedMessage);
  });

  return Array.from(dedupedMessages.values()).sort(
    (firstMessage, secondMessage) =>
      new Date(firstMessage.createdAt).getTime() -
      new Date(secondMessage.createdAt).getTime(),
  );
};

const isMessageLike = (entry = {}) =>
  Boolean(
    entry &&
      typeof entry === "object" &&
      (
        entry.message ||
        entry.text ||
        entry.content ||
        entry.senderId ||
        entry.sender_id ||
        entry.receiverId ||
        entry.receiver_id ||
        entry.sender ||
        entry.receiver
      ),
  );

const isConversationLike = (entry = {}) =>
  Boolean(
    entry &&
      typeof entry === "object" &&
      (
        Array.isArray(entry.messages) ||
        entry.lastMessage ||
        entry.last_message ||
        entry.latestMessage ||
        entry.user ||
        entry.customer ||
        entry.participant
      ) &&
      !isMessageLike(entry),
  );

export const formatMessageTime = (value) => {
  if (!value) {
    return "";
  }

  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value));
  } catch (error) {
    return "";
  }
};

export const normalizeConversation = (chat = {}) => {
  const currentUser = getStoredUser();
  const currentUserId = resolveUserId(currentUser || {});
  const sender =
    typeof chat.sender === "object" && chat.sender ? chat.sender : {};
  const receiver =
    typeof chat.receiver === "object" && chat.receiver ? chat.receiver : {};
  const conversationMessages = mergeMessages(
    Array.isArray(chat.messages) ? chat.messages : [],
  );
  const latestConversationMessage =
    conversationMessages[conversationMessages.length - 1] || null;
  const latestMessage = normalizeMessage(
    latestConversationMessage || chat.message || chat.latestMessage || {},
  );
  const fallbackUserId =
    resolveUserId(chat.user || {}) ||
    resolveUserId(chat.customer || {}) ||
    resolveUserId(chat.participant || {}) ||
    resolveUserId(chat.customerId) ||
    resolveUserId(chat.customer_id) ||
    resolveUserId(chat.senderRole === "user" ? sender : receiver) ||
    resolveUserId(chat.userId) ||
    resolveUserId(chat.user_id) ||
    resolveUserId(chat.receiverId) ||
    resolveUserId(chat.receiver_id) ||
    (latestMessage.senderRole === "user"
      ? latestMessage.senderId
      : latestMessage.receiverId) ||
    (resolveUserId(sender) !== currentUserId ? resolveUserId(sender) : "") ||
    (resolveUserId(receiver) !== currentUserId ? resolveUserId(receiver) : "");
  const fallbackUserName =
    resolveUserName(chat.user || {}) ||
    resolveUserName(chat.customer || {}) ||
    resolveUserName(chat.participant || {}) ||
    (latestMessage.senderRole === "user"
      ? resolveUserName(sender)
      : resolveUserName(receiver)) ||
    resolveUserName(sender) ||
    resolveUserName(receiver) ||
    chat.userName ||
    chat.customerName ||
    "Unknown User";
  const user =
    chat.user ||
    chat.customer ||
    chat.participant ||
    (fallbackUserId
      ? {
          _id: fallbackUserId,
          id: fallbackUserId,
          user_id: fallbackUserId,
          name: fallbackUserName,
        }
      : {});
  const preview =
    chat.lastMessage ||
    chat.last_message ||
    chat.latestMessage?.message ||
    chat.latestMessage?.text ||
    chat.latestMessage ||
    chat.message?.message ||
    chat.message?.text ||
    latestMessage.message ||
    "";
  const timestamp = resolveTimestamp(
    chat.updatedAt ||
      chat.lastMessageTime ||
      chat.last_message_time ||
      chat.lastMessageAt ||
      chat.createdAt ||
      chat.timestamp ||
      latestMessage.createdAt,
  );
  const lastMessageRole = String(
    chat.lastMessageSenderRole ||
      chat.lastSenderRole ||
      chat.message?.senderRole ||
      latestMessage.senderRole ||
      "",
  ).toLowerCase();
  const resolvedUserId = resolveUserId(user) || fallbackUserId;
  const rawConversationId =
    chat.conversationId ||
    chat.conversation_id ||
    chat.chatId ||
    chat.chat_id ||
    chat._id ||
    chat.id ||
    "";
  const resolvedConversationId =
    rawConversationId && String(rawConversationId) !== String(resolvedUserId)
      ? String(rawConversationId)
      : "";

  return {
    ...chat,
    _key: String(chat._id || chat.id || resolvedUserId),
    user: {
      ...user,
      _id: resolvedUserId,
      id: resolvedUserId,
      user_id: resolvedUserId,
      name: resolveUserName(user) || fallbackUserName,
    },
    conversationId: resolvedConversationId,
    conversation_id: resolvedConversationId,
    chatId: resolvedConversationId,
    chat_id: resolvedConversationId,
    messages: conversationMessages,
    lastMessage: preview,
    lastMessageAt: timestamp,
    lastMessageRole: lastMessageRole === "admin" ? "admin" : "user",
    latestMessageKey: String(
      chat.lastMessageId ||
        chat.latestMessageId ||
        latestConversationMessage?._id ||
        latestConversationMessage?.id ||
        latestMessage._key ||
        `${resolvedUserId}-${preview}-${timestamp}`,
    ),
    unreadCount: Number(
      chat.unreadCount ||
        chat.unreadCountForAdmin ||
        chat.unread_count_for_admin ||
        chat.unread ||
        chat.unreadMessages ||
        0,
    ),
  };
};

export const buildConversationsFromMessages = (messages = []) => {
  const groupedConversations = new Map();

  mergeMessages(messages).forEach((message) => {
    const conversationUserId = resolveConversationUserIdFromMessage(message);

    if (!conversationUserId) {
      return;
    }

    const existingConversation = groupedConversations.get(conversationUserId);
    const nextMessages = mergeMessages([
      ...(existingConversation?.messages || []),
      message,
    ]);
    const latestMessage = nextMessages[nextMessages.length - 1];
    const nextConversation = normalizeConversation({
      ...(existingConversation || {}),
      ...buildConversationFromMessage(latestMessage, existingConversation?.user || null),
      user:
        existingConversation?.user ||
        buildConversationFromMessage(latestMessage).user,
      messages: nextMessages,
      lastMessage: latestMessage.message,
      lastMessageSenderRole: latestMessage.senderRole,
      updatedAt: latestMessage.createdAt,
      unreadCount: existingConversation?.unreadCount || 0,
    });

    groupedConversations.set(conversationUserId, nextConversation);
  });

  return sortConversations(Array.from(groupedConversations.values()));
};

export const sortConversations = (conversations = []) =>
  [...conversations].sort((firstConversation, secondConversation) => {
    const firstTime = new Date(
      firstConversation.lastMessageAt || 0,
    ).getTime();
    const secondTime = new Date(
      secondConversation.lastMessageAt || 0,
    ).getTime();

    return secondTime - firstTime;
  });

export const formatConversationTime = (value) => {
  if (!value) {
    return "";
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  const now = new Date();
  const sameDay = parsedDate.toDateString() === now.toDateString();

  return new Intl.DateTimeFormat("en-US", sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric" }).format(parsedDate);
};

export const extractMessagesPayload = (responseData) => {
  if (Array.isArray(responseData)) {
    if (responseData.every((entry) => isConversationLike(entry))) {
      return responseData.flatMap((entry) => entry.messages || []);
    }

    return responseData;
  }

  if (Array.isArray(responseData?.conversation?.messages)) {
    return responseData.conversation.messages;
  }

  if (Array.isArray(responseData?.chat?.messages)) {
    return responseData.chat.messages;
  }

  if (Array.isArray(responseData?.messages)) {
    return responseData.messages;
  }

  if (Array.isArray(responseData?.data?.conversation?.messages)) {
    return responseData.data.conversation.messages;
  }

  if (Array.isArray(responseData?.data?.chat?.messages)) {
    return responseData.data.chat.messages;
  }

  if (Array.isArray(responseData?.data?.messages)) {
    return responseData.data.messages;
  }

  if (Array.isArray(responseData?.data)) {
    if (responseData.data.every((entry) => isConversationLike(entry))) {
      return responseData.data.flatMap((entry) => entry.messages || []);
    }

    return responseData.data;
  }

  return [];
};

export const extractConversationsPayload = (responseData) => {
  if (Array.isArray(responseData)) {
    if (responseData.every((entry) => isMessageLike(entry))) {
      return [];
    }

    return responseData;
  }

  if (responseData?.conversation && typeof responseData.conversation === "object") {
    return [responseData.conversation];
  }

  if (responseData?.chat && typeof responseData.chat === "object") {
    return [responseData.chat];
  }

  if (Array.isArray(responseData?.chats)) {
    return responseData.chats;
  }

  if (Array.isArray(responseData?.conversations)) {
    return responseData.conversations;
  }

  if (responseData?.data?.conversation && typeof responseData.data.conversation === "object") {
    return [responseData.data.conversation];
  }

  if (responseData?.data?.chat && typeof responseData.data.chat === "object") {
    return [responseData.data.chat];
  }

  if (Array.isArray(responseData?.data?.chats)) {
    return responseData.data.chats;
  }

  if (Array.isArray(responseData?.data?.conversations)) {
    return responseData.data.conversations;
  }

  if (Array.isArray(responseData?.data)) {
    if (responseData.data.every((entry) => isMessageLike(entry))) {
      return [];
    }

    return responseData.data;
  }

  return [];
};

export const buildConversationFromMessage = (message = {}, fallbackUser = null) => {
  const normalizedMessage = normalizeMessage(message);
  const currentUser = getStoredUser();
  const currentUserId = resolveUserId(currentUser || {});
  const sender =
    typeof message.sender === "object" && message.sender ? message.sender : {};
  const receiver =
    typeof message.receiver === "object" && message.receiver ? message.receiver : {};
  const conversationUserId =
    fallbackUser?._id ||
    fallbackUser?.id ||
    (normalizedMessage.senderRole === "user"
      ? normalizedMessage.senderId
      : normalizedMessage.receiverId) ||
    (resolveUserId(sender) !== currentUserId ? resolveUserId(sender) : "") ||
    (resolveUserId(receiver) !== currentUserId ? resolveUserId(receiver) : "");
  const conversationUserName =
    fallbackUser?.name ||
    (normalizedMessage.senderRole === "user"
      ? resolveUserName(sender)
      : resolveUserName(receiver)) ||
    resolveUserName(sender) ||
    resolveUserName(receiver) ||
    "Customer";

  return normalizeConversation({
    user: {
      _id: conversationUserId,
      id: conversationUserId,
      user_id: conversationUserId,
      name: conversationUserName,
    },
    lastMessage: normalizedMessage.message,
    updatedAt: normalizedMessage.createdAt,
    lastMessageSenderRole: normalizedMessage.senderRole,
    lastMessageId: normalizedMessage._key,
    conversationId: normalizedMessage.chatId,
    chatId: normalizedMessage.chatId,
  });
};
