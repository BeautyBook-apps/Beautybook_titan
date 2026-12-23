import BeautyImage from '@/components/ui/BeautyImage';
import { grokChat } from '@/lib/grok';
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Send, Search, MessageSquare, MessageCircle, MessageSquareText, Trash2, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Scissors, Clock, ChevronRight, PhoneCall, Sparkles, Zap, Users, Mic, Square, AudioLines, Paperclip, SmilePlus, CheckCheck, ShieldCheck, Inbox, CircleAlert } from "lucide-react";
import { entities, uploadFile } from '@/api/entities';
import { supabase } from '@/api/supabaseClient';
import { useAuth } from "@/lib/AuthContext";
import usePullToRefresh from "@/hooks/usePullToRefresh";
import { useIsPro } from "@/hooks/useIsPro";
import { useCachedState, readPageCache, mergePageCache } from "@/hooks/usePageCache";
import { useCall } from "@/components/call/CallManager";
import { notifyMessageReceived } from '@/lib/notificationService';
import { apiClient } from '@/lib/apiClient';

function emailToDisplayName(email) {
  if (!email) return "Utilisateur";
  const name = email.split("@")[0].replace(/[._-]/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ── Réponse auto Toggle ───────────────────────────────────────────────────────
const MARIA_AI_KEY = "bb_maria_ai_active";
const MARIA_CHAT_CACHE = {};

async function generateAutoReply({ clientMessage, clientName, proProfile, conversationHistory }) {
  const systemPrompt = `Tu es l'assistant IA de réception du salon "${proProfile?.salon_name || "de beauté"}".

CONTEXTE DU SALON:
- Nom: ${proProfile?.salon_name || "Non renseigné"}
- Spécialités: ${proProfile?.specialites?.join(", ") || "Non renseigné"}
- Ville: ${proProfile?.city || "Non renseigné"}
- Note: ${proProfile?.rating || "N/A"}/5

RÈGLES:
- Tu réponds EN FRANÇAIS, de manière chaleureuse et professionnelle
- Tu es la réceptionniste du salon, pas Maria l'assistante personnelle
- Tu gères les demandes de RDV, les questions sur les services, les prix
- Tu proposes de prendre un RDV quand c'est pertinent
- Tu restes concis (2-3 phrases max par réponse)
- Tu n'inventes pas de prix ou d'horaires, tu dis que tu vérifies si nécessaire
- Tu peux utiliser des emojis avec modération
- Ne JAMAIS mentionner que tu es une IA`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...(conversationHistory || []).slice(-6).map(m => ({
      role: m.sender_email === proProfile?.user_email ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: `Message de ${clientName}: "${clientMessage}"` },
  ];

  const reply = await grokChat(messages, { max_tokens: 300 });
  if (!reply) throw new Error('Maria n’a pas pu générer de réponse.');
  return reply;
}

function MariaAIToggle({ active, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!active)}
      aria-pressed={active}
      aria-label={active ? "Désactiver la réponse automatique" : "Activer la réponse automatique"}
      title={active ? "Réponse automatique active" : "Activer la réponse automatique"}
      className={`flex items-center gap-2 px-3 py-2 rounded-full border transition-all active:scale-95 ${
        active
          ? "bg-violet-600 border-violet-600 shadow-lg shadow-violet-500/30"
          : "bg-white border-gray-200"
      }`}
    >
      <Sparkles className={`w-3.5 h-3.5 ${active ? "text-white" : "text-gray-400"}`} />
      <span className={`text-[11px] font-black ${active ? "text-white" : "text-gray-500"}`}>
        Réponse auto
      </span>
      <div className={`w-7 h-4 rounded-full transition-all flex items-center px-0.5 ${active ? "bg-white/30" : "bg-gray-200"}`}>
        <div className={`w-3 h-3 bg-white rounded-full shadow-sm transition-all ${active ? "translate-x-3" : "translate-x-0"}`} />
      </div>
    </button>
  );
}

// ── ConversationList ──────────────────────────────────────────────────────────
function ConversationList({ conversations, loading, onSelect, onDelete }) {
  const [confirmId, setConfirmId] = useState(null);

  if (loading && conversations.length === 0) {
    return (
      <div className="space-y-3 px-4 pt-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-[22px] border border-slate-100 bg-white px-4 py-4 animate-pulse">
            <div className="w-12 h-12 bg-orange-50 rounded-2xl shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 bg-slate-100 rounded-full w-1/2" />
              <div className="h-3 bg-slate-100 rounded-full w-3/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="mx-4 mt-4 flex flex-col items-center justify-center rounded-[28px] border border-dashed border-orange-200 bg-white px-6 py-16 gap-3 text-center">
        <div className="w-16 h-16 rounded-3xl bg-orange-50 flex items-center justify-center">
          <Inbox className="w-8 h-8 text-primary" />
        </div>
        <p className="text-[15px] font-black text-slate-800">Votre boîte est calme</p>
        <p className="text-[12px] text-slate-400 font-medium max-w-[230px]">Commencez une conversation avec un professionnel ou un client.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 px-4 pb-8 pt-1">
      {conversations.map((conv) => {
        const initials = (conv.other_name || conv.other_email || "?")[0].toUpperCase();
        const isConfirming = confirmId === conv.conversation_id;
        return (
          <div key={conv.conversation_id} className="group relative overflow-hidden rounded-[22px] border border-slate-100 bg-white shadow-[0_10px_28px_rgba(15,23,42,0.05)] transition-all hover:border-orange-100">
            <div className="absolute right-0 top-0 bottom-0 flex items-center">
              {isConfirming ? (
                <div className="flex h-full">
                  <button onClick={() => setConfirmId(null)} className="bg-gray-200 text-gray-700 text-[11px] font-black px-4 h-full">Annuler</button>
                  <button onClick={() => { onDelete(conv.conversation_id); setConfirmId(null); }} className="bg-red-500 text-white text-[11px] font-black px-4 h-full flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4" /> Supprimer
                  </button>
                </div>
              ) : (
               <button onClick={() => setConfirmId(conv.conversation_id)} aria-label="Supprimer la conversation" className="bg-red-50 text-red-400 w-12 h-full flex items-center justify-center border-l border-slate-100">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              onClick={() => { setConfirmId(null); onSelect(conv); }}
               className={`w-full flex items-center gap-3 px-4 py-4 hover:bg-orange-50/40 active:bg-orange-50 transition-all text-left ${isConfirming ? "pr-44" : "pr-14"}`}
            >
              <div className="relative shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-100 to-rose-100 p-0.5">
                {conv.other_avatar ? (
                  <BeautyImage src={conv.other_avatar} alt={conv.other_name} className="w-full h-full rounded-[14px] object-cover" />
                ) : (
                    <div className="w-full h-full bg-white rounded-[14px] flex items-center justify-center">
                    <span className="text-[16px] font-black text-primary">{initials}</span>
                  </div>
                )}
                <span className="absolute -right-0.5 -bottom-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                {conv.unread > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-white text-[9px] font-black">{conv.unread}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-[14px] font-black truncate ${conv.unread > 0 ? "text-gray-900" : "text-gray-700"}`}>
                    {conv.other_name || emailToDisplayName(conv.other_email)}
                  </p>
                  <span className="text-[10px] text-gray-400 font-medium shrink-0">
                    {conv.last_date ? timeAgo(conv.last_date) : ""}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 min-w-0">
                  <MessageCircle className={`w-3.5 h-3.5 shrink-0 ${conv.unread > 0 ? "text-primary" : "text-slate-300"}`} />
                  <p className={`text-[12px] truncate ${conv.unread > 0 ? "font-bold text-gray-700" : "font-medium text-gray-400"}`}>
                    {conv.last_message}
                  </p>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-300 ml-auto" />
                </div>
              </div>
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ── Pièce jointe service / bundle dans le chat ───────────────────────────────
function OfferCard({ offer, navigate }) {
  const isBundle = offer.kind === 'bundle';
  const route = isBundle ? `/bundle/${offer.id}` : `/service/${offer.id}`;
  return (
    <button
      onClick={() => navigate(route)}
      className="w-full text-left rounded-2xl overflow-hidden border border-gray-200 bg-white shadow-sm active:scale-[0.98] transition-all"
    >
      {offer.image_url ? (
        <div className="h-32 w-full overflow-hidden">
          <BeautyImage src={offer.image_url} alt={offer.title} className="w-full h-full object-cover" />
        </div>
      ) : (
        <div className="h-32 w-full bg-gradient-to-br from-orange-50 to-orange-100 flex items-center justify-center">
          {isBundle ? <Zap className="w-10 h-10 text-primary/40" /> : <Scissors className="w-10 h-10 text-primary/40" />}
        </div>
      )}
      <div className="p-3">
        <p className="text-[9px] font-black uppercase tracking-[.14em] text-primary">{isBundle ? 'Bundle joint' : 'Service joint'}</p>
        <p className="mt-1 text-[13px] font-black text-gray-900">{offer.title}</p>
        <div className="flex items-center justify-between mt-1">
          {offer.duration ? <div className="flex items-center gap-1 text-gray-400">
            <Clock className="w-3 h-3" />
            <span className="text-[11px] font-medium">{offer.duration} min</span>
          </div> : <span />}
          <span className="text-[15px] font-black text-primary">{offer.price}€</span>
        </div>
        <div className="mt-2 flex items-center gap-1 text-primary">
          <span className="text-[11px] font-black">{isBundle ? 'Voir le bundle' : 'Voir le service'}</span>
          <ChevronRight className="w-3 h-3" />
        </div>
      </div>
    </button>
  );
}

// ── Nettoyage markdown pour affichage naturel ────────────────────────────────
function cleanMarkdown(text) {
  if (!text) return text;
  return text
    .replace(/#{1,6}\s+/g, '')       // titres # ## ###
    .replace(/\*\*(.*?)\*\*/g, '$1') // **gras**
    .replace(/\*(.*?)\*/g, '$1')     // *italique*
    .replace(/__(.*?)__/g, '$1')     // __gras__
    .replace(/_(.*?)_/g, '$1')       // _italique_
    .replace(/`{1,3}(.*?)`{1,3}/g, '$1') // `code`
    .replace(/^\s*[-*+]\s+/gm, '• ') // listes → bullet simple
    .replace(/^\s*\d+\.\s+/gm, '')   // listes numérotées
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [lien](url) → texte
    .replace(/^>\s+/gm, '')          // blockquotes
    .replace(/\n{3,}/g, '\n\n')      // trop de sauts de ligne
    .trim();
}

// ── Utilitaire temps relatif ──────────────────────────────────────────────────
function timeAgo(dateStr) {
  if (!dateStr) return "";
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)}h`;
  if (diff < 172800) return "hier";
  return `il y a ${Math.floor(diff / 86400)} jours`;
}

const CALL_LOG_CACHE_PREFIX = "bb_call_logs_";

function readLocalCallLogs(email) {
  if (!email || typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(`${CALL_LOG_CACHE_PREFIX}${email}`) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function isMessageRead(message) {
  return Boolean(message?.read || message?.is_read);
}

function normalizeChatMessage(message) {
  if (!message) return message;
  const normalized = { ...message };
  if (!normalized.attachment_url && normalized.file_url) normalized.attachment_url = normalized.file_url;
  if (!normalized.file_url && normalized.attachment_url) normalized.file_url = normalized.attachment_url;
  return normalized;
}

function sameChatMessage(a, b) {
  const sameSenderAndContent = a?.sender_email === b?.sender_email
    && a?.receiver_email === b?.receiver_email
    && a?.content === b?.content;
  if (!sameSenderAndContent) return false;
  if (a?.created_at && b?.created_at && a.created_at === b.created_at) return true;
  const localEcho = Boolean(a?.__localEcho || b?.__localEcho || String(a?.id || '').startsWith('tmp_') || String(b?.id || '').startsWith('tmp_'));
  if (!localEcho || !a?.created_at || !b?.created_at) return false;
  const aTime = new Date(a.created_at).getTime();
  const bTime = new Date(b.created_at).getTime();
  return Number.isFinite(aTime) && Number.isFinite(bTime) && Math.abs(aTime - bTime) <= 120000;
}

function pendingMessagesFromCache(key, serverMessages) {
  const cached = readPageCache(key)?.messages;
  if (!Array.isArray(cached)) return [];
  return cached.filter(message => {
    if (!String(message?.id || '').startsWith('tmp_')) return false;
    if (!message.__pending && !message.__sendError && !message.__awaitingSync && !message.__localEcho) return false;
    return !serverMessages.some(serverMessage => sameChatMessage(serverMessage, message));
  });
}

function readCachedLocalMessages(email) {
  if (!email || typeof localStorage === 'undefined') return [];
  const prefix = `messages_${email}_`;
  const localMessages = [];
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const cached = readPageCache(key);
      for (const message of cached?.messages || []) {
        if (!message?.__pending && !message?.__sendError && !message?.__awaitingSync && !message?.__localEcho) continue;
        if (message?.id) localMessages.push(normalizeChatMessage(message));
      }
    }
  } catch {
    return localMessages;
  }
  return localMessages;
}

// ── ChatView ──────────────────────────────────────────────────────────────────
function ChatView({ conversation, currentUser, onBack, onStartCall }) {
  const navigate = useNavigate();
  // Affichage direct depuis le cache (par conversation) : les derniers messages
  // connus s'affichent immédiatement, le rafraîchissement se fait en arrière-plan.
  // Le cache ne sert qu'à l'init — le temps réel continue d'appeler setMessages normalement.
  const chatCacheKey = currentUser?.email && conversation?.conversation_id
    ? `messages_${currentUser.email}_${conversation.conversation_id}`
    : null;
  const [messages, setMessages] = useCachedState(chatCacheKey, [], c => c?.messages || []);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(() => !readPageCache(chatCacheKey)?.messages?.length);
  const [sending, setSending] = useState(false);
  const sentOfferKeyRef = useRef(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [securityWarning, setSecurityWarning] = useState(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const msgIdsRef = useRef(new Set());
  const fileInputRef = useRef(null);
  const channelRef = useRef(null);
  const recorderRef = useRef(null);
  const recorderStreamRef = useRef(null);
  const recordingTimerRef = useRef(null);
  const audioChunksRef = useRef([]);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const convId = conversation.conversation_id;

  // Security detection
  const detectSensitiveContent = (text) => {
    const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{2,4}[-.\s]?\d{2,4}/;
    const addressRegex = /\d+\s+(rue|avenue|boulevard|chemin|impasse|allée|place|rond-point|route|bd)\s+/i;
    if (phoneRegex.test(text)) return "phone";
    if (addressRegex.test(text)) return "address";
    return null;
  };

  const markMessagesAsRead = useCallback(async (messagesToRead) => {
    const unread = messagesToRead.filter(message =>
      !isMessageRead(message) && message.receiver_email === currentUser.email,
    );
    if (unread.length === 0) return;

    const ids = unread.map(message => message.id).filter(Boolean);
    const directResults = await Promise.all(ids.map(id =>
      supabase.from("MessageChat").update({ read: true, is_read: true }).eq("id", id),
    ));
    const directFailed = directResults.some(result => result.error);

    // Some deployments keep the old owner-only RLS policy on MessageChat.
    // The authenticated API can then update the read receipt with its service
    // role while keeping the message visible to both participants.
    if (directFailed) {
      try {
        await apiClient.post("/communication/messages/mark-read", {
          conversation_id: convId,
          message_ids: ids,
        });
      } catch (error) {
        console.warn("[Chat] Impossible de synchroniser les accusés de lecture:", error);
      }
    }

    setMessages(prev => prev.map(message =>
      ids.includes(message.id) ? { ...message, read: true, is_read: true } : message,
    ));
  }, [convId, currentUser.email]);

  // Charger les messages
  const loadMessages = useCallback(async () => {
    try {
      // Charger tous les messages entre les deux personnes
      const { data: sent } = await supabase.from("MessageChat")
        .select("*")
        .eq("sender_email", currentUser.email)
        .eq("receiver_email", conversation.other_email)
        .order("created_at", { ascending: true });
      const { data: received } = await supabase.from("MessageChat")
        .select("*")
        .eq("sender_email", conversation.other_email)
        .eq("receiver_email", currentUser.email)
        .order("created_at", { ascending: true });
      const [{ data: callsFromMe }, { data: callsToMe }] = await Promise.all([
        supabase.from("CallLog").select("*")
          .eq("caller_email", currentUser.email)
          .eq("callee_email", conversation.other_email)
          .order("created_at", { ascending: true }),
        supabase.from("CallLog").select("*")
          .eq("caller_email", conversation.other_email)
          .eq("callee_email", currentUser.email)
          .order("created_at", { ascending: true }),
      ]);
      const allById = {};
      for (const m of [...(sent || []), ...(received || [])]) {
        // Ignorer les signaux "typing" (contenu vide, sans pièce jointe)
        if (m.content || m.attachment_url || m.file_url) {
          const normalized = normalizeChatMessage(m);
          allById[normalized.id] = normalized;
        }
      }
      const callLogById = {};
      for (const call of [
        ...(callsFromMe || []),
        ...(callsToMe || []),
        ...readLocalCallLogs(currentUser.email).filter(call =>
          [call.caller_email, call.callee_email].includes(conversation.other_email),
        ),
      ]) {
        const key = call.call_id || call.id;
        if (!key) continue;
        const previous = callLogById[key];
        // A rejected call may be logged once by each participant. Prefer the
        // missed status so the conversation displays one clear event.
        if (!previous || (call.status === "missed" && previous.status !== "missed")) callLogById[key] = call;
      }
      for (const call of Object.values(callLogById)) {
        if (!['missed', 'rejected'].includes(String(call.status || '').toLowerCase())) continue;
        const createdAt = call.created_at || call.ended_at || call.started_at || new Date().toISOString();
        allById[`call_${call.call_id || call.id}`] = {
          id: `call_${call.call_id || call.id}`,
          sender_email: call.caller_email,
          receiver_email: call.callee_email,
          content: String(call.status).toLowerCase() === "rejected" ? "📞 Appel refusé" : "📞 Appel manqué",
          created_at: createdAt,
          type: "call_event",
          call_status: call.status,
          __system: true,
          read: true,
          is_read: true,
        };
      }
      const filtered = Object.values(allById).sort((a, b) => new Date(a.created_at || a.created_date) - new Date(b.created_at || b.created_date));
      // Persister en cache (clé de CETTE conversation : le composant peut
      // changer de conversation sans se démonter)
      const k = currentUser?.email && conversation?.conversation_id
        ? `messages_${currentUser.email}_${conversation.conversation_id}`
        : null;
      // Ne pas effacer un message optimiste pendant qu'un insert ou son
      // fallback backend termine. Les lignes temporaires sont retirées dès
      // qu'un message serveur équivalent est récupéré.
      const pending = pendingMessagesFromCache(k, filtered);
      const visibleMessages = [...filtered, ...pending]
        .sort((a, b) => new Date(a.created_at || a.created_date) - new Date(b.created_at || b.created_date));
      msgIdsRef.current = new Set(visibleMessages.map(m => m.id));
      setMessages(visibleMessages);
      mergePageCache(k, { messages: visibleMessages });
      // Mark as read — await all updates so the sender receives the blue ticks.
      await markMessagesAsRead(visibleMessages);
    } catch (e) { console.error("[Chat] loadMessages:", e); }
    setLoading(false);
  }, [conversation.other_email, conversation.conversation_id, currentUser.email, markMessagesAsRead]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // Envoi immédiat de la pièce jointe structurée ouverte depuis une offre.
  useEffect(() => {
    const offer = conversation.offer || conversation.service;
    if (!offer) return;
    const offerKey = `${conversation.conversation_id}:${offer.kind || 'service'}:${offer.id}`;
    if (sentOfferKeyRef.current === offerKey) return;
    let cancelled = false;
    sentOfferKeyRef.current = offerKey;
    (async () => {
      const { error } = await supabase.from("MessageChat").insert({
        conversation_id: conversation.conversation_id,
        sender_email: currentUser.email,
        receiver_email: conversation.other_email,
        content: JSON.stringify({ type: "offer_card", ...offer }),
        file_url: offer.image_url || "",
        read: false,
        is_read: false,
      });
      if (error && !cancelled) {
        console.error("Offer attachment error:", error);
        sentOfferKeyRef.current = null;
      } else if (!cancelled) {
        await loadMessages();
      }
    })();
    return () => { cancelled = true; };
  }, [conversation.offer, conversation.service, conversation.conversation_id, conversation.other_email, currentUser.email, loadMessages]);

  // Realtime
  useEffect(() => {
    if (channelRef.current) supabase.removeChannel(channelRef.current);
    const channel = supabase
      .channel(`chat_${conversation.conversation_id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "MessageChat" }, (payload) => {
        const m = payload.new;
        if (!m) return;
        // Filtrer: seulement les messages entre ces deux personnes
        const isRelevant = (m.sender_email === currentUser.email && m.receiver_email === conversation.other_email) ||
          (m.sender_email === conversation.other_email && m.receiver_email === currentUser.email);
        if (!isRelevant) return;
        const normalized = normalizeChatMessage(m);
        // Signal "typing" = ligne sans contenu ni pièce jointe
        if (!normalized.content && !normalized.attachment_url && !normalized.file_url) {
          setOtherTyping(true);
          clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => setOtherTyping(false), 3000);
          supabase.from("MessageChat").delete().eq("id", normalized.id).then(() => {}, () => {});
          return;
        }
        if (msgIdsRef.current.has(normalized.id)) return;
        msgIdsRef.current.add(normalized.id);
        setMessages(prev => {
          // Remplacer l'entrée optimiste au lieu de créer un doublon lorsque
          // Realtime arrive avant la réponse de l'insert.
          const existingIndex = prev.findIndex(msg => msg.id === normalized.id || sameChatMessage(msg, normalized));
          if (existingIndex < 0) return [...prev, normalized];
          return prev.map((msg, index) => index === existingIndex ? { ...msg, ...normalized } : msg);
        });
        // Mark incoming messages as read immediately
        if (normalized.receiver_email === currentUser.email) {
          markMessagesAsRead([normalized]);
        }
        setOtherTyping(false);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "MessageChat" }, (payload) => {
        const normalized = normalizeChatMessage(payload.new);
        if (!normalized?.id) return;
        const isRelevant = (normalized.sender_email === currentUser.email && normalized.receiver_email === conversation.other_email) ||
          (normalized.sender_email === conversation.other_email && normalized.receiver_email === currentUser.email);
        if (!isRelevant) return;
        setMessages(prev => prev.map(message => message.id === normalized.id ? { ...message, ...normalized } : message));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "MessageChat", filter: `conversation_id=eq.${convId}` }, (payload) => {
        const old = payload.old;
        if (old?.id) setMessages(prev => prev.filter(m => m.id !== old.id));
      })
      .subscribe();
    channelRef.current = channel;
    return () => { supabase.removeChannel(channel); clearTimeout(typingTimeoutRef.current); };
  }, [convId, conversation.other_email, currentUser.email, markMessagesAsRead]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => () => {
    clearInterval(recordingTimerRef.current);
    recorderStreamRef.current?.getTracks?.().forEach(track => track.stop());
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const sendTypingSignal = () => {
    clearTimeout(typingTimeoutRef.current);
    supabase.from("MessageChat").insert({
      conversation_id: convId, sender_email: currentUser.email,
      receiver_email: conversation.other_email, content: "", read: false,
    }).catch(() => {});
    typingTimeoutRef.current = setTimeout(() => {}, 2500);
  };

  const deleteMessage = async (msgId) => {
    await supabase.from("MessageChat").delete().eq("id", msgId);
    setMessages(prev => prev.filter(m => m.id !== msgId));
    setContextMenu(null);
  };

  const send = async (attachment = null, attachmentType = "image") => {
    if ((!input.trim() && !attachment) || sending) return;
    clearTimeout(typingTimeoutRef.current);
    setSending(true);
    const content = input.trim();
    setInput("");

    // Check for sensitive content
    const sensitive = detectSensitiveContent(content);
    if (sensitive && !securityWarning) {
      setSecurityWarning(sensitive);
      setSending(false);
      setInput(content);
      return;
    }

    let fileUrl = "";
    if (attachment) {
      try {
        if (attachmentType === "audio") {
          const uploaded = await uploadFile(attachment, "uploads");
          fileUrl = uploaded?.file_url || "";
        } else {
          const ext = attachment.name.split(".").pop() || "jpg";
          const fileName = `chat/${convId}/${Date.now()}.${ext}`;
          const { error: uploadError } = await supabase.storage.from("media").upload(fileName, attachment);
          if (uploadError) throw uploadError;
          const { data: urlData } = supabase.storage.from("media").getPublicUrl(fileName);
          fileUrl = urlData?.publicUrl || "";
        }
      } catch (e) {
        console.error("Upload error:", e);
        if (attachmentType !== "audio") try {
          fileUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(attachment);
          });
        } catch (e2) { console.error("Base64 error:", e2); }
      }
    }

    const now = new Date().toISOString();
    const payload = {
      conversation_id: convId,
      sender_email: currentUser.email,
      receiver_email: conversation.other_email,
      content: content || (attachmentType === "audio" ? "🎤 Message vocal" : (fileUrl ? "📷 Image" : "")),
      attachment_url: fileUrl || "",
      file_url: fileUrl || "",
      type: attachmentType === "audio" ? "audio" : (attachment ? "image" : "text"),
      is_read: false, read: false,
      created_at: now, updated_at: now,
    };

    // The deployed MessageChat table can still be on the legacy schema,
    // where `type`, `attachment_url` and `updated_at` are not available.
    // Keep the rich shape locally for the UI, but persist only the stable
    // columns so a sent message is never removed after the insert response.
    const databasePayload = {
      conversation_id: payload.conversation_id,
      sender_email: payload.sender_email,
      receiver_email: payload.receiver_email,
      content: payload.content,
      file_url: payload.file_url,
      is_read: payload.is_read,
      read: payload.read,
      created_at: payload.created_at,
    };

    // Optimistic insert
    const tempId = `tmp_${Date.now()}`;
    const optimisticMessage = { ...payload, id: tempId, __pending: true, __sendError: false, __localEcho: true };
    msgIdsRef.current.add(tempId);
    setMessages(prev => [...prev, optimisticMessage]);
    const cachedBeforeSend = readPageCache(chatCacheKey)?.messages || [];
    mergePageCache(chatCacheKey, {
      messages: [...cachedBeforeSend.filter(message => !sameChatMessage(message, optimisticMessage)), optimisticMessage],
    });

    // Do not chain `.select()` here: an old RLS policy can allow INSERT but
    // deny the representation SELECT, which used to make the UI delete a
    // message that was actually sent. The backend fallback also uses the
    // service role when the direct client insert is refused.
    let data = null;
    let error = (await supabase.from("MessageChat").insert(databasePayload)).error;
    if (error) {
      console.error("Direct message insert error:", error);
      try {
        const fallback = await apiClient.post("/communication/messages/send", {
          receiver_email: conversation.other_email,
          conversation_id: convId,
          content: payload.content,
          type: payload.type,
          media_url: fileUrl || "",
          created_at: payload.created_at,
        });
        data = fallback?.message || null;
        error = null;
      } catch (fallbackError) {
        console.error("Backend message insert error:", fallbackError);
      }
    }

    if (error) {
      // Keep the message visible and in the conversation cache. It can be
      // retried later instead of disappearing without explanation.
      const failedMessage = { ...optimisticMessage, __pending: false, __sendError: true, __localEcho: true };
      setMessages(prev => prev.map(message => message.id === tempId ? failedMessage : message));
      mergePageCache(chatCacheKey, {
        messages: (readPageCache(chatCacheKey)?.messages || []).map(message => message.id === tempId ? failedMessage : message),
      });
    } else if (data) {
      const storedMessage = { ...optimisticMessage, ...normalizeChatMessage(data), type: optimisticMessage.type, __pending: false, __sendError: false, __localEcho: true };
      msgIdsRef.current.delete(tempId);
      msgIdsRef.current.add(data.id);
      setMessages(prev => prev.map(message => message.id === tempId ? storedMessage : message));
      mergePageCache(chatCacheKey, {
        messages: (readPageCache(chatCacheKey)?.messages || []).map(message => message.id === tempId ? storedMessage : message),
      });
    } else {
      // The insert succeeded but returned no representation. Consider it
      // durable; the next reload will replace the temporary id from the DB.
      const storedLocally = { ...optimisticMessage, __pending: false, __sendError: false, __awaitingSync: true, __localEcho: true };
      setMessages(prev => prev.map(message => message.id === tempId ? storedLocally : message));
      mergePageCache(chatCacheKey, {
        messages: (readPageCache(chatCacheKey)?.messages || []).map(message => message.id === tempId ? storedLocally : message),
      });
    }
    setSending(false);

    // Notification
    try {
      await notifyMessageReceived({
        receiverEmail: conversation.other_email,
        senderName: currentUser.user_metadata?.full_name || emailToDisplayName(currentUser.email),
        senderEmail: currentUser.email,
        conversationId: convId,
        preview: content || (attachmentType === "audio" ? "🎤 Message vocal" : (fileUrl ? "📷 Image" : "")),
      });
    } catch {}
  };

  const startRecording = async () => {
    if (recording || sending) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      alert("L'enregistrement audio n'est pas disponible sur cet appareil.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]
        .find(type => MediaRecorder.isTypeSupported?.(type)) || "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      audioChunksRef.current = chunks;
      recorderStreamRef.current = stream;
      recorderRef.current = recorder;
      recorder.ondataavailable = event => {
        if (event.data?.size) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        clearInterval(recordingTimerRef.current);
        stream.getTracks().forEach(track => track.stop());
        recorderStreamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        const type = recorder.mimeType || mimeType || "audio/webm";
        const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunks, { type });
        if (blob.size > 0) {
          await send(new File([blob], `message-vocal-${Date.now()}.${extension}`, { type }), "audio");
        }
      };
      recorder.start(250);
      setRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(seconds => {
          if (seconds >= 119) {
            recorder.stop();
            return 120;
          }
          return seconds + 1;
        });
      }, 1000);
    } catch (error) {
      console.error("[Chat] microphone error:", error);
      alert("Autorisez l'accès au microphone pour envoyer un message vocal.");
    }
  };

  const stopRecording = () => {
    clearInterval(recordingTimerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const recordingLabel = `${String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:${String(recordingSeconds % 60).padStart(2, "0")}`;

  const isReadonly = conversation.readonly;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-50 z-50">
      {/* Security Warning Modal */}
      {securityWarning && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-6" onClick={() => setSecurityWarning(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
            </div>
            <h3 className="text-[16px] font-black text-gray-900 text-center mb-2">
              {securityWarning === "phone" ? "Numéro de téléphone détecté" : "Adresse détectée"}
            </h3>
            <p className="text-[13px] text-gray-500 text-center mb-4 leading-relaxed">
              Pour votre sécurité, nous vous déconseillons de partager des {securityWarning === "phone" ? "numéros de téléphone" : "adresses personnelles"} sur la plateforme. BeautyBook ne peut être tenu responsable des échanges effectués en dehors de la plateforme.
            </p>
            <div className="flex gap-3">
              <button onClick={() => { setSecurityWarning(null); setInput(""); }} className="flex-1 py-3 bg-gray-100 rounded-xl text-[13px] font-black text-gray-600">Annuler</button>
              <button onClick={() => { setSecurityWarning(null); send(); }} className="flex-1 py-3 bg-primary rounded-xl text-[13px] font-black text-white">Envoyer quand même</button>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div className="fixed inset-0 z-[100]" onClick={() => setContextMenu(null)}>
          <div className="absolute bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden min-w-[160px]"
            style={{ top: contextMenu.y, left: Math.min(contextMenu.x, window.innerWidth - 180) }}
            onClick={e => e.stopPropagation()}>
            <button onClick={() => deleteMessage(contextMenu.msgId)} className="w-full flex items-center gap-3 px-4 py-3 text-[13px] font-bold text-red-500 hover:bg-red-50 transition-all">
              <Trash2 className="w-4 h-4" /> Supprimer
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 bg-white/95 backdrop-blur shrink-0 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
        <button onClick={onBack} aria-label="Retour aux conversations" className="w-10 h-10 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center active:scale-95 transition-all">
          <ArrowLeft className="w-4 h-4 text-slate-700" />
        </button>
        <div className="relative shrink-0">
          {conversation.other_avatar ? (
            <BeautyImage src={conversation.other_avatar} alt="" className="w-11 h-11 rounded-2xl object-cover" />
          ) : (
            <div className="w-11 h-11 bg-gradient-to-br from-orange-100 to-rose-100 rounded-2xl flex items-center justify-center">
              <span className="text-[15px] font-black text-primary">{(conversation.other_name || "?")[0]}</span>
            </div>
          )}
          <span className="absolute -right-0.5 -bottom-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-[3px] border-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-black text-slate-900 truncate">{conversation.other_name || emailToDisplayName(conversation.other_email)}</p>
          {otherTyping ? (
            <p className="text-[10px] text-primary font-bold">écrit maintenant…</p>
          ) : (
            <p className="text-[10px] text-emerald-600 font-bold">En ligne maintenant</p>
          )}
        </div>
        {onStartCall && !isReadonly && (
          <button onClick={() => onStartCall({ targetEmail: conversation.other_email, targetName: conversation.other_name, targetAvatar: conversation.other_avatar })}
             aria-label="Appeler ce contact"
             className="w-10 h-10 bg-orange-500 rounded-2xl flex items-center justify-center shadow-lg shadow-orange-200 active:scale-95">
             <PhoneCall className="w-[18px] h-[18px] text-white" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-3 bg-[radial-gradient(circle_at_top_right,_rgba(249,115,22,0.10),_transparent_35%),linear-gradient(180deg,#fffaf7_0%,#f8fafc_100%)]" style={{ minHeight: 0 }}>
        {loading && messages.length === 0 ? (
          <div className="flex justify-center pt-20"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 py-12">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-orange-100 to-orange-50 flex items-center justify-center">
                <MessageSquare className="w-10 h-10 text-primary/40" />
              </div>
              <div className="absolute -top-2 -right-2 w-8 h-8 bg-white rounded-full shadow-lg flex items-center justify-center border border-orange-100">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
            </div>
            <div className="text-center">
              <p className="text-[16px] font-black text-gray-800">Démarrez la conversation</p>
              <p className="text-[12px] text-gray-400 font-medium mt-1 px-6">Envoyez un message à {conversation.other_name || "cette personne"}</p>
            </div>
            <div className="flex gap-2 mt-2">
              {["Bonjour ! 👋", "Disponible ?", "Merci"].map(g => (
                <button key={g} onClick={() => setInput(g)}
                  className="px-4 py-2 bg-white border border-orange-200 rounded-full text-[12px] font-bold text-primary active:scale-95 transition-all shadow-sm">
                  {g}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isMe = m.sender_email === currentUser.email;
            const mediaUrl = m.attachment_url || m.file_url;
            const isAudio = m.type === "audio" || m.content === "🎤 Message vocal";
            let offerData = null;
            try {
              const parsed = JSON.parse(m.content);
              if (parsed?.type === "service_card" || parsed?.type === "offer_card") offerData = parsed;
            } catch {}
            return (
              <div key={m.id} className={`flex ${m.__system ? "justify-center" : isMe ? "justify-end" : "justify-start"}`}
                onContextMenu={m.__system ? undefined : (e) => { e.preventDefault(); setContextMenu({ msgId: m.id, x: e.clientX, y: e.clientY }); }}>
                {m.__system ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-red-100 bg-white/90 px-3 py-2 shadow-sm">
                    <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center">
                      <PhoneMissed className="w-4 h-4 text-red-500" />
                    </div>
                    <div>
                      <p className="text-[12px] font-black text-slate-700">{m.content}</p>
                      <p className="text-[10px] text-slate-400">{timeAgo(m.created_at)}</p>
                    </div>
                    {onStartCall && !isReadonly && (
                      <button onClick={() => onStartCall({ targetEmail: conversation.other_email, targetName: conversation.other_name, targetAvatar: conversation.other_avatar })}
                        className="rounded-xl bg-red-50 px-2.5 py-2 text-[10px] font-black text-red-500 active:scale-95 transition-all">
                        Rappeler
                      </button>
                    )}
                  </div>
                ) : (
                <div className={`max-w-[78%] flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                  {offerData ? (
                    <div className="w-56"><OfferCard offer={offerData} navigate={navigate} /></div>
                  ) : mediaUrl && isAudio ? (
                    <div className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 shadow-sm ${isMe ? "bg-primary text-white rounded-br-sm" : "bg-white text-gray-900 rounded-bl-sm"}`}>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isMe ? "bg-white/20" : "bg-orange-50"}`}>
                        <AudioLines className={`w-4 h-4 ${isMe ? "text-white" : "text-primary"}`} />
                      </div>
                      <audio controls src={mediaUrl} className="h-9 max-w-[190px]" preload="metadata" />
                    </div>
                  ) : mediaUrl ? (
                    <div>
                      <BeautyImage src={mediaUrl} alt="image" className="rounded-2xl max-w-full shadow-sm max-h-64 object-cover" loading="lazy" />
                      {m.content && m.content !== "📷 Image" && (
                        <div className={`mt-1 px-3 py-2 rounded-2xl text-[13px] font-medium ${isMe ? "bg-primary text-white rounded-br-sm" : "bg-white text-gray-900 rounded-bl-sm shadow-sm"}`}>{m.content}</div>
                      )}
                    </div>
                  ) : (
                    <div className={`px-4 py-2.5 rounded-2xl text-[13px] font-medium leading-snug shadow-sm ${isMe ? "bg-primary text-white rounded-br-sm shadow-orange-200/50" : "bg-white text-gray-900 rounded-bl-sm shadow-slate-200/70"}`}>
                      {cleanMarkdown(m.content)}
                    </div>
                  )}
                  <div className={`flex items-center gap-1 mt-0.5 px-1 ${isMe ? "flex-row-reverse" : ""}`}>
                    {m.__sendError && <CircleAlert className="w-3 h-3 text-red-400" />}
                    <span className={`text-[9px] ${m.__sendError ? "text-red-500 font-bold" : "text-gray-400"}`}>
                      {m.__sendError ? "Échec — à renvoyer" : m.__pending ? "Envoi…" : timeAgo(m.created_at || m.created_date)}
                    </span>
                    {isMe && (
                      <span className={isMessageRead(m) ? "text-blue-500" : "text-gray-400"} aria-label={isMessageRead(m) ? "Message lu" : "Message envoyé"}>
                        <CheckCheck className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
                )}
              </div>
            );
          })
        )}
        {otherTyping && (
          <div className="flex justify-start"><div className="bg-white px-4 py-3 rounded-2xl rounded-bl-sm shadow-sm flex gap-1">
            <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
          </div></div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      {isReadonly ? (
        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 shrink-0"><p className="text-center text-[12px] text-gray-400">🔒 Lecture seule</p></div>
      ) : (
        <div className="px-3 pt-3 border-t border-slate-100 bg-white/95 backdrop-blur shrink-0" style={{ paddingBottom: "calc(80px + env(safe-area-inset-bottom, 0px))" }}>
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { await send(f); e.target.value = ""; } }} />
          {recording ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-12 rounded-full bg-red-50 border border-red-100 flex items-center gap-2 px-5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                <span className="text-[13px] font-black text-red-600">Message vocal · {recordingLabel}</span>
              </div>
              <button onClick={stopRecording} aria-label="Arrêter et envoyer le message vocal" className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center shadow-lg shadow-red-200 active:scale-95 transition-all">
                <Square className="w-4 h-4 fill-white text-white" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-[24px] bg-slate-50 px-2 py-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.08)] border border-slate-100">
              <button onClick={() => fileInputRef.current?.click()} aria-label="Ajouter une image" className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-white hover:text-primary active:scale-90 transition-all">
                <Paperclip className="w-[19px] h-[19px]" />
              </button>
              <button onClick={() => setInput(value => `${value}${value ? " " : ""}🙂`)} aria-label="Ajouter un emoji" className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-white hover:text-primary active:scale-90 transition-all">
                <SmilePlus className="w-[19px] h-[19px]" />
              </button>
              <input value={input} onChange={e => { setInput(e.target.value); if (e.target.value) sendTypingSignal(); }}
                onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
                placeholder="Écrire un message…" aria-label="Écrire un message" className="flex-1 min-w-0 bg-transparent text-[14px] text-slate-800 outline-none placeholder:text-slate-400" />
              <button onClick={() => input.trim() ? send() : startRecording()} disabled={sending} aria-label={input.trim() ? "Envoyer le message" : "Enregistrer un message vocal"}
                className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all disabled:opacity-40 ${input.trim() ? "bg-primary text-white shadow-md shadow-orange-200" : "bg-white text-slate-600"}`}>
                {input.trim() ? <Send className="w-[17px] h-[17px]" /> : <Mic className="w-[19px] h-[19px]" />}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── CallHistory ───────────────────────────────────────────────────────────────
function CallHistory({ user }) {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const { startCall } = useCall() || {};

  useEffect(() => {
    if (!user) return;
    const loadCalls = async () => {
      try {
        // Utiliser supabase directement au lieu de entities pour éviter les erreurs silencieuses
        const { data: asCaller, error: err1 } = await supabase
          .from("CallLog")
          .select("*")
          .eq("caller_email", user.email)
          .order("created_at", { ascending: false })
          .limit(50);

        const { data: asCallee, error: err2 } = await supabase
          .from("CallLog")
          .select("*")
          .eq("callee_email", user.email)
          .order("created_at", { ascending: false })
          .limit(50);

        if (err1) console.error("[CallHistory] Caller query error:", err1);
        if (err2) console.error("[CallHistory] Callee query error:", err2);

        const allRaw = [
          ...(asCaller || []),
          ...(asCallee || []),
          ...readLocalCallLogs(user.email),
        ];
        console.log("[CallHistory] Calls loaded:", allRaw.length);

        // Dédoublonner par call_id
        const byId = {};
        for (const c of allRaw) {
          const key = c.call_id || c.id;
          if (!byId[key]) byId[key] = c;
        }
        const all = Object.values(byId).sort((a, b) => new Date(b.created_at || b.created_date) - new Date(a.created_at || a.created_date));
        setCalls(all);
      } catch (e) {
        console.error("[CallHistory] Error:", e);
      }
      setLoading(false);
    };
    loadCalls();
  }, [user]);

  const statusConfig = {
    outgoing:  { label: "Appel émis",   color: "text-blue-500",  Icon: PhoneOutgoing },
    received:  { label: "Appel reçu",   color: "text-green-500", Icon: PhoneIncoming },
    missed:    { label: "Appel manqué", color: "text-red-500",   Icon: PhoneMissed   },
    rejected:  { label: "Appel refusé", color: "text-orange-400",Icon: PhoneMissed   },
  };

  const formatDuration = (sec) => {
    if (!sec || sec <= 0) return "";
    const m = Math.floor(sec / 60), s = sec % 60;
    return m > 0 ? `${m}m${s > 0 ? s + "s" : ""}` : `${s}s`;
  };

  if (loading) {
    return (
      <div className="space-y-3 px-4 pt-4">
        {[1,2,3].map(i => (
          <div key={i} className="flex items-center gap-3 animate-pulse">
            <div className="w-12 h-12 bg-gray-100 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-100 rounded-full w-1/2" />
              <div className="h-3 bg-gray-100 rounded-full w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (calls.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Phone className="w-12 h-12 text-gray-200" />
        <p className="text-[14px] font-bold text-gray-400">Aucun appel</p>
        <p className="text-[12px] text-gray-300 font-medium text-center px-8">Votre historique d'appels apparaîtra ici</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-50">
      {calls.map((call) => {
        const isCaller = call.caller_email === user.email;
        const otherEmail = isCaller ? call.callee_email : call.caller_email;
        const otherName  = isCaller ? (call.callee_name || emailToDisplayName(call.callee_email)) : (call.caller_name || emailToDisplayName(call.caller_email));
        const otherAvatar = isCaller ? call.callee_avatar : call.caller_avatar;

        // Un appel non répondu reste manqué, y compris pour la personne qui
        // l'a lancé : c'est l'information attendue dans l'historique.
        const displayStatus = call.status;

        const cfg = statusConfig[displayStatus] || statusConfig.missed;
        const { label, color, Icon } = cfg;
        const dur = formatDuration(call.duration_sec ?? call.duration);

        return (
          <div key={call.id} className="flex items-center gap-3 px-4 py-4">
            <div className="relative shrink-0">
              {otherAvatar ? (
                <BeautyImage src={otherAvatar} alt={otherName} className="w-12 h-12 rounded-full object-cover" />
              ) : (
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                  <span className="text-[16px] font-black text-primary">{(otherName || "?")[0].toUpperCase()}</span>
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-black text-gray-800 truncate">{otherName}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <Icon className={`w-3.5 h-3.5 ${color}`} />
                <span className={`text-[11px] font-bold ${color}`}>{label}</span>
                {dur && <span className="text-[10px] text-gray-400 font-medium">· {dur}</span>}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <span className="text-[10px] text-gray-400 font-medium">
                {call.started_at
                  ? new Date(call.started_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
                  : call.created_date ? new Date(call.created_date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
              </span>
              {startCall && (
                <button
                  onClick={() => startCall({ targetEmail: otherEmail, targetName: otherName, targetAvatar: otherAvatar })}
                  className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center active:scale-95 transition-all"
                >
                  <Phone className="w-3.5 h-3.5 text-primary" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── FollowersList - Affiche les abonnés et abonnements ────────────────────────
function FollowersList({ user, onSelectConversation, onStartCall }) {
  const [followers, setFollowers] = useState([]);
  const [following, setFollowing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("following");

  useEffect(() => {
    if (!user) return;
    loadFollows();
  }, [user]);

  const loadFollows = async () => {
    setLoading(true);
    try {
      // Load people I follow
      const { data: myFollowing, error: errFollow } = await supabase
        .from("user_follow")
        .select("*")
        .eq("follower_email", user.email);
      
      if (errFollow) console.error("[FollowersList] Following query error:", errFollow);
      
      // Load my followers
      const { data: myFollowers, error: errFollowers } = await supabase
        .from("user_follow")
        .select("*")
        .eq("followed_email", user.email);

      if (errFollowers) console.error("[FollowersList] Followers query error:", errFollowers);

      console.log("[FollowersList] Following:", myFollowing?.length, "Followers:", myFollowers?.length);

      // Get profile data for following
      if (myFollowing && myFollowing.length > 0) {
        const followingEmails = [...new Set(myFollowing.map(f => f.followed_email).filter(Boolean))];
        
        // Essayer d'abord profiles, puis ProfilPro comme fallback
        let profileMap = {};
        const { data: profiles } = await supabase
          .from("profiles")
          .select("email, full_name, avatar_url")
          .in("email", followingEmails);
        
        (profiles || []).forEach(p => { profileMap[p.email] = p; });

        // Fallback: ProfilPro pour les noms de salon
        if (Object.keys(profileMap).length < followingEmails.length) {
          const { data: proProfiles } = await supabase
            .from("ProfilPro")
            .select("user_email, salon_name, avatar_url")
            .in("user_email", followingEmails);
          (proProfiles || []).forEach(p => {
            if (!profileMap[p.user_email]) {
              profileMap[p.user_email] = { email: p.user_email, full_name: p.salon_name, avatar_url: p.avatar_url };
            }
          });
        }
        
        setFollowing(myFollowing.map(f => ({
          email: f.followed_email,
          name: profileMap[f.followed_email]?.full_name || emailToDisplayName(f.followed_email),
          avatar: profileMap[f.followed_email]?.avatar_url || f.follower_avatar || null,
          since: f.created_at,
        })));
      } else {
        setFollowing([]);
      }

      // Get profile data for followers
      if (myFollowers && myFollowers.length > 0) {
        const followerEmails = [...new Set(myFollowers.map(f => f.follower_email).filter(Boolean))];
        
        let profileMap = {};
        const { data: profiles } = await supabase
          .from("profiles")
          .select("email, full_name, avatar_url")
          .in("email", followerEmails);
        
        (profiles || []).forEach(p => { profileMap[p.email] = p; });

        // Fallback: ProfilPro
        if (Object.keys(profileMap).length < followerEmails.length) {
          const { data: proProfiles } = await supabase
            .from("ProfilPro")
            .select("user_email, salon_name, avatar_url")
            .in("user_email", followerEmails);
          (proProfiles || []).forEach(p => {
            if (!profileMap[p.user_email]) {
              profileMap[p.user_email] = { email: p.user_email, full_name: p.salon_name, avatar_url: p.avatar_url };
            }
          });
        }
        
        setFollowers(myFollowers.map(f => ({
          email: f.follower_email,
          name: profileMap[f.follower_email]?.full_name || emailToDisplayName(f.follower_email),
          avatar: profileMap[f.follower_email]?.avatar_url || f.follower_avatar || null,
          since: f.created_at,
        })));
      } else {
        setFollowers([]);
      }
    } catch (e) {
      console.error("[FollowersList] Error:", e);
    }
    setLoading(false);
  };

  const handleMessage = (person) => {
    const convId = [user.email, person.email].sort().join("_");
    onSelectConversation({
      conversation_id: convId,
      other_email: person.email,
      other_name: person.name,
      other_avatar: person.avatar,
    });
  };

  const displayList = activeTab === "following" ? following : followers;

  if (loading) {
    return (
      <div className="space-y-3 px-4 pt-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 animate-pulse">
            <div className="w-12 h-12 bg-gray-100 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-100 rounded-full w-1/2" />
              <div className="h-3 bg-gray-100 rounded-full w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div>
      {/* Sub-tabs */}
      <div className="flex border-b border-gray-100 bg-white">
        <button 
          onClick={() => setActiveTab("following")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-[12px] font-black border-b-2 transition-all ${activeTab === "following" ? "border-primary text-primary" : "border-transparent text-gray-400"}`}
        >
          Abonnements ({following.length})
        </button>
        <button 
          onClick={() => setActiveTab("followers")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-[12px] font-black border-b-2 transition-all ${activeTab === "followers" ? "border-primary text-primary" : "border-transparent text-gray-400"}`}
        >
          Abonnés ({followers.length})
        </button>
      </div>

      {displayList.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Users className="w-12 h-12 text-gray-200" />
          <p className="text-[14px] font-bold text-gray-400">
            {activeTab === "following" ? "Aucun abonnement" : "Aucun abonné"}
          </p>
          <p className="text-[12px] text-gray-300 font-medium text-center px-8">
            {activeTab === "following" 
              ? "Suivez des professionnels pour les contacter ici" 
              : "Vos abonnés apparaîtront ici"}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50">
          {displayList.map((person) => (
            <div key={person.email} className="flex items-center gap-3 px-4 py-4 hover:bg-gray-50 transition-all">
              {person.avatar ? (
                <BeautyImage src={person.avatar} alt={person.name} className="w-12 h-12 rounded-full object-cover" />
              ) : (
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                  <span className="text-[16px] font-black text-primary">
                    {(person.name || "?")[0].toUpperCase()}
                  </span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black text-gray-900 truncate">{person.name}</p>
                <p className="text-[11px] text-gray-400 font-medium truncate">{person.role === "pro" ? "Professionnel" : "Client"}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {onStartCall && (
                  <button
                    onClick={() => onStartCall({ targetEmail: person.email, targetName: person.name, targetAvatar: person.avatar })}
                    aria-label={`Appeler ${person.name}`}
                    className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center active:scale-95 transition-all"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => handleMessage(person)}
                  className="flex items-center gap-1.5 bg-primary/10 text-primary px-3 py-2 rounded-full active:scale-95 transition-all"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-black">Message</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function Messages() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { startCall } = useCall() || {};
  // Affichage direct depuis le cache : la liste des conversations s'affiche
  // immédiatement, le rafraîchissement réseau se fait en arrière-plan.
  const cacheKey = user?.email ? `messages_${user.email}` : null;
  const [conversations, setConversations] = useCachedState(cacheKey, [], c => c?.conversations || []);
  const [loading, setLoading] = useState(() => !readPageCache(cacheKey)?.conversations?.length);
  const [activeConv, setActiveConv] = useState(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("messages");
  const [mariaAIActive, setMariaAIActive] = useState(() => localStorage.getItem(MARIA_AI_KEY) === "1");
  const isPro = useIsPro();
  const mariaAIRef = useRef(mariaAIActive);
  const processedMsgIds = useRef(new Set());
  const deletedConvIds = useRef(new Set());

  const handleRefresh = useCallback(() => loadConversations(), []);
  const { containerRef, pulling, pullDistance } = usePullToRefresh(handleRefresh);

  // Détection pro centralisée (hooks/useIsPro.js) — remplace la vérification locale.

  // Sync mariaAIRef avec l'état
  useEffect(() => {
    mariaAIRef.current = mariaAIActive;
    localStorage.setItem(MARIA_AI_KEY, mariaAIActive ? "1" : "0");
  }, [mariaAIActive]);

  // Écouter les nouveaux messages entrants pour Maria AI
  useEffect(() => {
    if (!user) return;
    let proProfileCache = null;
    let cancelled = false;

    // Load pro profile once for context
    entities.ProfilPro.filter({ user_email: user.email }, '-created_at', 1)
      .then(res => { if (!cancelled) proProfileCache = res[0] || null; })
      .catch(() => {});

    // ── Logique de réponse auto (réutilisable par realtime + polling) ──
    const processAutoReply = async (m) => {
      if (!m || cancelled) return;
      if (m.receiver_email !== user.email) return;
      if (!m.content && !m.attachment_url && !m.file_url) return;
      if (m.sender_email === user.email) return; // ne jamais répondre à ses propres messages (anti-boucle)
      if (processedMsgIds.current.has(m.id)) return;
      if (!mariaAIRef.current) return;
      if (deletedConvIds.current.has(m.conversation_id)) return;

      processedMsgIds.current.add(m.id);

      const delay = 600 + Math.random() * 400;
      setTimeout(async () => {
        if (cancelled || !mariaAIRef.current) return;
        try {
          const convId = m.conversation_id;
          const clientName = m.sender_name || emailToDisplayName(m.sender_email);

          // Vérifier qu'aucune réponse n'a déjà été envoyée après ce message
          const { data: newer } = await supabase
            .from("MessageChat")
            .select("id")
            .eq("conversation_id", convId)
            .eq("sender_email", user.email)
            .gt("created_at", m.created_at)
            .limit(1);
          if (newer && newer.length > 0) return; // déjà répondu

          // Fetch recent conversation history for context
          const { data: history } = await supabase
            .from("MessageChat")
            .select("content, sender_email")
            .eq("conversation_id", convId)
            .order("created_at", { ascending: false })
            .limit(10);

          const conversationHistory = (history || []).reverse();

          const mariaReply = await generateAutoReply({
            clientMessage: m.content,
            clientName,
            proProfile: proProfileCache,
            conversationHistory,
          });

          const { error } = await supabase.from("MessageChat").insert({
            conversation_id: convId,
            sender_email: user.email,
            receiver_email: m.sender_email,
            content: mariaReply,
            is_read: true,
            read: true,
          });
          if (error) {
            console.warn("Maria AI direct reply failed, using backend fallback:", error);
            try {
              await apiClient.post("/communication/messages/send", {
                conversation_id: convId,
                receiver_email: m.sender_email,
                content: mariaReply,
              });
            } catch (fallbackError) {
              console.error("Maria AI reply error:", fallbackError);
              return;
            }
          }
          loadConversations();
        } catch (e) {
          console.error("Maria AI reply error:", e);
        }
      }, delay);
    };

    const channelName = `maria-ai-autoreply-${user.email}-${Date.now()}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'MessageChat' },
        async (payload) => { await processAutoReply(payload.new); }
      )
      .subscribe();

    // ── Polling de secours (et scan immédiat à l'activation) ──
    const pollRecentMessages = async () => {
      if (cancelled || !mariaAIRef.current || !isPro) return;
      try {
        const since = new Date(Date.now() - 5 * 60 * 1000).toISOString(); // 5 dernières minutes
        const { data: recent } = await supabase
          .from("MessageChat")
          .select("*")
          .eq("receiver_email", user.email)
          .gt("created_at", since)
          .order("created_at", { ascending: true })
          .limit(20);
        for (const m of (recent || [])) {
          await processAutoReply(m);
        }
      } catch (e) {
        console.error("Maria AI poll error:", e);
      }
    };
    void pollRecentMessages();
    const pollInterval = setInterval(pollRecentMessages, 30000);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [user, isPro, mariaAIActive]);

  const loadConversations = async () => {
    if (!user) return;
    setLoading(true);
    try {
      // Load all messages where user is sender or receiver
      const { data: sent, error: sentError } = await supabase
        .from("MessageChat")
        .select("*")
        .eq("sender_email", user.email)
        .order("created_at", { ascending: false })
        .limit(200);
      
      const { data: received, error: receivedError } = await supabase
        .from("MessageChat")
        .select("*")
        .eq("receiver_email", user.email)
        .order("created_at", { ascending: false })
        .limit(200);

      if (sentError) console.error("[Messages] sent error:", sentError);
      if (receivedError) console.error("[Messages] received error:", receivedError);

      const serverMessages = [...(sent || []), ...(received || [])].map(normalizeChatMessage);
      const localMessages = readCachedLocalMessages(user.email);
      const allMessages = [...serverMessages];
      for (const localMessage of localMessages) {
        if (!allMessages.some(serverMessage => sameChatMessage(serverMessage, localMessage))) {
          allMessages.push(localMessage);
        }
      }
      console.log("[Messages] Total messages loaded:", allMessages.length);

      // Grouper par l'autre personne (pas par conversation_id)
      const convMap = {};
      for (const m of allMessages) {
        // Skip typing signals (contenu vide, sans pièce jointe)
        if (!m.content && !m.attachment_url && !m.file_url) continue;
        
        const otherEmail = m.sender_email === user.email ? m.receiver_email : m.sender_email;
        if (!otherEmail) continue;
        
        if (!convMap[otherEmail] || new Date(m.created_at || m.created_date) > new Date(convMap[otherEmail].created_at || convMap[otherEmail].created_date)) {
          convMap[otherEmail] = m;
        }
      }

      const convs = Object.entries(convMap).map(([otherEmail, m]) => {
        const isMe = m.sender_email === user.email;
        const otherName = isMe ? (m.receiver_name || emailToDisplayName(otherEmail)) : (m.sender_name || emailToDisplayName(otherEmail));
        const otherAvatar = isMe ? (m.receiver_avatar || null) : (m.sender_avatar || null);
        
        // Count unread messages from this person
        const unread = allMessages.filter(msg =>
          !msg.read && !msg.is_read &&
          msg.receiver_email === user.email &&
          msg.sender_email === otherEmail &&
          (msg.content || msg.attachment_url || msg.file_url)
        ).length;
        
        let lastMessage = m.content || "";
        let isOfferAttachment = false;
        try { 
          const p = JSON.parse(m.content); 
          if (p?.type === "service_card" || p?.type === "offer_card") {
            isOfferAttachment = true;
            lastMessage = `${p.kind === 'bundle' ? '⚡' : '✂️'} ${p.title} — ${p.price}€`;
          }
        } catch {}
        if (!isOfferAttachment && (m.type === "audio" || m.content === "🎤 Message vocal")) lastMessage = "🎤 Message vocal";
        else if (!isOfferAttachment && (m.attachment_url || m.file_url)) lastMessage = "📷 Image";
        
        return {
          conversation_id: [user.email, otherEmail].sort().join("_"),
          other_email: otherEmail,
          other_name: otherName, 
          other_avatar: otherAvatar,
          last_message: lastMessage, 
          last_date: m.created_at || m.created_date, 
          unread,
        };
      });

      convs.sort((a, b) => new Date(b.last_date) - new Date(a.last_date));
      setConversations(convs);
      mergePageCache(cacheKey, { conversations: convs });
    } catch (e) { 
      console.error("[Messages] loadConversations error:", e); 
    }
    setLoading(false);
  };

  useEffect(() => {
    if (user) loadConversations();
  }, [user]);

  // Temps réel sur la liste des conversations
  useEffect(() => {
    if (!user) return;
    const unsub = entities.MessageChat.subscribe((event) => {
      if (event.type === "create") {
        const m = event.data;
        if (m.sender_email !== user.email && m.receiver_email !== user.email) return;
        // Rafraîchir la liste
        loadConversations();
      }
    });
    return unsub;
  }, [user]);

  // Ouvrir directement une conv si ?to= dans l'URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const toEmail = params.get("to");
    const toName = params.get("name");
    const serviceId = params.get("service_id");
    const serviceTitle = params.get("service");
    const servicePrice = params.get("service_price");
    const serviceImg = params.get("service_img");
    const serviceDuration = params.get("service_duration");
    const offerFromState = location.state?.offer || null;
    const offerKind = params.get("offer_type");
    const offerId = params.get("offer_id");
    const offerTitle = params.get("offer_title");
    const offerPrice = params.get("offer_price");
    const offerImg = params.get("offer_img");
    const offerDuration = params.get("offer_duration");
    const readonly = params.get("readonly") === "1";
    if (toEmail && user) {
      const convId = [user.email, toEmail].sort().join("_");
      setActiveConv({
        conversation_id: convId,
        other_email: toEmail,
        other_name: toName ? decodeURIComponent(toName) : toEmail,
        other_avatar: null,
        readonly,
        offer: offerFromState || (offerId ? {
          kind: offerKind === 'bundle' ? 'bundle' : 'service',
          id: offerId,
          title: offerTitle ? decodeURIComponent(offerTitle) : "",
          price: offerPrice ? Number(offerPrice) : 0,
          image_url: offerImg ? decodeURIComponent(offerImg) : "",
          duration: offerDuration ? Number(offerDuration) : null,
        } : serviceId ? {
          kind: 'service',
          id: serviceId,
          title: serviceTitle ? decodeURIComponent(serviceTitle) : "",
          price: servicePrice ? Number(servicePrice) : 0,
          image_url: serviceImg ? decodeURIComponent(serviceImg) : "",
          duration: serviceDuration ? Number(serviceDuration) : 60,
        } : null),
      });
    }
  }, [location.search, location.state, user]);

  const deleteConversation = async (conversationId) => {
    // Ne supprimer que les messages où l'utilisateur est sender ou receiver
    const [sent, received] = await Promise.all([
      entities.MessageChat.filter({ conversation_id: conversationId, sender_email: user.email }, null, 200).catch(() => []),
      entities.MessageChat.filter({ conversation_id: conversationId, receiver_email: user.email }, null, 200).catch(() => []),
    ]);
    const allById = {};
    for (const m of [...sent, ...received]) allById[m.id] = m;
    await Promise.all(Object.values(allById).map(m => entities.MessageChat.delete(m.id).catch(() => {})));
    deletedConvIds.current.add(conversationId);
    try { localStorage.removeItem(`messages_${user.email}_${conversationId}`); } catch {}
    setConversations(prev => prev.filter(c => c.conversation_id !== conversationId));
  };

  const filtered = conversations.filter(c =>
    (c.other_name || c.other_email || "").toLowerCase().includes(search.toLowerCase())
  );

  if (activeConv) {
    return <ChatView conversation={activeConv} currentUser={user} onBack={() => { setActiveConv(null); setTimeout(() => loadConversations(), 300); }} onStartCall={startCall} />;
  }

  return (
    <div ref={containerRef} className="font-display bg-[#f8fafc] min-h-full flex flex-col">
      {pullDistance > 10 && (
        <div className="flex items-center justify-center overflow-hidden transition-all" style={{ height: pullDistance * 0.5 }}>
          <div className={`w-6 h-6 border-2 border-primary border-t-transparent rounded-full ${pulling ? "animate-spin" : ""}`} style={{ transform: `rotate(${pullDistance * 2}deg)` }} />
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-5 pb-4 bg-white sticky top-0 z-10 border-b border-slate-100">
        <button onClick={() => navigate(-1)} aria-label="Retour" className="w-10 h-10 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center active:scale-95 transition-all">
          <ArrowLeft className="w-4 h-4 text-slate-700" />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-lg shadow-orange-200/70">
          <MessageSquareText className="w-[19px] h-[19px]" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[9px] font-black tracking-[0.2em] text-primary uppercase">BeautyBook · privé</p>
          <h1 className="text-[21px] leading-tight font-black text-slate-900">Messagerie</h1>
        </div>
        <div className="flex items-center gap-2">
          {tab === "messages" && conversations.some(c => c.unread > 0) && (
            <span className="bg-orange-50 text-primary border border-orange-100 text-[10px] font-black px-2.5 py-1 rounded-full">
              {conversations.reduce((s, c) => s + (c.unread || 0), 0)} non lus
            </span>
          )}
          {isPro && <MariaAIToggle active={mariaAIActive} onChange={setMariaAIActive} />}
        </div>
      </div>

      <div className="px-4 pt-4">
        <div className="rounded-[28px] bg-gradient-to-br from-slate-950 via-slate-900 to-orange-950 px-5 py-4 text-white shadow-xl shadow-slate-200/70">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-orange-500 flex items-center justify-center shrink-0 shadow-lg shadow-orange-950/30">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[16px] font-black">Des échanges qui restent</p>
              <p className="text-[11px] text-white/65 font-medium mt-1">Messages texte, images et vocaux avec vos clients et professionnels.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3 text-[10px] font-black uppercase tracking-wider text-white/75">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> Espace privé</span>
            <span className="w-1 h-1 rounded-full bg-white/40" />
            <span className="inline-flex items-center gap-1.5"><Mic className="w-3.5 h-3.5 text-orange-300" /> Vocal disponible</span>
          </div>
        </div>
      </div>

      {/* Bandeau Réponse auto actif */}
      {isPro && mariaAIActive && (
        <div className="flex items-center gap-2 px-4 py-2 bg-violet-50 border-b border-violet-100">
          <div className="w-5 h-5 bg-violet-600 rounded-full flex items-center justify-center shrink-0">
            <Sparkles className="w-3 h-3 text-white" />
          </div>
          <p className="text-[11px] font-bold text-violet-700">
            Réponse auto active — vos clients reçoivent une réponse immédiate
          </p>
          <div className="w-2 h-2 bg-violet-500 rounded-full animate-pulse ml-auto shrink-0" />
        </div>
      )}

      {/* Tabs */}
      <div className="mx-4 mt-4 flex gap-1 rounded-[20px] border border-slate-100 bg-white p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
        <button onClick={() => setTab("messages")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-[12px] font-black transition-all ${tab === "messages" ? "bg-orange-500 text-white shadow-md shadow-orange-200" : "text-slate-400"}`}>
          <Inbox className="w-4 h-4" /> Messages
        </button>
        <button onClick={() => setTab("contacts")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-[12px] font-black transition-all ${tab === "contacts" ? "bg-orange-500 text-white shadow-md shadow-orange-200" : "text-slate-400"}`}>
          <Users className="w-4 h-4" /> Contacts
        </button>
        <button onClick={() => setTab("calls")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-[12px] font-black transition-all ${tab === "calls" ? "bg-orange-500 text-white shadow-md shadow-orange-200" : "text-slate-400"}`}>
          <PhoneCall className="w-4 h-4" /> Appels
        </button>
      </div>

      {tab === "messages" && (
        <>
          {/* Search */}
          <div className="px-4 py-3">
            <div className="flex items-center gap-2 bg-white border border-slate-100 rounded-[18px] px-4 py-3 shadow-sm focus-within:border-orange-200 focus-within:ring-4 focus-within:ring-orange-50 transition-all">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher dans vos échanges…"
                className="flex-1 bg-transparent text-[13px] text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          <ConversationList
            conversations={filtered}
            loading={loading}
            onSelect={setActiveConv}
            onDelete={deleteConversation}
          />
        </>
      )}

      {tab === "contacts" && (
        <FollowersList 
          user={user} 
          onStartCall={startCall}
          onSelectConversation={(conv) => {
            setActiveConv(conv);
            setTab("messages");
          }} 
        />
      )}

      {tab === "calls" && <CallHistory user={user} />}
    </div>
  );
}
