// Changes:
// - Added server-backed notification cards with infinite Swiper pagination and explicit read/delete actions.
// - Preserved the active notification across tab unmounts and animated page/card layout changes.
// - Separated unread state from danger state: unread now shows a GitHub-style left accent bar
//   on all notifications (danger or normal), replacing the inline title dot.
// - Added `relative` positioning to card for absolute accent bar placement.
// - Added tier-guarded Admin Logs mode with separately cached query and preserved slide position.
"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { A11y, Keyboard, Mousewheel, Scrollbar } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useErrContext } from "@/app/(main)/ErrContext";
import {
  useMutateNotifications,
  useMutateAdminLogs,
  useQueryNotifications,
  useQueryAdminLogs,
} from "@/app/(main)/reactquery";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { notification, userData } from "@/lib/types";

import "swiper/css";
import "swiper/css/scrollbar";

interface NotificationsProps {
  preservedNotificationIdRef: MutableRefObject<number | null>;
  preservedAdminLogIdRef: MutableRefObject<number | null>;
  userData?: userData;
}

interface PendingRestore {
  id: number;
  pageCount: number;
}

function NotificationCardSkeleton() {
  return (
    <div className="glass space-y-3 rounded-xl p-4 skeleton-shimmer">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-1/3" />
    </div>
  );
}

function notificationDate(date: Date) {
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime())
    ? "Date unavailable"
    : parsedDate.toLocaleString();
}

/**
 * Renders notifications or admin logs in a vertical Swiper. Swiping only changes the
 * saved position; read mutations happen exclusively on deliberate user actions.
 */
export default function Notifications({
  preservedNotificationIdRef,
  preservedAdminLogIdRef,
  userData,
}: NotificationsProps) {
  const { setErrBody } = useErrContext();
  const canAccessAdminLogs = (userData?.tier ?? 0) >= 3;
  const [adminLogsMode, setAdminLogsMode] = useState(false);
  const isAdminLogsMode = canAccessAdminLogs && adminLogsMode;

  // If account permissions change while the drawer is open, exit the protected mode
  // and ensure its disabled query/mutation state cannot be reused by the normal feed.
  useEffect(() => {
    if (!canAccessAdminLogs) setAdminLogsMode(false);
  }, [canAccessAdminLogs]);

  const {
    notifications: userNotifications,
    notificationsLoading: userNotificationsLoading,
    notificationsError: userNotificationsError,
    notificationsFetchingNext: userNotificationsFetchingNext,
    notificationsFetchingPrevious: userNotificationsFetchingPrevious,
    fetchNextNotifications: fetchNextUserNotifications,
    fetchPrevNotifications: fetchPrevUserNotifications,
    notificationsRefetch: refetchUserNotifications,
  } = useQueryNotifications();
  const {
    adminLogs,
    adminLogsError,
    adminLogsLoading,
    adminLogsFetchingNext,
    adminLogsFetchingPrevious,
    fetchNextAdminLogs,
    fetchPrevAdminLogs,
    adminLogsRefetch,
  } = useQueryAdminLogs();
  const {
    readNotifications: readUserNotifications,
    deleteNotifications: deleteUserNotifications,
    notificationMutatePending: userMutationPending,
  } = useMutateNotifications();
  const {
    readNotifications: readAdminLogs,
    deleteNotifications: deleteAdminLogs,
    notificationMutatePending: adminMutationPending,
  } = useMutateAdminLogs();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const swiperRef = useRef<SwiperInstance | null>(null);
  const pendingRestoreRef = useRef<PendingRestore | null>(null);

  // User || Admin notifications alternates
  const activePositionRef = isAdminLogsMode
    ? preservedAdminLogIdRef
    : preservedNotificationIdRef;
  const notifications = isAdminLogsMode ? adminLogs : userNotifications;
  const notificationsLoading = isAdminLogsMode
    ? adminLogsLoading
    : userNotificationsLoading;
  const notificationsError = isAdminLogsMode
    ? adminLogsError
    : userNotificationsError;
  const notificationsFetchingNext = isAdminLogsMode
    ? adminLogsFetchingNext
    : userNotificationsFetchingNext;
  const notificationsFetchingPrevious = isAdminLogsMode
    ? adminLogsFetchingPrevious
    : userNotificationsFetchingPrevious;
  const fetchNextNotifications = isAdminLogsMode
    ? fetchNextAdminLogs
    : fetchNextUserNotifications;
  const fetchPrevNotifications = isAdminLogsMode
    ? fetchPrevAdminLogs
    : fetchPrevUserNotifications;
  const notificationsRefetch = isAdminLogsMode
    ? adminLogsRefetch
    : refetchUserNotifications;
  const readNotifications = isAdminLogsMode
    ? readAdminLogs
    : readUserNotifications;
  const deleteNotifications = isAdminLogsMode
    ? deleteAdminLogs
    : deleteUserNotifications;
  const notificationMutatePending = isAdminLogsMode
    ? adminMutationPending
    : userMutationPending;

  const notificationItems = useMemo(
    () => notifications?.pages.flatMap((page) => page.notifications) ?? [],
    [notifications],
  );
  const firstPage = notifications?.pages[0];
  const lastPage = notifications?.pages.at(-1);
  const canLoadPrevious = Boolean(firstPage && !firstPage.noMorePrev);
  const canLoadNext = Boolean(lastPage && !lastPage.noMoreNext);
  const initialSlide = Math.max(
    0,
    notificationItems.findIndex(
      (item) => item.id === activePositionRef.current,
    ),
  );

  const preserveActiveNotification = useCallback(() => {
    const swiper = swiperRef.current;
    if (!swiper || !notificationItems.length) return;

    const active = notificationItems[swiper.realIndex];
    if (active) {
      // Save both the stable ID and current index so pagination can restore the same card,
      // falling back to the nearest slide if that card was deleted while the feed was unmounted.
      activePositionRef.current = active.id;
      pendingRestoreRef.current = {
        id: active.id,
        pageCount: notifications?.pages.length ?? 0,
      };
    }
  }, [notificationItems, notifications?.pages.length, activePositionRef]);

  const loadPrevious = useCallback(async () => {
    if (
      !canLoadPrevious ||
      notificationsFetchingPrevious ||
      notificationMutatePending
    ) {
      return;
    }

    preserveActiveNotification();
    await fetchPrevNotifications();
  }, [
    canLoadPrevious,
    fetchPrevNotifications,
    notificationsFetchingPrevious,
    notificationMutatePending,
    preserveActiveNotification,
  ]);

  const loadNext = useCallback(async () => {
    if (
      !canLoadNext ||
      notificationsFetchingNext ||
      notificationMutatePending
    ) {
      return;
    }

    preserveActiveNotification();
    await fetchNextNotifications();
  }, [
    canLoadNext,
    fetchNextNotifications,
    notificationsFetchingNext,
    notificationMutatePending,
    preserveActiveNotification,
  ]);

  // Restore position to the same item after page prepend/append; fall back to the
  // nearest remaining slide if that item was deleted while the feed was unmounted.
  useLayoutEffect(() => {
    const swiper = swiperRef.current;
    if (!swiper || !notificationItems.length) return;

    const pendingRestore = pendingRestoreRef.current;
    if (
      pendingRestore &&
      (notifications?.pages.length ?? 0) <= pendingRestore.pageCount
    ) {
      return;
    }

    swiper.update();
    const desiredId = pendingRestore?.id ?? activePositionRef.current;
    const desiredIndex = desiredId
      ? notificationItems.findIndex((item) => item.id === desiredId)
      : -1;
    const nextIndex =
      desiredIndex >= 0
        ? desiredIndex
        : Math.min(swiper.activeIndex, notificationItems.length - 1);

    swiper.slideTo(nextIndex, 0);
    activePositionRef.current = notificationItems[nextIndex]?.id ?? null;
    pendingRestoreRef.current = null;
  }, [notificationItems, notifications?.pages.length, activePositionRef]);

  // Swiper measures variable-height expanded cards after React updates their content.
  useEffect(() => {
    swiperRef.current?.update();
  }, [expandedId]);

  const showActionError = useCallback(
    (label: string, error: unknown) => {
      setErrBody({
        label,
        msg: error instanceof Error ? error.message : String(error),
      });
    },
    [setErrBody],
  );

  const markRead = useCallback(
    async (item: notification) => {
      if (adminLogsMode && !canAccessAdminLogs) return;
      if (!item.unread || notificationMutatePending) return;

      try {
        await readNotifications({ ids: item.id });
      } catch (error) {
        showActionError("Could not mark notification read", error);
      }
    },
    [
      canAccessAdminLogs,
      adminLogsMode,
      notificationMutatePending,
      readNotifications,
      showActionError,
    ],
  );

  const markAllRead = useCallback(async () => {
    if (adminLogsMode && !canAccessAdminLogs) return;
    if (notificationMutatePending) return;

    try {
      await readNotifications({ readAll: true });
    } catch (error) {
      showActionError("Could not mark notifications read", error);
    }
  }, [
    canAccessAdminLogs,
    adminLogsMode,
    notificationMutatePending,
    readNotifications,
    showActionError,
  ]);

  const deleteNotification = useCallback(
    async (id: number) => {
      if (adminLogsMode && !canAccessAdminLogs) return;
      try {
        await deleteNotifications({ ids: id });
      } catch (error) {
        showActionError("Could not delete notification", error);
      }
    },
    [canAccessAdminLogs, deleteNotifications, adminLogsMode, showActionError],
  );

  const confirmDelete = useCallback(
    (item: notification) => {
      setErrBody({
        label: "Delete notification?",
        msg: `Delete "${item.title}"? This cannot be undone.`,
        fnName: "Delete",
        fn: () => {
          void deleteNotification(item.id);
        },
      });
    },
    [deleteNotification, setErrBody],
  );

  const toggleNotification = useCallback(
    (item: notification) => {
      setExpandedId((current) => (current === item.id ? null : item.id));
      void markRead(item);
    },
    [markRead],
  );

  return (
    <section
      aria-label="Notifications"
      className="flex h-full min-h-0 flex-col gap-3 p-3"
    >
      {canAccessAdminLogs && (
        <div
          role="group"
          aria-label="Notification mode"
          className="flex shrink-0 gap-2"
        >
          <Button
            type="button"
            size="sm"
            variant={isAdminLogsMode ? "outline" : "secondary"}
            className="flex-1"
            aria-pressed={!isAdminLogsMode}
            onClick={() => {
              activePositionRef.current =
                notificationItems[swiperRef.current?.realIndex ?? 0]?.id ??
                activePositionRef.current;
              pendingRestoreRef.current = null;
              setAdminLogsMode(false);
              setExpandedId(null);
            }}
          >
            Notifications
          </Button>
          <Button
            type="button"
            size="sm"
            variant={isAdminLogsMode ? "secondary" : "outline"}
            className="flex-1"
            aria-pressed={isAdminLogsMode}
            onClick={() => {
              if (!canAccessAdminLogs) return;
              activePositionRef.current =
                notificationItems[swiperRef.current?.realIndex ?? 0]?.id ??
                activePositionRef.current;
              pendingRestoreRef.current = null;
              setAdminLogsMode(true);
              setExpandedId(null);
            }}
          >
            Admin Logs
          </Button>
        </div>
      )}

      {notificationItems.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full gap-2"
          onClick={() => void markAllRead()}
          disabled={notificationMutatePending}
        >
          {notificationMutatePending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          Mark all as read
        </Button>
      )}

      {notificationsError && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between gap-2 text-xs">
            <span>{notificationsError.message}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 shrink-0 gap-1 px-2"
              onClick={() => void notificationsRefetch()}
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {notificationsLoading ? (
        <div
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
          aria-label="Loading notifications"
          aria-busy="true"
        >
          <NotificationCardSkeleton />
          <NotificationCardSkeleton />
          <NotificationCardSkeleton />
        </div>
      ) : notificationItems.length === 0 && !notificationsError ? (
        <div className="text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
          <Bell className="h-10 w-10 opacity-40" />
          <p className="text-sm">No notifications</p>
        </div>
      ) : notificationItems.length > 0 ? (
        <>
          {canLoadPrevious && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full shrink-0 gap-2"
              onClick={() => void loadPrevious()}
              disabled={
                notificationsFetchingPrevious || notificationMutatePending
              }
            >
              {notificationsFetchingPrevious && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Load older notifications
            </Button>
          )}

          <motion.div
            layoutScroll
            className="relative min-h-0 flex-1 overflow-hidden"
          >
            <Swiper
              direction="vertical"
              slidesPerView="auto"
              spaceBetween={10}
              initialSlide={initialSlide}
              keyboard={{ enabled: true, onlyInViewport: true }}
              mousewheel={{ forceToAxis: true, releaseOnEdges: true }}
              scrollbar={{ draggable: true }}
              modules={[A11y, Keyboard, Mousewheel, Scrollbar]}
              onSwiper={(swiper) => {
                swiperRef.current = swiper;
                const active = notificationItems[swiper.realIndex];
                activePositionRef.current = active?.id ?? null;
              }}
              // Slide changes only save position; they never mark notifications read.
              onSlideChange={(swiper) => {
                if (pendingRestoreRef.current) return;
                activePositionRef.current =
                  notificationItems[swiper.realIndex]?.id ?? null;
              }}
              onReachBeginning={() => void loadPrevious()}
              onReachEnd={() => void loadNext()}
              key={isAdminLogsMode ? "admin-logs" : "user-notifications"}
              className="h-full min-h-0"
            >
              {notificationItems.map((item) => {
                const expanded = expandedId === item.id;

                return (
                  <SwiperSlide key={item.id} className="!h-auto">
                    <motion.article
                      layout
                      className={`relative overflow-hidden rounded-xl glass ${
                        item.danger
                          ? "glow-destructive"
                          : item.unread
                            ? "glow-primary-subtle"
                            : ""
                      }`}
                    >
                      {/* Unread accent bar (GitHub-style) — independent of danger state */}
                      {item.unread && (
                        <div
                          className="bg-primary absolute top-0 bottom-0 left-0 w-1 rounded-l-xl"
                          aria-hidden="true"
                        />
                      )}
                      <div
                        role="button"
                        tabIndex={0}
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Collapse" : "Expand"} notification: ${item.title}`}
                        onClick={() => toggleNotification(item)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            toggleNotification(item);
                          }
                        }}
                        className="focus-visible:ring-primary cursor-pointer p-3 outline-none focus-visible:ring-2"
                      >
                        <div className="flex items-start gap-2">
                          {item.danger ? (
                            <AlertTriangle className="text-destructive mt-0.5 h-4 w-4 shrink-0" />
                          ) : (
                            <Bell
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                item.unread
                                  ? "text-primary"
                                  : "text-muted-foreground"
                              }`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-medium">
                                {item.title}
                              </h3>
                              {item.unread && (
                                <span className="bg-primary mt-1 h-2 w-2 shrink-0 rounded-full" />
                              )}
                            </div>
                            <p className="text-muted-foreground mt-1 text-[10px]">
                              {notificationDate(item.date)}
                            </p>
                          </div>
                          {expanded ? (
                            <ChevronUp className="text-muted-foreground h-4 w-4 shrink-0" />
                          ) : (
                            <ChevronDown className="text-muted-foreground h-4 w-4 shrink-0" />
                          )}
                        </div>

                        <AnimatePresence initial={false} mode="wait">
                          {expanded ? (
                            <motion.div
                              key="expanded"
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.18 }}
                              className="overflow-hidden"
                            >
                              <p className="text-foreground mt-3 text-sm break-words whitespace-pre-wrap">
                                {item.message}
                              </p>
                              {(item.site || item.cron) && (
                                <div className="text-muted-foreground mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                                  {item.site && <span>Site: {item.site}</span>}
                                  {item.cron && <span>Cron: {item.cron}</span>}
                                </div>
                              )}
                            </motion.div>
                          ) : (
                            <motion.p
                              key="preview"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="text-muted-foreground mt-2 line-clamp-2 text-xs"
                            >
                              {item.message}
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>

                      <div className="border-border/40 flex justify-end gap-1 border-t px-2 py-1">
                        {item.unread && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1 px-2 text-xs"
                            disabled={notificationMutatePending}
                            onClick={() => void markRead(item)}
                            aria-label={`Mark ${item.title} as read`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Read
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive h-8 gap-1 px-2 text-xs"
                          disabled={notificationMutatePending}
                          onClick={() => confirmDelete(item)}
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    </motion.article>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </motion.div>

          {canLoadNext && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full shrink-0 gap-2"
              onClick={() => void loadNext()}
              disabled={notificationsFetchingNext || notificationMutatePending}
            >
              {notificationsFetchingNext && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Load newer notifications
            </Button>
          )}
        </>
      ) : null}
    </section>
  );
}
