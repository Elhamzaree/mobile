import { createContext, useContext, useEffect, useState, useRef, ReactNode } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { Message, ConversationSummary, ConversationDetail } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMessagesQueryKey, getListConversationsQueryKey, getListFriendsQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  typingUsers: Set<number>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();
  const typingTimeouts = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const { toast } = useToast();

  useEffect(() => {
    if (!token || !user) return;

    const API_URL = import.meta.env.VITE_API_URL as string | undefined;
    const newSocket = io(API_URL ?? "", {
      path: "/api/socket.io",
      auth: { token },
      transports: ["polling", "websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 2000,
      timeout: 20000,
      upgrade: true,
      rememberUpgrade: false,
    });

    let wasConnected = false;

    newSocket.on("connect", () => {
      setIsConnected(true);
      newSocket.emit("authenticate", token);
      if (wasConnected) {
        queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      }
      wasConnected = true;
    });

    newSocket.on("disconnect", () => {
      setIsConnected(false);
    });

    newSocket.on("new_message", ({ message }: { message: Message }) => {
      const friendId = message.senderId === user.id ? message.receiverId : message.senderId;

      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return [message];
        if (oldData.find(m => m.id === message.id)) return oldData;
        return [...oldData, message];
      });

      queryClient.setQueryData(getListConversationsQueryKey(), (oldData: ConversationSummary[] | undefined) => {
        if (!oldData) {
          queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
          return oldData;
        }
        const updated = oldData.map(conv => {
          if (conv.friendId === friendId) {
            return {
              ...conv,
              lastMessage: message.content || `[${message.messageType}]`,
              lastMessageAt: message.createdAt,
              lastMessageSenderId: message.senderId,
              unreadCount: message.senderId !== user.id && !message.isRead
                ? (conv.unreadCount || 0) + 1
                : conv.unreadCount,
            };
          }
          return conv;
        }).sort((a, b) => {
          const dateA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
          const dateB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
          return dateB - dateA;
        });
        return updated;
      });

      if (message.senderId !== user.id) {
        const currentPath = window.location.pathname;
        const isViewingChat = currentPath.endsWith(`/chat/${friendId}`);
        if (!isViewingChat) {
          const conversations = queryClient.getQueryData(getListConversationsQueryKey()) as ConversationSummary[] | undefined;
          const conv = conversations?.find(c => c.friendId === friendId);
          const senderName = conv?.user?.displayName ?? "New message";
          const preview = message.content
            ? message.content.length > 60 ? message.content.slice(0, 60) + "…" : message.content
            : `Sent a ${message.messageType}`;
          toast({
            title: senderName,
            description: preview,
            duration: 4000,
          });
        }
      }
    });

    newSocket.on("message_read", ({ friendId }: { friendId: number }) => {
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map(m => ({ ...m, isRead: true }));
      });
    });

    newSocket.on("message_delivered", ({ friendId }: { friendId: number }) => {
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map(m =>
          m.senderId === user.id && !m.isRead ? { ...m, isDelivered: true } : m,
        );
      });
    });

    newSocket.on("message_edited", ({ message }: { message: Message }) => {
      const friendId = message.senderId === user.id ? message.receiverId : message.senderId;
      queryClient.setQueryData(getGetMessagesQueryKey(friendId), (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map(m => m.id === message.id ? message : m);
      });
    });

    newSocket.on("message_deleted", ({ messageId, forBoth }: { messageId: number; forBoth: boolean }) => {
      if (!forBoth) return;
      queryClient.setQueriesData({ queryKey: ["/api/messages"] }, (oldData: Message[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.filter(m => m.id !== messageId);
      });
    });

    newSocket.on("typing", ({ userId, isTyping }: { userId: number; isTyping: boolean }) => {
      setTypingUsers(prev => {
        const next = new Set(prev);
        if (isTyping) {
          next.add(userId);
          if (typingTimeouts.current.has(userId)) clearTimeout(typingTimeouts.current.get(userId)!);
          typingTimeouts.current.set(userId, setTimeout(() => {
            setTypingUsers(p => { const n = new Set(p); n.delete(userId); return n; });
            typingTimeouts.current.delete(userId);
          }, 4000));
        } else {
          next.delete(userId);
          if (typingTimeouts.current.has(userId)) {
            clearTimeout(typingTimeouts.current.get(userId)!);
            typingTimeouts.current.delete(userId);
          }
        }
        return next;
      });
    });

    newSocket.on("user_online", ({ userId }: { userId: number }) => {
      queryClient.setQueryData(getListFriendsQueryKey(), (old: any) => {
        if (!old) return old;
        return old.map((f: any) => f.user?.id === userId ? { ...f, user: { ...f.user, isOnline: true } } : f);
      });
      queryClient.setQueryData(getListConversationsQueryKey(), (old: ConversationSummary[] | undefined) => {
        if (!old) return old;
        return old.map(conv =>
          conv.friendId === userId
            ? { ...conv, user: { ...conv.user, isOnline: true } }
            : conv,
        );
      });
      queryClient.setQueryData(["getConversation", userId], (old: ConversationDetail | undefined) => {
        if (!old) return old;
        return { ...old, user: { ...old.user, isOnline: true } };
      });
    });

    newSocket.on("user_offline", ({ userId }: { userId: number }) => {
      const lastSeen = new Date().toISOString();
      queryClient.setQueryData(getListFriendsQueryKey(), (old: any) => {
        if (!old) return old;
        return old.map((f: any) => f.user?.id === userId ? { ...f, user: { ...f.user, isOnline: false, lastSeen } } : f);
      });
      queryClient.setQueryData(getListConversationsQueryKey(), (old: ConversationSummary[] | undefined) => {
        if (!old) return old;
        return old.map(conv =>
          conv.friendId === userId
            ? { ...conv, user: { ...conv.user, isOnline: false, lastSeen } }
            : conv,
        );
      });
      queryClient.setQueryData(["getConversation", userId], (old: ConversationDetail | undefined) => {
        if (!old) return old;
        return { ...old, user: { ...old.user, isOnline: false, lastSeen } };
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
      typingTimeouts.current.forEach(t => clearTimeout(t));
      typingTimeouts.current.clear();
    };
  }, [token, user?.id, queryClient, toast]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, typingUsers }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error("useSocket must be used within a SocketProvider");
  }
  return context;
}
