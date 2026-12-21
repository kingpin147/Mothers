"use client";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { tStr } from "@/lib/i18nEngine";
import {
  PostItem,
  ReplyItem,
  getCirclePosts,
  createCirclePost,
  createCircleReply,
  toggleCircleHeart,
  toggleCircleReplyHeart,
  toggleCircleSavedPost,
  reportCirclePost,
  recordPostViewAction,
  toggleFollowPostAction,
  updatePostTopicsAction,
} from "@/app/actions/gazette";
import { compressImageClient } from "@/lib/imageCompression";

const TOPICS = [
  { id: "all", labelEn: "Everything", labelEs: "Todo", labelFr: "Tout" },
  { id: "saved", labelEn: "Saved publications", labelEs: "Publicaciones guardadas", labelFr: "Publications enregistrées" },
  { id: "for_sale", labelEn: "For sale", labelEs: "En venta", labelFr: "À vendre" },
  { id: "gear", labelEn: "Gear & swap", labelEs: "Cosas y trueque", labelFr: "Affaires & troc" },
  { id: "pregnancy", labelEn: "Pregnancy & birth", labelEs: "Embarazo y parto", labelFr: "Grossesse & accouchement" },
  { id: "feeding", labelEn: "Feeding", labelEs: "Lactancia y comida", labelFr: "Alimentation" },
  { id: "sleep", labelEn: "Sleep", labelEs: "Sueño", labelFr: "Sommeil" },
  { id: "postpartum", labelEn: "Postpartum", labelEs: "Puerperio", labelFr: "Post-partum" },
  { id: "schools", labelEn: "Nurseries & schools", labelEs: "Escuelas y guarderías", labelFr: "Crèches & écoles" },
  { id: "work", labelEn: "Work & money", labelEs: "Trabajo y dinero", labelFr: "Travail & argent" },
  { id: "bcn", labelEn: "Life in Barcelona", labelEs: "Vida en Barcelona", labelFr: "Vie à Barcelone" },
  { id: "friends", labelEn: "Meetups & friends", labelEs: "Quedadas y amigas", labelFr: "Rencontres & amies" },
  { id: "recs", labelEn: "Recommendations", labelEs: "Recomendaciones", labelFr: "Recommandations" },
  { id: "other", labelEn: "Other", labelEs: "Otros", labelFr: "Autre" },
];

const COMPOSER_TOPIC_IDS = [
  "pregnancy",
  "feeding",
  "sleep",
  "postpartum",
  "schools",
  "work",
  "bcn",
  "friends",
  "recs",
  "gear",
  "for_sale",
  "other",
];

const REPORT_REASONS = [
  { id: "unkind", labelEn: "Unkind or judgmental", labelEs: "Desagradable o crítico", labelFr: "Désobligeant ou jugeant" },
  { id: "selling_spam", labelEn: "Selling or self-promotion", labelEs: "Venta o autopromoción", labelFr: "Vente ou auto-promotion" },
  { id: "unsafe_private", labelEn: "Unsafe or private information", labelEs: "Información privada o insegura", labelFr: "Informations privées ou dangereuses" },
  { id: "child_photo_no_consent", labelEn: "Child photo without consent", labelEs: "Foto de menor sin consentimiento", labelFr: "Photo d'enfant sans consentement" },
];

function WhatsAppIcon({ size = 18, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={color} style={{ flexShrink: 0 }}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2ZM12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.16 12.04 20.16C10.66 20.16 9.3 19.8 8.1 19.09L7.81 18.92L4.69 19.74L5.52 16.7L5.33 16.39C4.55 15.16 4.13 13.56 4.13 11.91C4.13 7.37 7.84 3.67 12.05 3.67ZM9.53 7.34C9.36 7.34 9.09 7.4 8.87 7.65C8.65 7.89 8.02 8.48 8.02 9.68C8.02 10.89 8.9 12.05 9.02 12.22C9.14 12.38 10.73 14.85 13.18 15.91C15.22 16.79 15.63 16.61 16.08 16.57C16.53 16.53 17.53 15.97 17.74 15.39C17.94 14.8 17.94 14.3 17.88 14.2C17.82 14.09 17.65 14.03 17.39 13.9C17.13 13.77 15.86 13.14 15.62 13.06C15.39 12.97 15.22 12.93 15.05 13.18C14.88 13.43 14.39 14.03 14.25 14.2C14.1 14.36 13.95 14.38 13.7 14.26C13.44 14.13 12.37 13.78 11.11 12.65C10.12 11.78 9.46 10.7 9.33 10.49C9.21 10.27 9.32 10.16 9.45 10.03C9.57 9.91 9.71 9.72 9.84 9.57C9.97 9.43 10.02 9.32 10.1 9.15C10.19 8.99 10.14 8.85 10.08 8.72C10.02 8.6 9.53 7.42 9.53 7.34Z" />
    </svg>
  );
}

function ShareIcon({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

export function GazetteFeedClient({
  initialPosts,
  currentUser,
  eligibility,
  trendingTopics = [],
  highlightedPostId,
}: {
  initialPosts: PostItem[];
  currentUser: any;
  eligibility: { canPost: boolean; reason?: string; totalBookings?: number };
  trendingTopics?: { topic: string; label: string; score: number; postCount: number }[];
  highlightedPostId?: string | null;
}) {
  const { language: lang } = useLanguage();
  const searchParams = useSearchParams();
  const [posts, setPosts] = useState<PostItem[]>(initialPosts);
  const [selectedFilter, setSelectedFilter] = useState(() => {
    const p = searchParams?.get("filter") || searchParams?.get("topic");
    return p === "saved" ? "saved" : "all";
  });
  const [customTagFilter, setCustomTagFilter] = useState<string | null>(null);
  const [loadingFilter, setLoadingFilter] = useState(false);

  // Share & Deep Linking States
  const [shareModalPost, setShareModalPost] = useState<PostItem | null>(null);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [justCreatedPost, setJustCreatedPost] = useState<PostItem | null>(null);

  // Auto-scroll and highlight if linked directly to a post
  useEffect(() => {
    const targetId = searchParams?.get("post") || highlightedPostId;
    if (targetId) {
      const matched = posts.find((p) => p.id === targetId || p.slug === targetId);
      if (matched && selectedFilter !== "all" && selectedFilter !== matched.topic) {
        setSelectedFilter("all");
      }

      const timer = setTimeout(() => {
        const postDomId = matched ? matched.id : targetId;
        const el = document.getElementById(`post-${postDomId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [searchParams, highlightedPostId, posts, selectedFilter]);

  useEffect(() => {
    const f = searchParams?.get("filter") || searchParams?.get("topic");
    if (f === "saved") {
      setSelectedFilter("saved");
      loadFeedForTopic("saved");
    }
  }, [searchParams]);

  const loadFeedForTopic = async (topicId: string) => {
    setLoadingFilter(true);
    try {
      const freshPosts = await getCirclePosts(topicId);
      setPosts(freshPosts);
    } catch {
      // Keep existing posts
    } finally {
      setLoadingFilter(false);
    }
  };

  const handleFilterClick = async (topicId: string) => {
    setSelectedFilter(topicId);
    setCustomTagFilter(null);
    await loadFeedForTopic(topicId);
  };

  // Composer State
  const [draft, setDraft] = useState("");
  const [composerTopic, setComposerTopic] = useState("postpartum");
  const [isAnon, setIsAnon] = useState(false);
  const [draftPhotos, setDraftPhotos] = useState<string[]>([]);
  const [photoConsent, setPhotoConsent] = useState(false);
  const [notice, setNotice] = useState<{ text: string; color: string } | null>(null);
  const [posting, setPosting] = useState(false);

  // Reply & Report States per post
  const [openReplyPostId, setOpenReplyPostId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [openReportPostId, setOpenReportPostId] = useState<string | null>(null);
  const [reportedPostIds, setReportedPostIds] = useState<Set<string>>(new Set());
  const [loginPrompt, setLoginPrompt] = useState<{ postId: string; action: "like" | "save" } | null>(null);

  // Lightbox State (§12 / GZ-04)
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number } | null>(null);

  // Post Menu State (§12 / GZ-01)
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);

  // Topics Modal State (§12 / GZ-03)
  const [topicsModalPost, setTopicsModalPost] = useState<PostItem | null>(null);
  const [topicsSelection, setTopicsSelection] = useState<string[]>([]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        setOpenMenuPostId(null);
        setTopicsModalPost(null);
      } else if (lightbox) {
        if (e.key === "ArrowLeft") {
          setLightbox((prev) => (prev ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length } : null));
        } else if (e.key === "ArrowRight") {
          setLightbox((prev) => (prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null));
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightbox]);

  useEffect(() => {
    if (!currentUser) return;
    const seenSet = new Set<string>();

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const postId = entry.target.getAttribute("data-post-id");
          if (postId && !seenSet.has(postId)) {
            seenSet.add(postId);
            recordPostViewAction(postId).catch(() => {});
          }
        }
      });
    }, { threshold: 0.5 });

    const postEls = document.querySelectorAll("[data-post-id]");
    postEls.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [posts, currentUser]);

  const [, startTransition] = useTransition();

  const handlePickPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (draftPhotos.length + files.length > 4) {
      setNotice({
        text: lang === "fr" ? "Maximum 4 photos par publication." : lang === "es" ? "Máximo 4 fotos por publicación." : "Maximum 4 photos per post.",
        color: "#993842",
      });
      return;
    }

    setNotice({
      text: lang === "fr" ? "Compression des photos..." : lang === "es" ? "Comprimiendo fotos..." : "Compressing photos...",
      color: "rgba(57,41,42,0.7)",
    });

    try {
      const compressedList: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const compressedDataUrl = await compressImageClient(file);
        compressedList.push(compressedDataUrl);
      }
      setDraftPhotos((prev) => [...prev, ...compressedList].slice(0, 4));
      setPhotoConsent(false);
      setNotice(null);
    } catch (err: any) {
      setNotice({ text: err.message || "Failed to process image.", color: "#993842" });
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setDraftPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreatePost = async () => {
    if (!currentUser) {
      window.location.href = "/account/login?redirect=/forum&mode=register";
      return;
    }

    if (!eligibility.canPost) {
      if (eligibility.reason === "membership_required") {
        setNotice({
          text: lang === "fr"
            ? "Vous avez utilisé vos 3 publications et réponses gratuites. Devenez membre pour publier en illimité."
            : lang === "es"
            ? "Has usado tus 3 publicaciones y respuestas gratuitas. Hazte socia para publicar de forma ilimitada."
            : "You have used your 3 free posts and replies. Become a member for unlimited posting.",
          color: "var(--color-accent)",
        });
      } else if (eligibility.reason === "booking_required") {
        setNotice({
          text: lang === "fr"
            ? "Tout le monde peut lire. Ouvrez un compte gratuit pour publier."
            : lang === "es"
            ? "Cualquiera puede leer. Abre una cuenta gratuita para publicar."
            : "Anyone can read. Open a free account to post.",
          color: "var(--color-accent)",
        });
      } else {
        setNotice({
          text: lang === "fr"
            ? "Votre compte n'a pas l'autorisation de publier pour le moment."
            : lang === "es"
            ? "Tu cuenta no tiene permisos para publicar actualmente."
            : "Your account is paused from posting.",
          color: "#993842",
        });
      }
      return;
    }

    if (draft.trim().length < 10) {
      setNotice({
        text: lang === "fr" ? "Veuillez écrire au moins 10 caractères." : lang === "es" ? "Por favor escribe al menos 10 caracteres." : "Please write at least 10 characters.",
        color: "#993842",
      });
      return;
    }

    if (draftPhotos.length > 0 && !photoConsent) {
      setNotice({
        text: lang === "fr"
          ? "Veuillez confirmer l'autorisation parentale pour les photos."
          : lang === "es"
          ? "Por favor confirma el permiso de los padres para las fotos."
          : "Please confirm parental permission for photos.",
        color: "#993842",
      });
      return;
    }

    setPosting(true);
    setNotice(null);

    try {
      const res = await createCirclePost({
        topic: composerTopic,
        body: draft,
        photos: draftPhotos,
        isAnonymous: isAnon,
        anonymousArea: currentUser?.neighbourhood || "Barcelona",
        photoConsent,
      });

      if (res.success && res.post) {
        setPosts((prev) => [res.post, ...prev]);
        setDraft("");
        setDraftPhotos([]);
        setIsAnon(false);
        const newPost = res.post;
        setJustCreatedPost(newPost);
        setNotice({
          text: lang === "fr" ? "Publié dans Le Forum !" : lang === "es" ? "¡Publicado en El Foro!" : "Posted to The Forum!",
          color: "#3b5e04",
        });
        setTimeout(() => setNotice(null), 6000);
      }
    } catch (err: any) {
      setNotice({ text: err.message || "Failed to post.", color: "#993842" });
    } finally {
      setPosting(false);
    }
  };

  const handleSharePost = async (post: PostItem) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://themothers.cc";
    const shareUrl = `${origin}/forum/${post.slug || post.id}`;
    const shareTitle = `${post.author} on The Forum — The Mothers`;
    const shareSnippet = post.body.length > 120 ? `${post.body.slice(0, 117)}...` : post.body;

    // 1. Try native Web Share on mobile devices (e.g. phones opening native WhatsApp/Instagram/Messages sheet)
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: shareTitle,
          text: `${post.author}: "${shareSnippet}"`,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }

    // 2. Desktop or unsupported: Copy link to clipboard immediately with visual feedback
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedPostId(post.id);
        setTimeout(() => setCopiedPostId((prev) => (prev === post.id ? null : prev)), 3000);
      }
    } catch {
      // Ignore clipboard error
    }

    // 3. Open Share Modal for quick 1-click WhatsApp or Copy Link
    setShareModalPost(post);
  };

  const handleToggleHeart = async (postId: string) => {
    if (!currentUser) {
      setLoginPrompt({ postId, action: "like" });
      return;
    }

    // Optimistic Heart Update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const nextState = !p.isHearted;
          return {
            ...p,
            isHearted: nextState,
            heartsCount: nextState ? p.heartsCount + 1 : Math.max(0, p.heartsCount - 1),
          };
        }
        return p;
      })
    );

    startTransition(async () => {
      try {
        await toggleCircleHeart(postId);
      } catch {
        // Rollback on failure
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              const nextState = !p.isHearted;
              return {
                ...p,
                isHearted: nextState,
                heartsCount: nextState ? p.heartsCount + 1 : Math.max(0, p.heartsCount - 1),
              };
            }
            return p;
          })
        );
      }
    });
  };

  const handleToggleReplyHeart = async (postId: string, replyId: string) => {
    if (!currentUser) {
      setLoginPrompt({ postId, action: "like" });
      return;
    }

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            replies: p.replies.map((r) => {
              if (r.id === replyId) {
                const nextState = !r.isHearted;
                return {
                  ...r,
                  isHearted: nextState,
                  heartsCount: nextState ? (r.heartsCount || 0) + 1 : Math.max(0, (r.heartsCount || 0) - 1),
                };
              }
              return r;
            }),
          };
        }
        return p;
      })
    );

    startTransition(async () => {
      try {
        await toggleCircleReplyHeart(replyId);
      } catch {
        // Rollback on failure
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                replies: p.replies.map((r) => {
                  if (r.id === replyId) {
                    const nextState = !r.isHearted;
                    return {
                      ...r,
                      isHearted: nextState,
                      heartsCount: nextState ? (r.heartsCount || 0) + 1 : Math.max(0, (r.heartsCount || 0) - 1),
                    };
                  }
                  return r;
                }),
              };
            }
            return p;
          })
        );
      }
    });
  };

  const handleToggleSave = async (postId: string) => {
    if (!currentUser) {
      setLoginPrompt({ postId, action: "save" });
      return;
    }

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            isSaved: !p.isSaved,
          };
        }
        return p;
      })
    );

    startTransition(async () => {
      try {
        await toggleCircleSavedPost(postId);
      } catch {
        // Rollback on failure
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                isSaved: !p.isSaved,
              };
            }
            return p;
          })
        );
      }
    });
  };

  const handleSendReply = async (postId: string) => {
    const text = replyDrafts[postId]?.trim();
    if (!text) return;

    if (!currentUser) {
      window.location.href = "/account/login?redirect=/forum&mode=register";
      return;
    }

    if (!eligibility.canPost) {
      if (eligibility.reason === "membership_required") {
        alert(
          lang === "fr"
            ? "Vous avez atteint la limite de 3 publications pour les non-membres. Devenez membre pour des réponses illimitées."
            : lang === "es"
            ? "Has alcanzado el límite de 3 aportaciones para no socias. Hazte socia para acceso ilimitado."
            : "You have reached the 3-post limit for non-members. Become a member for unlimited replies."
        );
      } else {
        alert(
          lang === "fr"
            ? "Répondre nécessite un compte actif."
            : lang === "es"
            ? "Responder requiere una cuenta activa."
            : "Replying requires an active account."
        );
      }
      return;
    }

    // Optimistic reply append
    const userFullName = currentUser?.name || currentUser?.firstName || "Mother";
    const nameParts = userFullName.trim().split(/\s+/);
    const userFirstName = currentUser?.firstName || nameParts[0] || "Mother";
    const userLastNameInitial = currentUser?.lastName?.[0] || (nameParts.length > 1 ? nameParts[1][0] : "");
    const replyAuthor = `${userFirstName}${userLastNameInitial ? " " + userLastNameInitial.toUpperCase() + "." : ""}`;
    const rInitial = (userFirstName[0] || "M").toUpperCase();

    const optimisticReply: ReplyItem = {
      id: "temp-" + Date.now(),
      author: replyAuthor,
      initial: rInitial,
      body: text,
      meta: lang === "fr" ? "À l'instant" : lang === "es" ? "Ahora mismo" : "Just now",
      isExpert: false,
      isAnonymous: false,
      heartsCount: 0,
      isHearted: false,
      neighbourhood: currentUser?.neighbourhood || "Barcelona",
    };

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            repliesCount: p.repliesCount + 1,
            replies: [...p.replies, optimisticReply],
          };
        }
        return p;
      })
    );

    setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));

    try {
      const res = await createCircleReply(postId, text);
      if (res.success && res.reply) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === postId) {
              return {
                ...p,
                replies: p.replies.map((r) => (r.id === optimisticReply.id ? res.reply : r)),
              };
            }
            return p;
          })
        );
      }
    } catch (err: any) {
      alert(err.message || "Failed to submit reply.");
    }
  };

  const handleReport = async (postId: string, reason: string) => {
    setOpenReportPostId(null);
    setReportedPostIds((prev) => new Set(prev).add(postId));

    try {
      await reportCirclePost(postId, reason);
    } catch {
      // Ignored
    }
  };

  const userFullName = currentUser?.name || currentUser?.firstName || "";
  const nameParts = userFullName.trim().split(/\s+/);
  const userFirstName = currentUser?.firstName || nameParts[0] || "";
  const isUserSignedIn = Boolean(currentUser);
  const myInitial = isUserSignedIn
    ? (isAnon ? "·" : (userFirstName ? userFirstName[0].toUpperCase() : "M"))
    : "+";

  const avatarBg = !isUserSignedIn
    ? "rgba(57, 41, 42, 0.08)"
    : isAnon
      ? "rgba(57, 41, 42, 0.07)"
      : "rgba(123, 31, 44, 0.1)";

  const avatarBorder = !isUserSignedIn
    ? "1px solid rgba(57, 41, 42, 0.22)"
    : isAnon
      ? "1px solid rgba(57, 41, 42, 0.2)"
      : "1px solid rgba(123, 31, 44, 0.3)";

  const avatarColor = !isUserSignedIn
    ? "rgba(57, 41, 42, 0.72)"
    : isAnon
      ? "rgba(57, 41, 42, 0.72)"
      : "var(--color-accent)";

  const savedCount = posts.filter((p) => p.isSaved).length;

  const filteredPosts = posts.filter((p) => {
    if (selectedFilter === "saved") return p.isSaved;
    if (selectedFilter === "all") return true;
    return p.topic === selectedFilter;
  });

  const getTopicLabel = (topicId: string) => {
    const topicObj = TOPICS.find((t) => t.id === topicId);
    if (!topicObj) return topicId;
    if (lang === "fr") return topicObj.labelFr;
    if (lang === "es") return topicObj.labelEs;
    return topicObj.labelEn;
  };

  return (
    <div style={{ backgroundColor: "#fdf8f2", color: "#39292a", fontFamily: "'Lora', Georgia, serif" }}>
      {/* Page Header */}
      <section style={{ maxWidth: "1160px", margin: "0 auto", padding: "clamp(28px, 4vw, 48px) clamp(20px, 5vw, 64px) 0" }}>
        <div
          style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontWeight: 600,
            fontSize: "13px",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "var(--color-accent)",
            marginBottom: "10px",
          }}
        >
          {lang === "fr" ? "Le Forum" : lang === "es" ? "El Foro" : "The Forum"}
        </div>
        <h1
          style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontWeight: 400,
            fontSize: "clamp(32px, 4.5vw, 48px)",
            lineHeight: 1.08,
            margin: "0 0 12px",
          }}
        >
          {tStr("Talk to mothers who get it.", lang)}
        </h1>
        <p style={{ fontSize: "16.5px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.72)", maxWidth: "58ch", margin: 0 }}>
          {lang === "fr"
            ? "Partagez ce que vous vivez, demandez conseil et soutenez-vous les unes les autres. Ouvert à toutes pour lire et publier — de façon anonyme si vous en ressentez le besoin."
            : lang === "es"
            ? "Comparte lo que estás viviendo, pide consejo y apóyate en las demás. Abierto para que todas lean y publiquen — de forma anónima si lo necesitas."
            : "Share what you are living, ask for advice, cheer each other on. Open to everyone to read and post — anonymously if you need to."}
        </p>
      </section>

      {/* Main Content Layout */}
      <section
        style={{
          maxWidth: "1160px",
          margin: "0 auto",
          padding: "clamp(18px, 3vw, 32px) clamp(12px, 4vw, 48px) 80px",
          display: "flex",
          flexWrap: "wrap",
          gap: "28px",
          alignItems: "flex-start",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {/* Left Feed Column */}
        <div style={{ flex: "1 1 540px", minWidth: 0, width: "100%", maxWidth: "100%", display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Post Composer Card */}
          <div
            style={{
              border: "1px solid rgba(57, 41, 42, 0.2)",
              borderRadius: "8px",
              backgroundColor: "#ffffff",
              padding: "clamp(14px, 3.5vw, 22px)",
              boxShadow: "0 2px 8px rgba(57, 41, 42, 0.04)",
              width: "100%",
              boxSizing: "border-box",
            }}
          >
            <div style={{ display: "flex", gap: "clamp(10px, 2.5vw, 14px)", alignItems: "flex-start", width: "100%" }}>
              <div
                style={{
                  flex: "none",
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  backgroundColor: avatarBg,
                  border: avatarBorder,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                  fontWeight: 600,
                  fontSize: "16px",
                  color: avatarColor,
                }}
              >
                {myInitial}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <textarea
                  rows={3}
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (notice) setNotice(null);
                  }}
                  placeholder={
                    isUserSignedIn
                      ? (lang === "fr"
                          ? "Que demanderiez-vous à la communauté ce soir ?"
                          : lang === "es"
                          ? "¿Qué preguntarías a la comunidad esta noche?"
                          : "What would you ask the room tonight?")
                      : (lang === "fr"
                          ? "Ouvrez un compte gratuit pour publier."
                          : lang === "es"
                          ? "Abre una cuenta gratuita para publicar."
                          : "Open a free account to post.")
                  }
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    border: "1px solid rgba(57, 41, 42, 0.2)",
                    borderRadius: "6px",
                    backgroundColor: "#fdf8f2",
                    padding: "12px 14px",
                    fontFamily: "'Lora', Georgia, serif",
                    fontSize: "15px",
                    lineHeight: 1.6,
                    color: "#39292a",
                    resize: "vertical",
                  }}
                />

                {/* Draft Photo Thumbnails */}
                {draftPhotos.length > 0 && (
                  <div style={{ marginTop: "11px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      {draftPhotos.map((dataUrl, idx) => (
                        <div
                          key={idx}
                          style={{
                            position: "relative",
                            width: "84px",
                            height: "84px",
                            borderRadius: "5px",
                            overflow: "hidden",
                            border: "1px solid rgba(57,41,42,0.2)",
                          }}
                        >
                          <img src={dataUrl} alt="Attached" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            style={{
                              position: "absolute",
                              top: "4px",
                              right: "4px",
                              width: "20px",
                              height: "20px",
                              borderRadius: "50%",
                              border: "none",
                              backgroundColor: "rgba(57,41,42,0.72)",
                              color: "#f8efe2",
                              fontFamily: "'Lora', Georgia, serif",
                              fontSize: "13px",
                              lineHeight: 1,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: 0,
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>

                    <label style={{ display: "flex", gap: "9px", alignItems: "flex-start", cursor: "pointer", marginTop: "10px" }}>
                      <input
                        type="checkbox"
                        checked={photoConsent}
                        onChange={(e) => setPhotoConsent(e.target.checked)}
                        style={{ marginTop: "3px", width: "15px", height: "15px", accentColor: "var(--color-accent)", flex: "none" }}
                      />
                      <span style={{ fontSize: "12.5px", lineHeight: 1.55, color: "rgba(57,41,42,0.78)" }}>
                        {lang === "fr"
                          ? "Ces photos ne montrent aucun enfant autre que les miens — ou j'ai l'accord de leurs parents."
                          : lang === "es"
                          ? "Estas fotos no muestran a otros niños además de los míos — o tengo el permiso de sus padres."
                          : "These photos show no children other than my own — or I have their parent's permission."}
                      </span>
                    </label>
                  </div>
                )}

                {/* Unified Composer Action Bar */}
                {composerTopic === "for_sale" && (
                  <div style={{ background: "#fffdf9", border: "1px dashed rgba(123, 31, 44, 0.35)", borderRadius: "6px", padding: "10px 14px", fontSize: "12.5px", color: "rgba(57, 41, 42, 0.8)", marginTop: "12px", width: "100%", boxSizing: "border-box", lineHeight: 1.5 }}>
                    <strong>{lang === "fr" ? "Conseils pour la vente :" : lang === "es" ? "Pistas para publicar :" : "What to include in a For Sale post:"}</strong>{" "}
                    {lang === "fr"
                      ? "Nom de l'article, état, prix, photos et votre lien Vinted ou invitez les mamans à vous envoyer un message privé. (Vente d'articles personnels de famille uniquement — aucune promotion commerciale)."
                      : lang === "es"
                      ? "Qué vendes, estado, precio, fotos y tu enlace de Vinted o indica que te escriban por mensaje privado. (Solo venta de cosas familiares — sin anuncios comerciales)."
                      : "What it is, condition, price, photos, and your Vinted link or invite mothers to message you. (Mothers selling personal family items only — no business promotions)."}
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "flex-end", justifyContent: "space-between", marginTop: "12px", width: "100%" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center", flex: "1 1 200px", minWidth: 0 }}>
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        border: "1px solid rgba(57, 41, 42, 0.25)",
                        borderRadius: "14px",
                        padding: "5px 11px",
                        fontSize: "12.5px",
                        color: "rgba(57, 41, 42, 0.74)",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" />
                      </svg>
                      <span>{tStr("Photo", lang)}</span>
                      <input type="file" accept="image/*" multiple onChange={handlePickPhotos} style={{ display: "none" }} />
                    </label>

                    {COMPOSER_TOPIC_IDS.map((tId) => {
                      const topicObj = TOPICS.find((t) => t.id === tId);
                      const isSelected = composerTopic === tId;
                      const topicLabel = lang === "fr" ? topicObj?.labelFr : lang === "es" ? topicObj?.labelEs : topicObj?.labelEn;
                      return (
                        <button
                          key={tId}
                          type="button"
                          onClick={() => setComposerTopic(tId)}
                          style={{
                            border: isSelected ? "1px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.25)",
                            backgroundColor: isSelected ? "rgba(123, 31, 44, 0.08)" : "transparent",
                            color: isSelected ? "var(--color-accent)" : "#39292a",
                            borderRadius: "14px",
                            padding: "5px 11px",
                            fontFamily: "'Lora', Georgia, serif",
                            fontSize: "12px",
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {topicLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", alignItems: "flex-end", marginLeft: "auto", flexShrink: 0, maxWidth: "100%" }}>
                    <label style={{ display: "flex", gap: "7px", alignItems: "center", cursor: "pointer", fontSize: "13px", color: "rgba(57,41,42,0.72)", whiteSpace: "nowrap" }}>
                      <input
                        type="checkbox"
                        checked={isAnon}
                        onChange={(e) => setIsAnon(e.target.checked)}
                        style={{ width: "15px", height: "15px", accentColor: "var(--color-accent)" }}
                      />
                      <span>{tStr("Post anonymously", lang)}</span>
                    </label>

                    <button
                      type="button"
                      disabled={posting}
                      onClick={handleCreatePost}
                      style={{
                        border: "1px solid #7b1f2c",
                        backgroundColor: "transparent",
                        color: "var(--color-accent)",
                        borderRadius: "4px",
                        padding: "8px 16px",
                        fontFamily: "'Cormorant Garamond', Georgia, serif",
                        fontWeight: 600,
                        fontSize: "14px",
                        cursor: posting ? "wait" : "pointer",
                        maxWidth: "100%",
                        boxSizing: "border-box",
                        textAlign: "center",
                        transition: "all 0.15s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = "rgba(123, 31, 44, 0.08)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = "transparent";
                      }}
                    >
                      {posting
                        ? (lang === "fr" ? "Publication..." : lang === "es" ? "Publicando..." : "Posting...")
                        : !isUserSignedIn
                        ? (lang === "fr" ? "Ouvrir un compte pour publier" : lang === "es" ? "Abre una cuenta para publicar" : "Open an account to post")
                        : (lang === "fr" ? "Publier" : lang === "es" ? "Publicar" : "Post")}
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: "12.5px",
                    lineHeight: 1.5,
                    color: notice ? notice.color : "rgba(57, 41, 42, 0.72)",
                    marginTop: "10px",
                    minHeight: "17px",
                  }}
                >
                  {notice ? (
                    notice.text
                  ) : isUserSignedIn ? (
                    lang === "fr"
                      ? "Jusqu'à 4 photos (JPG, PNG, WebP, moins de 10 Mo). 5 publications par jour. Les publications anonymes restent associées à votre compte — les hôtesses peuvent toujours voir qui a écrit quoi."
                      : lang === "es"
                      ? "Hasta 4 fotos (JPG, PNG, WebP, menos de 10 MB). 5 publicaciones al día. Las publicaciones anónimas siguen vinculadas a tu cuenta — los anfitriones siempre pueden ver quién escribió qué."
                      : "Up to 4 photos (JPG, PNG, WebP, under 10 MB). 5 posts a day. Anonymous posts still belong to your account — the hosts can always see who wrote what."
                  ) : (
                    lang === "fr"
                      ? "Tout le monde peut lire. Ouvrez un compte gratuit pour publier, et publiez de manière anonyme si nécessaire."
                      : lang === "es"
                      ? "Cualquiera puede leer. Abre una cuenta gratuita para publicar, y firma de forma anónima si lo necesitas."
                      : "Anyone can read. Open a free account to post, and sign sensitive posts anonymously if you need to."
                  )}
                </div>

                {justCreatedPost && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "11px 14px",
                      backgroundColor: "rgba(123, 31, 44, 0.06)",
                      border: "1px solid rgba(123, 31, 44, 0.22)",
                      borderRadius: "6px",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      fontSize: "13px",
                    }}
                  >
                    <span style={{ color: "#39292a" }}>
                      {lang === "fr"
                        ? "Votre publication est en ligne ! Partagez-la avec d'autres mamans :"
                        : lang === "es"
                        ? "¡Tu publicación está lista! Compártela con otras madres:"
                        : "Your publication is live! Share it with other mothers:"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSharePost(justCreatedPost)}
                      style={{
                        backgroundColor: "var(--color-accent)",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: "20px",
                        padding: "6px 14px",
                        fontSize: "12.5px",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        whiteSpace: "nowrap",
                        fontFamily: "'Lora', Georgia, serif",
                        boxShadow: "0 2px 6px rgba(123, 31, 44, 0.2)",
                      }}
                    >
                      <ShareIcon size={13} color="#ffffff" />
                      <span>{lang === "fr" ? "Partager" : lang === "es" ? "Compartir" : "Share"}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Topic Filter Pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            {TOPICS.map((topic) => {
              const active = selectedFilter === topic.id;
              const label = lang === "fr" ? topic.labelFr : lang === "es" ? topic.labelEs : topic.labelEn;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleFilterClick(topic.id)}
                  style={{
                    border: active ? "1px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.2)",
                    backgroundColor: active ? "var(--color-accent)" : "#ffffff",
                    color: active ? "#fdf8f2" : "#39292a",
                    borderRadius: "16px",
                    padding: "7px 15px",
                    fontFamily: "'Lora', Georgia, serif",
                    fontSize: "13.5px",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    transition: "all 0.15s ease",
                  }}
                >
                  {label}
                </button>
              );
            })}

            {/* Saved Posts Filter (Shows only when signed in) */}
            {isUserSignedIn && (
              <button
                type="button"
                onClick={() => {
                  const nextFilter = selectedFilter === "saved" ? "all" : "saved";
                  handleFilterClick(nextFilter);
                }}
                style={{
                  border: selectedFilter === "saved" ? "1px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.2)",
                  backgroundColor: selectedFilter === "saved" ? "var(--color-accent)" : "#ffffff",
                  color: selectedFilter === "saved" ? "#fdf8f2" : "#39292a",
                  borderRadius: "16px",
                  padding: "7px 15px",
                  fontFamily: "'Lora', Georgia, serif",
                  fontSize: "13.5px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <svg viewBox="0 0 24 24" fill={selectedFilter === "saved" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" width="13" height="13">
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                </svg>
                <span>
                  {savedCount > 0
                    ? (lang === "fr" ? `Publications enregistrées · ${savedCount}` : lang === "es" ? `Publicaciones guardadas · ${savedCount}` : `Saved publications · ${savedCount}`)
                    : (lang === "fr" ? "Publications enregistrées" : lang === "es" ? "Publicaciones guardadas" : "Saved publications")}
                </span>
              </button>
            )}
          </div>

          {(selectedFilter !== "all" || customTagFilter) && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 16px",
                backgroundColor: "rgba(123, 31, 44, 0.05)",
                border: "1px solid rgba(123, 31, 44, 0.2)",
                borderRadius: "6px",
                fontSize: "14px",
                color: "#39292a",
              }}
            >
              <span>
                {selectedFilter === "saved" ? (
                  lang === "fr" ? (
                    <>
                      Affichage de <strong>{filteredPosts.length}</strong> {filteredPosts.length === 1 ? "publication enregistrée" : "publications enregistrées"}
                    </>
                  ) : lang === "es" ? (
                    <>
                      Mostrando <strong>{filteredPosts.length}</strong> {filteredPosts.length === 1 ? "publicación guardada" : "publicaciones guardadas"}
                    </>
                  ) : (
                    <>
                      Showing <strong>{filteredPosts.length}</strong> saved {filteredPosts.length === 1 ? "post" : "posts"}
                    </>
                  )
                ) : lang === "fr" ? (
                  <>
                    Affichage de <strong>{filteredPosts.length}</strong> publications sur{" "}
                    <strong>{customTagFilter || getTopicLabel(selectedFilter)}</strong>
                  </>
                ) : lang === "es" ? (
                  <>
                    Mostrando <strong>{filteredPosts.length}</strong> publicaciones en{" "}
                    <strong>{customTagFilter || getTopicLabel(selectedFilter)}</strong>
                  </>
                ) : (
                  <>
                    Showing <strong>{filteredPosts.length}</strong> posts on{" "}
                    <strong>{customTagFilter || getTopicLabel(selectedFilter)}</strong>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => handleFilterClick("all")}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--color-accent)",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: "13.5px",
                  textDecoration: "underline",
                }}
              >
                {tStr("Clear", lang)}
              </button>
            </div>
          )}

          {/* Posts Feed */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {loadingFilter ? (
              <div style={{ padding: "32px", textAlign: "center", color: "rgba(57, 41, 42, 0.6)" }}>
                {lang === "fr" ? "Chargement des publications..." : lang === "es" ? "Cargando publicaciones..." : "Loading publications..."}
              </div>
            ) : filteredPosts.length === 0 ? (
              selectedFilter === "saved" ? (
                <div
                  style={{
                    border: "1px solid rgba(57, 41, 42, 0.16)",
                    borderRadius: "8px",
                    backgroundColor: "#ffffff",
                    padding: "24px",
                    color: "rgba(57, 41, 42, 0.78)",
                  }}
                >
                  <p style={{ fontFamily: "'Lora', Georgia, serif", fontSize: "15px", lineHeight: 1.6, margin: 0 }}>
                    {lang === "fr" ? (
                      <>Rien d'enregistré pour le moment. Appuyez sur <strong>Enregistrer</strong> sur n'importe quelle publication — une recommandation, un conseil, un produit — et retrouvez-la ici dès que vous en avez besoin.</>
                    ) : lang === "es" ? (
                      <>Nada guardado todavía. Toca <strong>Guardar</strong> en cualquier publicación — una recomendación, un consejo, un producto — y encuéntrala aquí cuando la necesites.</>
                    ) : (
                      <>Nothing saved yet. Tap <strong>Save</strong> on any post — a recommendation, a tip, a product — and find it here whenever you need it.</>
                    )}
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    border: "1px solid rgba(57, 41, 42, 0.16)",
                    borderRadius: "8px",
                    backgroundColor: "#ffffff",
                    padding: "48px 24px",
                    textAlign: "center",
                    color: "rgba(57, 41, 42, 0.65)",
                  }}
                >
                  {lang === "fr"
                    ? "Aucune publication dans cette catégorie pour le moment. Soyez la première !"
                    : lang === "es"
                    ? "Todavía no hay publicaciones aquí. ¡Sé la primera!"
                    : "No posts in this category yet. Be the first to share!"}
                </div>
              )
            ) : (
              filteredPosts.map((post) => {
                const isReported = reportedPostIds.has(post.id);
                const isReportOpen = openReportPostId === post.id;
                const isReplyOpen = openReplyPostId === post.id;
                const targetPostQuery = searchParams?.get("post");
                const isHighlighted = (highlightedPostId === post.id) || (targetPostQuery === post.id) || (targetPostQuery === post.slug);

                return (
                  <article
                    key={post.id}
                    id={`post-${post.id}`}
                    data-post-id={post.id}
                    style={{
                      border: isHighlighted ? "2px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.18)",
                      borderRadius: "8px",
                      backgroundColor: isHighlighted ? "#fffdfa" : "#ffffff",
                      boxShadow: isHighlighted ? "0 4px 20px rgba(123, 31, 44, 0.14)" : "none",
                      padding: "22px 24px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "14px",
                      transition: "border 0.25s ease, box-shadow 0.25s ease",
                      position: "relative",
                    }}
                  >
                    {/* Highlighted Banner */}
                    {isHighlighted && (
                      <div
                        style={{
                          backgroundColor: "rgba(123, 31, 44, 0.08)",
                          border: "1px solid rgba(123, 31, 44, 0.2)",
                          borderRadius: "4px",
                          padding: "6px 12px",
                          fontSize: "12.5px",
                          color: "var(--color-accent)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontFamily: "'Lora', Georgia, serif",
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <span>✦</span>
                          <span style={{ fontWeight: 600 }}>
                            {lang === "fr"
                              ? "Publication partagée"
                              : lang === "es"
                              ? "Publicación compartida"
                              : "Shared publication"}
                          </span>
                        </span>
                        <Link
                          href="/forum"
                          style={{
                            fontSize: "12px",
                            color: "rgba(57, 41, 42, 0.7)",
                            textDecoration: "underline",
                          }}
                        >
                          {lang === "fr" ? "Voir tout le fil" : lang === "es" ? "Ver todo el muro" : "View all posts"}
                        </Link>
                      </div>
                    )}

                    {/* Post Header */}
                    <div style={{ display: "flex", gap: "13px", alignItems: "flex-start", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", gap: "13px", alignItems: "flex-start", flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            flex: "none",
                            width: "40px",
                            height: "40px",
                            borderRadius: "50%",
                            backgroundColor: post.isAnonymous ? "rgba(57, 41, 42, 0.08)" : "rgba(123, 31, 44, 0.08)",
                            border: "1px solid rgba(57, 41, 42, 0.2)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontFamily: "'Cormorant Garamond', Georgia, serif",
                            fontWeight: 600,
                            fontSize: "16px",
                            color: post.isAnonymous ? "rgba(57, 41, 42, 0.75)" : "var(--color-accent)",
                          }}
                        >
                          {post.initial}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "baseline" }}>
                            {post.isAnonymous ? (
                              <span style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "16.5px" }}>
                                {post.author}
                              </span>
                            ) : (
                              <Link
                                href={currentUser && post.authorPersonId && currentUser.id !== post.authorPersonId ? `/account?tab=messages&user=${post.authorPersonId}` : "#"}
                                onClick={(e) => {
                                  if (!currentUser || !post.authorPersonId || currentUser.id === post.authorPersonId) {
                                    e.preventDefault();
                                  }
                                }}
                                style={{
                                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                                  fontWeight: 600,
                                  fontSize: "16.5px",
                                  color: "#39292a",
                                  textDecoration: currentUser && post.authorPersonId && currentUser.id !== post.authorPersonId ? "underline" : "none",
                                  cursor: currentUser && post.authorPersonId && currentUser.id !== post.authorPersonId ? "pointer" : "default",
                                }}
                                title={currentUser && post.authorPersonId && currentUser.id !== post.authorPersonId ? (lang === "fr" ? "Envoyer un message privé" : lang === "es" ? "Enviar mensaje privado" : "Send private message") : undefined}
                              >
                                {post.author}
                              </Link>
                            )}

                            {/* Author Badges */}
                            {post.authorBadges && post.authorBadges.map((badge, bIdx) => (
                              <span
                                key={bIdx}
                                style={{
                                  fontSize: "10px",
                                  letterSpacing: "0.05em",
                                  textTransform: "uppercase",
                                  color: "var(--color-accent)",
                                  backgroundColor: "rgba(123, 31, 44, 0.08)",
                                  border: "1px solid rgba(123, 31, 44, 0.25)",
                                  borderRadius: "10px",
                                  padding: "1px 7px",
                                  fontWeight: 600,
                                }}
                              >
                                {badge}
                              </span>
                            ))}

                            {post.isExpert && (
                              <span
                                style={{
                                  fontSize: "10.5px",
                                  letterSpacing: "0.08em",
                                  textTransform: "uppercase",
                                  color: "#5c4708",
                                  border: "1px solid rgba(201, 162, 39, 0.55)",
                                  borderRadius: "10px",
                                  padding: "2px 8px",
                                }}
                              >
                                Partner expert
                              </span>
                            )}
                            <span style={{ fontSize: "13px", color: "rgba(57, 41, 42, 0.65)" }}>{post.meta}</span>
                          </div>

                          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center", marginTop: "4px" }}>
                            {(post.topics && post.topics.length > 0 ? post.topics : [post.topic]).map((tId) => (
                              <span
                                key={tId}
                                style={{
                                  fontSize: "11px",
                                  letterSpacing: "0.06em",
                                  textTransform: "uppercase",
                                  color: tId === "for_sale" ? "var(--color-accent)" : "rgba(57, 41, 42, 0.75)",
                                  backgroundColor: tId === "for_sale" ? "rgba(123, 31, 44, 0.07)" : "rgba(57, 41, 42, 0.05)",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontWeight: tId === "for_sale" ? 600 : 500,
                                }}
                              >
                                {getTopicLabel(tId)}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Header Actions: Share & ⋯ Menu */}
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", position: "relative" }}>
                        <button
                          type="button"
                          onClick={() => handleSharePost(post)}
                          aria-label={lang === "fr" ? "Partager la publication" : lang === "es" ? "Compartir publicación" : "Share publication"}
                          title={lang === "fr" ? "Partager la publication" : lang === "es" ? "Compartir publicación" : "Share publication"}
                          style={{
                            flex: "none",
                            border: "1px solid rgba(57, 41, 42, 0.16)",
                            backgroundColor: copiedPostId === post.id ? "rgba(123, 31, 44, 0.08)" : "#fdfbf8",
                            color: copiedPostId === post.id ? "var(--color-accent)" : "rgba(57, 41, 42, 0.75)",
                            borderRadius: "20px",
                            padding: "5px 10px",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "12px",
                            fontFamily: "'Lora', Georgia, serif",
                            transition: "all 0.18s ease",
                          }}
                        >
                          {copiedPostId === post.id ? (
                            <>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="12" height="12">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                              <span style={{ fontWeight: 600 }}>{lang === "fr" ? "Copié !" : lang === "es" ? "¡Copiado!" : "Copied!"}</span>
                            </>
                          ) : (
                            <>
                              <ShareIcon size={12} color="currentColor" />
                              <span>{lang === "fr" ? "Partager" : lang === "es" ? "Compartir" : "Share"}</span>
                            </>
                          )}
                        </button>

                        {/* Post ⋯ Menu Button (§12 / GZ-01) */}
                        <div style={{ position: "relative" }}>
                          <button
                            type="button"
                            onClick={() => setOpenMenuPostId(openMenuPostId === post.id ? null : post.id)}
                            aria-label="More options"
                            style={{
                              width: "30px",
                              height: "30px",
                              borderRadius: "50%",
                              border: "1px solid rgba(57, 41, 42, 0.16)",
                              backgroundColor: openMenuPostId === post.id ? "rgba(57, 41, 42, 0.08)" : "#fdfbf8",
                              color: "#39292a",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "16px",
                              fontWeight: "bold",
                              lineHeight: 1,
                            }}
                          >
                            ⋯
                          </button>

                          {/* Dropdown Menu */}
                          {openMenuPostId === post.id && (
                            <div
                              style={{
                                position: "absolute",
                                right: 0,
                                top: "36px",
                                width: "210px",
                                backgroundColor: "#ffffff",
                                borderRadius: "8px",
                                boxShadow: "0 6px 24px rgba(57, 41, 42, 0.18)",
                                border: "1px solid rgba(57, 41, 42, 0.12)",
                                padding: "6px 0",
                                zIndex: 50,
                                display: "flex",
                                flexDirection: "column",
                              }}
                            >
                              {/* Send private message */}
                              {currentUser && !post.isAnonymous && post.authorPersonId && currentUser.id !== post.authorPersonId && (
                                <Link
                                  href={`/account?tab=messages&user=${post.authorPersonId}`}
                                  onClick={() => setOpenMenuPostId(null)}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    padding: "8px 14px",
                                    fontSize: "13px",
                                    color: "#39292a",
                                    textDecoration: "none",
                                    borderBottom: "1px solid rgba(57, 41, 42, 0.06)",
                                  }}
                                >
                                  ✉️ {lang === "fr" ? "Envoyer un message privé" : lang === "es" ? "Enviar mensaje privado" : "Send private message"}
                                </Link>
                              )}

                              {/* Save / Unsave */}
                              <button
                                type="button"
                                onClick={() => {
                                  handleToggleSave(post.id);
                                  setOpenMenuPostId(null);
                                }}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  padding: "8px 14px",
                                  fontSize: "13px",
                                  color: "#39292a",
                                  border: "none",
                                  backgroundColor: "transparent",
                                  cursor: "pointer",
                                  textAlign: "left",
                                  width: "100%",
                                }}
                              >
                                🔖 {post.isSaved
                                  ? (lang === "fr" ? "Retirer des enregistrés" : lang === "es" ? "Quitar de guardados" : "Remove from saved")
                                  : (lang === "fr" ? "Enregistrer la publication" : lang === "es" ? "Guardar publicación" : "Save publication")}
                              </button>

                              {/* Follow / Unfollow replies */}
                              {currentUser && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setOpenMenuPostId(null);
                                    await toggleFollowPostAction(post.id);
                                    setPosts((prev) =>
                                      prev.map((p) => (p.id === post.id ? { ...p, isFollowing: !p.isFollowing } : p))
                                    );
                                  }}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    padding: "8px 14px",
                                    fontSize: "13px",
                                    color: "#39292a",
                                    border: "none",
                                    backgroundColor: "transparent",
                                    cursor: "pointer",
                                    textAlign: "left",
                                    width: "100%",
                                  }}
                                >
                                  🔔 {post.isFollowing
                                    ? (lang === "fr" ? "Ne plus suivre les réponses" : lang === "es" ? "Dejar de seguir respuestas" : "Unfollow replies")
                                    : (lang === "fr" ? "Suivre les réponses" : lang === "es" ? "Seguir respuestas" : "Follow replies")}
                                </button>
                              )}

                              {/* Change topics (Author or Admin) */}
                              {(currentUser && (currentUser.id === post.authorPersonId || currentUser.role === "admin")) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPostId(null);
                                    setTopicsModalPost(post);
                                    setTopicsSelection(post.topics && post.topics.length > 0 ? [...post.topics] : [post.topic]);
                                  }}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    padding: "8px 14px",
                                    fontSize: "13px",
                                    color: "#39292a",
                                    border: "none",
                                    backgroundColor: "transparent",
                                    cursor: "pointer",
                                    textAlign: "left",
                                    width: "100%",
                                    borderTop: "1px solid rgba(57, 41, 42, 0.06)",
                                  }}
                                >
                                  🏷️ {lang === "fr" ? "Changer les thèmes" : lang === "es" ? "Cambiar temas" : "Change topics"}
                                </button>
                              )}

                              {/* Report */}
                              {currentUser && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPostId(null);
                                    setOpenReportPostId(post.id);
                                  }}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    padding: "8px 14px",
                                    fontSize: "13px",
                                    color: "#a12c2c",
                                    border: "none",
                                    backgroundColor: "transparent",
                                    cursor: "pointer",
                                    textAlign: "left",
                                    width: "100%",
                                    borderTop: "1px solid rgba(57, 41, 42, 0.06)",
                                  }}
                                >
                                  ⚠️ {lang === "fr" ? "Signaler la publication" : lang === "es" ? "Denunciar publicación" : "Report publication"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Post Body */}
                    <p style={{ fontSize: "15.5px", lineHeight: 1.65, color: "#39292a", margin: 0, whiteSpace: "pre-wrap" }}>
                      {post.body}
                    </p>

                    {/* For Sale Banner (§13 / FS-01) */}
                    {(post.topic === "for_sale" || (post.topics && post.topics.includes("for_sale"))) && (
                      <div
                        style={{
                          backgroundColor: "#fcf8f2",
                          border: "1px dashed rgba(123, 31, 44, 0.3)",
                          borderRadius: "6px",
                          padding: "8px 12px",
                          fontSize: "12.5px",
                          color: "var(--color-accent)",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          fontFamily: "'Lora', Georgia, serif",
                        }}
                      >
                        <span>🏷️</span>
                        <span>
                          <strong>{lang === "fr" ? "À vendre :" : lang === "es" ? "En venta :" : "For sale:"}</strong>{" "}
                          {lang === "fr"
                            ? "Envoyez-lui un message privé ou suivez son lien Vinted."
                            : lang === "es"
                            ? "Escríbele por mensaje privado o sigue su enlace de Vinted."
                            : "Message her or follow her Vinted link."}
                        </span>
                      </div>
                    )}

                    {/* Photos (with Lightbox click handler §12 / GZ-04) */}
                    {post.hasPhotos && (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: post.photoGrid,
                          gap: "8px",
                          borderRadius: "6px",
                          overflow: "hidden",
                        }}
                      >
                        {post.photos.map((url, pIdx) => (
                          <div
                            key={pIdx}
                            onClick={() => setLightbox({ photos: post.photos, index: pIdx })}
                            role="button"
                            tabIndex={0}
                            aria-label={`View photo ${pIdx + 1} of ${post.photos.length}`}
                            style={{
                              width: "100%",
                              height: post.photos.length === 1 ? "240px" : "160px",
                              backgroundImage: `url(${url})`,
                              backgroundSize: "cover",
                              backgroundPosition: "center",
                              borderRadius: "4px",
                              border: "1px solid rgba(57, 41, 42, 0.12)",
                              cursor: "zoom-in",
                              transition: "transform 0.15s ease",
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Post Action Footer */}
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "18px",
                        alignItems: "center",
                        paddingTop: "12px",
                        borderTop: "1px solid rgba(57, 41, 42, 0.12)",
                      }}
                    >
                      {/* Heart Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleHeart(post.id)}
                        style={{
                          border: "none",
                          backgroundColor: "transparent",
                          padding: 0,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontFamily: "'Lora', Georgia, serif",
                          fontSize: "13.5px",
                          color: post.isHearted ? "var(--color-accent)" : "rgba(57, 41, 42, 0.72)",
                        }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill={post.isHearted ? "var(--color-accent)" : "none"}
                          stroke="currentColor"
                          strokeWidth="1.7"
                          width="16"
                          height="16"
                        >
                          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                        <span>{post.heartsCount}</span>
                      </button>

                      {/* Reply Toggle */}
                      <button
                        type="button"
                        onClick={() => setOpenReplyPostId(isReplyOpen ? null : post.id)}
                        style={{
                          border: "none",
                          backgroundColor: "transparent",
                          padding: 0,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontFamily: "'Lora', Georgia, serif",
                          fontSize: "13.5px",
                          color: "rgba(57, 41, 42, 0.72)",
                        }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" width="16" height="16">
                          <path d="M21 11.5a8.38 8.38 0 0 1-9 8.5 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.2A8.38 8.38 0 0 1 4 11.5 8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z" />
                        </svg>
                        <span>
                          {post.repliesCount === 0
                            ? (lang === "fr" ? "Répondre" : lang === "es" ? "Responder" : "Reply")
                            : `${post.repliesCount} ${post.repliesCount === 1 ? (lang === "fr" ? "réponse" : lang === "es" ? "respuesta" : "reply") : (lang === "fr" ? "réponses" : lang === "es" ? "respuestas" : "replies")}`}
                        </span>
                      </button>

                      {/* Save Button (Private bookmark) */}
                      <button
                        type="button"
                        onClick={() => handleToggleSave(post.id)}
                        style={{
                          border: "none",
                          backgroundColor: "transparent",
                          padding: 0,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontFamily: "'Lora', Georgia, serif",
                          fontSize: "13.5px",
                          color: post.isSaved ? "var(--color-accent)" : "rgba(57, 41, 42, 0.72)",
                          transition: "color 0.15s ease",
                        }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill={post.isSaved ? "var(--color-accent)" : "none"}
                          stroke="currentColor"
                          strokeWidth="1.7"
                          width="16"
                          height="16"
                        >
                          <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
                        </svg>
                        <span>
                          {post.isSaved
                            ? (lang === "fr" ? "Enregistré" : lang === "es" ? "Guardado" : "Saved")
                            : (lang === "fr" ? "Enregistrer" : lang === "es" ? "Guardar" : "Save")}
                        </span>
                      </button>

                      {/* Share Button (Action Footer) */}
                      <button
                        type="button"
                        onClick={() => handleSharePost(post)}
                        style={{
                          border: "none",
                          backgroundColor: "transparent",
                          padding: 0,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontFamily: "'Lora', Georgia, serif",
                          fontSize: "13.5px",
                          color: copiedPostId === post.id ? "var(--color-accent)" : "rgba(57, 41, 42, 0.72)",
                          transition: "color 0.15s ease",
                        }}
                      >
                        {copiedPostId === post.id ? (
                          <>
                            <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.2" width="16" height="16">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                            <span style={{ color: "var(--color-accent)", fontWeight: 600 }}>
                              {lang === "fr" ? "Lien copié !" : lang === "es" ? "¡Copiado!" : "Copied!"}
                            </span>
                          </>
                        ) : (
                          <>
                            <ShareIcon size={16} color="currentColor" />
                            <span>{lang === "fr" ? "Partager" : lang === "es" ? "Compartir" : "Share"}</span>
                          </>
                        )}
                      </button>

                      <div style={{ fontSize: "13px", color: "rgba(57, 41, 42, 0.6)", marginLeft: "auto", display: "flex", alignItems: "center", gap: "10px" }}>
                        {post.seenCount !== undefined && post.seenCount > 0 && (
                          <span title={lang === "fr" ? `Vu par ${post.seenCount} membre(s)` : lang === "es" ? `Visto por ${post.seenCount} miembro(s)` : `Seen by ${post.seenCount} member(s)`}>
                            👁️ {post.seenCount}
                          </span>
                        )}
                        <span>{post.neighbourhood}</span>
                      </div>

                      {/* Report Toggle (Only shown when signed in) */}
                      {!isReported && currentUser && (
                        <button
                          type="button"
                          onClick={() => setOpenReportPostId(isReportOpen ? null : post.id)}
                          style={{
                            border: "none",
                            backgroundColor: "transparent",
                            padding: 0,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "12.5px",
                            color: "rgba(57, 41, 42, 0.55)",
                          }}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" width="13" height="13">
                            <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                            <path d="M4 22v-7" />
                          </svg>
                          <span>{lang === "fr" ? "Signaler" : lang === "es" ? "Denunciar" : "Report"}</span>
                        </button>
                      )}
                      {isReported && (
                        <span style={{ fontSize: "12px", color: "#3b5e04" }}>
                          ✓ {lang === "fr" ? "Signalé" : lang === "es" ? "Denunciado" : "Reported"}
                        </span>
                      )}
                    </div>

                    {/* Login / Register Prompt for liking or saving without session */}
                    {loginPrompt?.postId === post.id && !currentUser && (
                      <div
                        style={{
                          backgroundColor: "rgba(123, 31, 44, 0.08)",
                          border: "1px solid rgba(123, 31, 44, 0.25)",
                          borderRadius: "6px",
                          padding: "10px 14px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "12px",
                          fontSize: "13.5px",
                          color: "var(--color-accent)",
                        }}
                      >
                        <span style={{ fontFamily: "'Lora', Georgia, serif" }}>
                          {loginPrompt.action === "save"
                            ? lang === "fr"
                              ? "Ouvrez un compte gratuit pour enregistrer des publications."
                              : lang === "es"
                              ? "Abre una cuenta gratuita para guardar publicaciones."
                              : "Open a free account to save posts."
                            : lang === "fr"
                            ? "Veuillez vous connecter pour aimer."
                            : lang === "es"
                            ? "Inicia sesión para dar me gusta."
                            : "Please log in to like."}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <Link
                            href={
                              loginPrompt.action === "save"
                                ? "/account/login?redirect=/forum&mode=register"
                                : "/account/login?redirect=/forum"
                            }
                            style={{
                              fontFamily: "'Cormorant Garamond', Georgia, serif",
                              fontWeight: 600,
                              fontSize: "15px",
                              color: "var(--color-accent)",
                              textDecoration: "underline",
                              textUnderlineOffset: "2px",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {loginPrompt.action === "save"
                              ? lang === "fr"
                                ? "Ouvrir un compte gratuit →"
                                : lang === "es"
                                ? "Abrir cuenta gratuita →"
                                : "Open a free account →"
                              : lang === "fr"
                              ? "Connexion →"
                              : lang === "es"
                              ? "Acceder →"
                              : "Sign in →"}
                          </Link>
                          <button
                            type="button"
                            onClick={() => setLoginPrompt(null)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "var(--color-accent)",
                              fontSize: "18px",
                              cursor: "pointer",
                              padding: "0 4px",
                              lineHeight: 1,
                            }}
                            aria-label="Close"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Report Dialog Accordion */}
                    {isReportOpen && (
                      <div
                        style={{
                          border: "1px solid rgba(153, 56, 66, 0.3)",
                          backgroundColor: "rgba(153, 56, 66, 0.04)",
                          borderRadius: "6px",
                          padding: "12px 14px",
                        }}
                      >
                        <div style={{ fontSize: "13px", color: "#39292a", marginBottom: "8px" }}>
                          {lang === "fr"
                            ? "Quel est le problème avec cette publication ? Une hôtesse lit chaque signalement le jour même."
                            : lang === "es"
                            ? "¿Qué ocurre con esta publicación? Una anfitriona revisa cada reporte el mismo día."
                            : "What is wrong with this post? A host reads every report the same day."}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "7px" }}>
                          {REPORT_REASONS.map((r) => {
                            const rLabel = lang === "fr" ? r.labelFr : lang === "es" ? r.labelEs : r.labelEn;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => handleReport(post.id, r.id)}
                                style={{
                                  border: "1px solid rgba(153, 56, 66, 0.4)",
                                  backgroundColor: "#ffffff",
                                  color: "#993842",
                                  borderRadius: "14px",
                                  padding: "6px 12px",
                                  fontFamily: "'Lora', Georgia, serif",
                                  fontSize: "12.5px",
                                  cursor: "pointer",
                                }}
                              >
                                {rLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Replies Thread Accordion */}
                    {isReplyOpen && (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "14px",
                          borderTop: "1px solid rgba(57, 41, 42, 0.12)",
                          paddingTop: "14px",
                        }}
                      >
                        {post.replies.map((reply) => (
                          <div key={reply.id} style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                            <div
                              style={{
                                flex: "none",
                                width: "30px",
                                height: "30px",
                                borderRadius: "50%",
                                backgroundColor: "rgba(57, 41, 42, 0.08)",
                                border: "1px solid rgba(57, 41, 42, 0.18)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontFamily: "'Cormorant Garamond', Georgia, serif",
                                fontWeight: 600,
                                fontSize: "13px",
                                color: "#39292a",
                              }}
                            >
                              {reply.initial}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "baseline" }}>
                                <span style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "14.5px" }}>
                                  {reply.author}
                                </span>
                                {reply.isExpert && (
                                  <span style={{ fontSize: "10px", color: "#5c4708", border: "1px solid rgba(201,162,39,0.5)", borderRadius: "8px", padding: "1px 6px" }}>
                                    Partner expert
                                  </span>
                                )}
                                <span style={{ fontSize: "12px", color: "rgba(57, 41, 42, 0.6)" }}>{reply.meta}</span>
                                {reply.neighbourhood && (
                                  <span style={{ fontSize: "12px", color: "rgba(57, 41, 42, 0.6)" }}>
                                    · {reply.neighbourhood}
                                  </span>
                                )}
                              </div>
                              <p style={{ fontSize: "14.5px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.85)", margin: "4px 0 0" }}>
                                {reply.body}
                              </p>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "4px" }}>
                                <button
                                  type="button"
                                  onClick={() => handleToggleReplyHeart(post.id, reply.id)}
                                  style={{
                                    background: "none",
                                    border: "none",
                                    padding: "2px 4px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    fontSize: "12px",
                                    color: reply.isHearted ? "var(--color-accent)" : "rgba(57, 41, 42, 0.6)",
                                    cursor: "pointer",
                                    fontFamily: "'Lora', Georgia, serif",
                                  }}
                                  aria-label="Like reply"
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    fill={reply.isHearted ? "var(--color-accent)" : "none"}
                                    stroke={reply.isHearted ? "var(--color-accent)" : "currentColor"}
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    width="13"
                                    height="13"
                                  >
                                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                                  </svg>
                                  <span>{reply.heartsCount || 0}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}

                        {/* Reply Input */}
                        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", marginTop: "4px" }}>
                          <input
                            type="text"
                            value={replyDrafts[post.id] || ""}
                            onChange={(e) => setReplyDrafts({ ...replyDrafts, [post.id]: e.target.value })}
                            placeholder={
                              lang === "fr"
                                ? "Dites quelque chose de bienveillant ou d'utile…"
                                : lang === "es"
                                ? "Di algo amable o útil…"
                                : "Say something kind or useful…"
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSendReply(post.id);
                            }}
                            style={{
                              flex: "1 1 200px",
                              border: "1px solid rgba(57, 41, 42, 0.2)",
                              borderRadius: "6px",
                              backgroundColor: "#fdf8f2",
                              padding: "9px 12px",
                              fontFamily: "'Lora', Georgia, serif",
                              fontSize: "14px",
                              color: "#39292a",
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSendReply(post.id)}
                            style={{
                              border: "1px solid #7b1f2c",
                              backgroundColor: "transparent",
                              color: "var(--color-accent)",
                              borderRadius: "4px",
                              padding: "8px 16px",
                              fontFamily: "'Cormorant Garamond', Georgia, serif",
                              fontWeight: 600,
                              fontSize: "14.5px",
                              cursor: "pointer",
                            }}
                          >
                            {lang === "fr" ? "Répondre" : lang === "es" ? "Responder" : "Reply"}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Right Sidebar Column */}
        <aside style={{ flex: "1 1 280px", minWidth: 0, width: "100%", maxWidth: "100%", display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Talked About This Week Module */}
          <div style={{ border: "1px solid rgba(57, 41, 42, 0.18)", borderRadius: "8px", backgroundColor: "#ffffff", padding: "22px", boxShadow: "0 2px 8px rgba(57, 41, 42, 0.04)" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "20px", marginBottom: "14px", color: "#39292a" }}>
              {lang === "fr" ? "Discuté cette semaine" : lang === "es" ? "Hablado esta semana" : "Talked about this week"}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {(trendingTopics && trendingTopics.length > 0
                ? trendingTopics.map((t) => ({
                    tagEn: t.label,
                    tagEs: TOPICS.find((x) => x.id === t.topic)?.labelEs || t.label,
                    tagFr: TOPICS.find((x) => x.id === t.topic)?.labelFr || t.label,
                    topicId: t.topic,
                  }))
                : [
                    { tagEn: "Sleep regression at 4 months", tagEs: "Regresión de sueño a los 4 meses", tagFr: "Régression du sommeil à 4 mois", topicId: "sleep" },
                    { tagEn: "Nursery lists for 2027", tagEs: "Lista de guarderías 2027", tagFr: "Inscriptions crèches 2027", topicId: "schools" },
                    { tagEn: "Pelvic floor physios", tagEs: "Fisio de suelo pélvico", tagFr: "Kinés rééducation périnéale", topicId: "postpartum" },
                    { tagEn: "Winter walks", tagEs: "Paseos de invierno", tagFr: "Balades d'hiver", topicId: "friends" },
                    { tagEn: "Going back at 80%", tagEs: "Volver al 80%", tagFr: "Reprise à 80%", topicId: "work" },
                    { tagEn: "Feeding in public", tagEs: "Lactancia en público", tagFr: "Allaitement en public", topicId: "feeding" },
                  ]
              ).map((item, idx) => {
                const isActive = selectedFilter === item.topicId || customTagFilter === item.tagEn;
                const tagLabel = lang === "fr" ? item.tagFr : lang === "es" ? item.tagEs : item.tagEn;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (selectedFilter === item.topicId) {
                        setCustomTagFilter(null);
                        handleFilterClick("all");
                      } else {
                        setCustomTagFilter(item.tagEn);
                        handleFilterClick(item.topicId);
                      }
                    }}
                    style={{
                      border: isActive ? "1px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.22)",
                      backgroundColor: isActive ? "rgba(123, 31, 44, 0.08)" : "#ffffff",
                      color: isActive ? "var(--color-accent)" : "#39292a",
                      borderRadius: "18px",
                      padding: "6px 14px",
                      fontFamily: "'Lora', Georgia, serif",
                      fontSize: "13px",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      lineHeight: 1.35,
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.borderColor = "var(--color-accent)";
                        e.currentTarget.style.color = "var(--color-accent)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.borderColor = "rgba(57, 41, 42, 0.22)";
                        e.currentTarget.style.color = "#39292a";
                      }
                    }}
                  >
                    {tagLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Eligibility / Welcome Card */}
          <div style={{ border: "1px solid rgba(57, 41, 42, 0.2)", borderRadius: "8px", backgroundColor: "#ffffff", padding: "22px" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "18px", marginBottom: "10px" }}>
              {isUserSignedIn
                ? (lang === "fr" ? "Venez en parler en vrai" : lang === "es" ? "Tráelo al encuentro" : "Bring it to the room")
                : (lang === "fr" ? "Lecture libre. Publication gratuite." : lang === "es" ? "Lectura abierta. Publicar es gratis." : "Reading is open. Posting is free.")}
            </div>
            <p style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.74)", margin: "0 0 16px" }}>
              {isUserSignedIn
                ? (lang === "fr"
                    ? "Les meilleures discussions commencent lors d'un événement et se poursuivent ici. Il y a des événements chaque semaine, à partir de 0 crédit."
                    : lang === "es"
                    ? "Los mejores hilos comienzan en un evento y continúan aquí. Hay eventos cada semana, desde 0 créditos."
                    : "The best threads start at an event and carry on here. There are events every week, from 0 credits.")
                : (lang === "fr"
                    ? "Ouvrez un compte gratuit pour publier et répondre, ou réservez un événement et rencontrez les mamans avec qui vous échangez."
                    : lang === "es"
                    ? "Abre una cuenta gratuita para publicar y responder, o reserva un evento y conoce a las madres con las que hablas."
                    : "Open a free account to post and reply, or book an event and meet the mothers you are talking to.")}
            </p>
            <Link
              href={isUserSignedIn ? "/events" : "/account/login?redirect=/forum&mode=register"}
              style={{
                border: "1px solid #7b1f2c",
                color: "var(--color-accent)",
                borderRadius: "4px",
                padding: "9px 16px",
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontWeight: 600,
                fontSize: "14.5px",
                textDecoration: "none",
                display: "inline-block",
                transition: "all 0.15s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "rgba(123, 31, 44, 0.08)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "transparent";
              }}
            >
              {isUserSignedIn
                ? (lang === "fr" ? "Voir le programme" : lang === "es" ? "Ver eventos" : "See what is on")
                : (lang === "fr" ? "Ouvrir un compte gratuit" : lang === "es" ? "Abrir cuenta gratuita" : "Open a free account")}
            </Link>
          </div>

          {/* House Rules */}
          <div style={{ border: "1px solid rgba(57, 41, 42, 0.2)", borderRadius: "8px", backgroundColor: "#ffffff", padding: "22px" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "18px", marginBottom: "12px" }}>
              {lang === "fr" ? "Règles de la maison" : lang === "es" ? "Normas de la casa" : "House rules"}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.75)", padding: "8px 0", borderTop: "1px solid rgba(57, 41, 42, 0.1)" }}>
                {lang === "fr" ? "La bienveillance avant tout. Personne n'est ici pour être jugée." : lang === "es" ? "La amabilidad primero. Nadie está aquí para ser corregida." : "Kindness first. Nobody is here to be corrected."}
              </div>
              <div style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.75)", padding: "8px 0", borderTop: "1px solid rgba(57, 41, 42, 0.1)" }}>
                {lang === "fr" ? "Pas de vente aux autres mamans." : lang === "es" ? "Prohibido vender a otras madres." : "No selling to other mothers."}
              </div>
              <div style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.75)", padding: "8px 0", borderTop: "1px solid rgba(57, 41, 42, 0.1)" }}>
                {lang === "fr" ? "Ce qui est partagé ici reste ici." : lang === "es" ? "Lo que se comparte aquí, se queda aquí." : "What is shared here stays here."}
              </div>
              <div style={{ fontSize: "14px", lineHeight: 1.6, color: "rgba(57, 41, 42, 0.75)", padding: "8px 0", borderTop: "1px solid rgba(57, 41, 42, 0.1)" }}>
                {lang === "fr" ? "Les conseils de mamans ne sont pas des avis médicaux." : lang === "es" ? "El consejo de otras madres no es asesoramiento médico." : "Advice from mothers is not medical advice."}
              </div>
            </div>
            <p style={{ fontSize: "12.5px", lineHeight: 1.5, color: "rgba(57, 41, 42, 0.65)", margin: "12px 0 0" }}>
              {lang === "fr"
                ? "Chaque message est lié à un vrai compte, même les anonymes. Signalez tout manquement aux règles et une hôtesse le lira le jour même."
                : lang === "es"
                ? "Cada publicación está vinculada a una cuenta real, incluso las anónimas. Denuncia lo que incumpla las normas y una anfitriona lo revisará el mismo día."
                : "Every post is tied to a real account, even anonymous ones. Report anything that breaks the rules and a host reads it the same day."}
            </p>
          </div>

          {/* After Launch Preview */}
          <div style={{ backgroundColor: "#fdf8ec", border: "1px solid rgba(197, 142, 45, 0.35)", borderRadius: "8px", padding: "20px", marginBottom: "20px" }}>
            <div style={{ fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#5c4708", marginBottom: "6px" }}>
              {lang === "fr" ? "Après le lancement" : lang === "es" ? "Tras el lanzamiento" : "After Launch"}
            </div>
            <div style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "18px", color: "#39292a", marginBottom: "8px" }}>
              {lang === "fr" ? "À huis clos" : lang === "es" ? "A puerta cerrada" : "Behind closed doors"}
            </div>
            <p style={{ fontSize: "13.5px", lineHeight: 1.6, color: "#5c4708", margin: "0 0 12px" }}>
              {lang === "fr"
                ? "Un espace privé réservé aux membres — les discussions intimes hors des moteurs de recherche. Tout ce que vous voyez ici reste accessible."
                : lang === "es"
                ? "Un espacio privado solo para socias — los hilos que nadie quiere que aparezcan en búsquedas. Todo lo que ves aquí sigue siendo abierto."
                : "A private room for members only — the threads nobody wants found in a search. Everything you see here stays open."}
            </p>
            <Link
              href="/membership"
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontWeight: 600,
                fontSize: "14.5px",
                color: "var(--color-accent)",
                textDecoration: "none",
              }}
            >
              {lang === "fr" ? "Ce que sera l'adhésion →" : lang === "es" ? "Cómo será la membresía →" : "What membership will be →"}
            </Link>
          </div>
        </aside>
      </section>

      {/* Share Modal Dialog */}
      {shareModalPost && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShareModalPost(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(57, 41, 42, 0.48)",
            backdropFilter: "blur(3px)",
            WebkitBackdropFilter: "blur(3px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid rgba(57, 41, 42, 0.16)",
              borderRadius: "12px",
              maxWidth: "460px",
              width: "100%",
              padding: "28px 28px",
              boxShadow: "0 18px 45px rgba(57, 41, 42, 0.22)",
              position: "relative",
            }}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={() => setShareModalPost(null)}
              aria-label="Close"
              style={{
                position: "absolute",
                top: "16px",
                right: "16px",
                border: "none",
                backgroundColor: "transparent",
                cursor: "pointer",
                color: "rgba(57, 41, 42, 0.6)",
                padding: "6px",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2" fill="none">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            {/* Header */}
            <div style={{ marginBottom: "18px" }}>
              <h3
                style={{
                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                  fontSize: "24px",
                  color: "#39292a",
                  margin: "0 0 4px 0",
                  fontWeight: 600,
                }}
              >
                {lang === "fr" ? "Partager la publication" : lang === "es" ? "Compartir publicación" : "Share Publication"}
              </h3>
              <p style={{ margin: 0, fontSize: "13.5px", color: "rgba(57, 41, 42, 0.7)", lineHeight: 1.5 }}>
                {lang === "fr"
                  ? "Partagez ce fil directement avec d'autres mamans ou dans vos groupes WhatsApp."
                  : lang === "es"
                  ? "Comparte este post directamente con otras madres o en tus grupos de WhatsApp."
                  : "Share this conversation directly with other mothers or in your WhatsApp groups."}
              </p>
            </div>

            {/* Post Snippet Preview */}
            <div
              style={{
                backgroundColor: "#fdfbf8",
                border: "1px solid rgba(57, 41, 42, 0.12)",
                borderRadius: "8px",
                padding: "14px 16px",
                marginBottom: "20px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                <span style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600, fontSize: "15px", color: "var(--color-accent)" }}>
                  {shareModalPost.author}
                </span>
                <span style={{ fontSize: "11.5px", letterSpacing: "0.06em", textTransform: "uppercase", color: "rgba(57, 41, 42, 0.6)" }}>
                  · {getTopicLabel(shareModalPost.topic)}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "13.5px",
                  lineHeight: 1.5,
                  color: "#39292a",
                  overflow: "hidden",
                  display: "-webkit-box",
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: "vertical",
                }}
              >
                {shareModalPost.body}
              </p>
            </div>

            {/* WhatsApp Share Button (Primary) */}
            <a
              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                `${shareModalPost.author} in The Forum:\n"${shareModalPost.body.slice(0, 110)}..."\n\n${typeof window !== "undefined" ? window.location.origin : "https://themothers.cc"}/forum/${shareModalPost.slug || shareModalPost.id}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                backgroundColor: "#25D366",
                color: "#ffffff",
                textDecoration: "none",
                fontWeight: 600,
                fontSize: "14.5px",
                padding: "13px 18px",
                borderRadius: "6px",
                marginBottom: "14px",
                fontFamily: "'Lora', Georgia, serif",
                boxShadow: "0 2px 8px rgba(37, 211, 102, 0.28)",
              }}
            >
              <WhatsAppIcon size={20} color="#ffffff" />
              <span>{lang === "fr" ? "Partager sur WhatsApp" : lang === "es" ? "Compartir en WhatsApp" : "Share on WhatsApp"}</span>
            </a>

            {/* Direct Link Row */}
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="text"
                readOnly
                value={`${typeof window !== "undefined" ? window.location.origin : "https://themothers.cc"}/forum/${shareModalPost.slug || shareModalPost.id}`}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  fontSize: "13px",
                  borderRadius: "6px",
                  border: "1px solid rgba(57, 41, 42, 0.2)",
                  backgroundColor: "#fdfbf8",
                  color: "rgba(57, 41, 42, 0.8)",
                  fontFamily: "monospace",
                }}
              />
              <button
                type="button"
                onClick={async () => {
                  const url = `${typeof window !== "undefined" ? window.location.origin : "https://themothers.cc"}/forum/${shareModalPost.slug || shareModalPost.id}`;
                  if (typeof navigator !== "undefined" && navigator.clipboard) {
                    await navigator.clipboard.writeText(url);
                  }
                  setCopiedPostId(shareModalPost.id);
                }}
                style={{
                  border: "none",
                  backgroundColor: copiedPostId === shareModalPost.id ? "#3b5e04" : "var(--color-accent)",
                  color: "#ffffff",
                  padding: "10px 16px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: "13.5px",
                  fontFamily: "'Lora', Georgia, serif",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  transition: "all 0.15s ease",
                }}
              >
                {copiedPostId === shareModalPost.id ? (
                  <>✓ {lang === "fr" ? "Copié !" : lang === "es" ? "¡Copiado!" : "Copied!"}</>
                ) : (
                  <>{lang === "fr" ? "Copier le lien" : lang === "es" ? "Copiar enlace" : "Copy link"}</>
                )}
              </button>
            </div>

            {copiedPostId === shareModalPost.id && (
              <div style={{ marginTop: "10px", textAlign: "center", fontSize: "12.5px", color: "#3b5e04", fontWeight: 500 }}>
                ✓ {lang === "fr" ? "Lien copié dans le presse-papiers !" : lang === "es" ? "¡Enlace copiado al portapapeles!" : "Link copied to clipboard!"}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Modal (§12 / GZ-04) */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setLightbox(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(18, 14, 15, 0.94)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            boxSizing: "border-box",
          }}
        >
          {/* Top Bar with Counter & Close */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "absolute",
              top: "20px",
              left: "20px",
              right: "20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              color: "#ffffff",
              zIndex: 10,
            }}
          >
            <span style={{ fontFamily: "'Lora', Georgia, serif", fontSize: "14px", opacity: 0.85 }}>
              {lightbox.index + 1} / {lightbox.photos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close photo viewer"
              style={{
                border: "none",
                background: "rgba(255, 255, 255, 0.15)",
                color: "#ffffff",
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                cursor: "pointer",
                fontSize: "18px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "background 0.15s ease",
              }}
            >
              ✕
            </button>
          </div>

          {/* Left Arrow */}
          {lightbox.photos.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) => (prev ? { ...prev, index: (prev.index - 1 + prev.photos.length) % prev.photos.length } : null));
              }}
              style={{
                position: "absolute",
                left: "24px",
                top: "50%",
                transform: "translateY(-50%)",
                border: "none",
                background: "rgba(255, 255, 255, 0.2)",
                color: "#ffffff",
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                cursor: "pointer",
                fontSize: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10,
              }}
            >
              ‹
            </button>
          )}

          {/* Current Photo */}
          <img
            src={lightbox.photos[lightbox.index]}
            alt={`Photo ${lightbox.index + 1}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "90vw",
              maxHeight: "82vh",
              objectFit: "contain",
              borderRadius: "6px",
              boxShadow: "0 10px 40px rgba(0,0,0,0.6)",
              userSelect: "none",
            }}
          />

          {/* Right Arrow */}
          {lightbox.photos.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) => (prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null));
              }}
              style={{
                position: "absolute",
                right: "24px",
                top: "50%",
                transform: "translateY(-50%)",
                border: "none",
                background: "rgba(255, 255, 255, 0.2)",
                color: "#ffffff",
                width: "44px",
                height: "44px",
                borderRadius: "50%",
                cursor: "pointer",
                fontSize: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10,
              }}
            >
              ›
            </button>
          )}
        </div>
      )}

      {/* Topics Modal (§12 / GZ-03) */}
      {topicsModalPost && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setTopicsModalPost(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(57, 41, 42, 0.45)",
            zIndex: 999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "10px",
              maxWidth: "460px",
              width: "100%",
              padding: "24px",
              boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: "20px", fontWeight: 600, margin: "0 0 6px 0", color: "#39292a" }}>
                {lang === "fr" ? "Modifier les thèmes" : lang === "es" ? "Cambiar temas" : "Change topics"}
              </h3>
              <p style={{ margin: 0, fontSize: "13px", color: "rgba(57, 41, 42, 0.7)" }}>
                {lang === "fr"
                  ? "Choisissez jusqu'à 3 thèmes pertinents pour votre publication."
                  : lang === "es"
                  ? "Elige hasta 3 temas relevantes para tu publicación."
                  : "Choose up to 3 relevant topics for your post."}
              </p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", maxHeight: "240px", overflowY: "auto", padding: "4px 0" }}>
              {TOPICS.filter((t) => t.id !== "all" && t.id !== "saved").map((topic) => {
                const isSelected = topicsSelection.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setTopicsSelection((prev) => prev.filter((id) => id !== topic.id));
                      } else {
                        if (topicsSelection.length < 3) {
                          setTopicsSelection((prev) => [...prev, topic.id]);
                        }
                      }
                    }}
                    style={{
                      border: isSelected ? "1.5px solid #7b1f2c" : "1px solid rgba(57, 41, 42, 0.2)",
                      backgroundColor: isSelected ? "rgba(123, 31, 44, 0.08)" : "#ffffff",
                      color: isSelected ? "var(--color-accent)" : "#39292a",
                      fontWeight: isSelected ? 600 : 400,
                      borderRadius: "20px",
                      padding: "6px 12px",
                      fontSize: "12.5px",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {isSelected ? "✓ " : ""}{topic[lang === "fr" ? "labelFr" : lang === "es" ? "labelEs" : "labelEn"]}
                  </button>
                );
              })}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
              <button
                type="button"
                onClick={() => setTopicsModalPost(null)}
                style={{
                  border: "1px solid rgba(57, 41, 42, 0.2)",
                  backgroundColor: "#ffffff",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  cursor: "pointer",
                  color: "#39292a",
                }}
              >
                {lang === "fr" ? "Annuler" : lang === "es" ? "Cancelar" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={topicsSelection.length === 0}
                onClick={async () => {
                  if (topicsSelection.length === 0) return;
                  await updatePostTopicsAction(topicsModalPost.id, topicsSelection);
                  setPosts((prev) =>
                    prev.map((p) =>
                      p.id === topicsModalPost.id ? { ...p, topic: topicsSelection[0], topics: topicsSelection } : p
                    )
                  );
                  setTopicsModalPost(null);
                }}
                style={{
                  border: "none",
                  backgroundColor: topicsSelection.length > 0 ? "var(--color-accent)" : "rgba(123, 31, 44, 0.4)",
                  color: "#ffffff",
                  padding: "8px 18px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: topicsSelection.length > 0 ? "pointer" : "not-allowed",
                }}
              >
                {lang === "fr" ? "Enregistrer" : lang === "es" ? "Guardar" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
