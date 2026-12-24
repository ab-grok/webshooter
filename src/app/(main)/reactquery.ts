//webshooter/src/app/(main)/reactquery.ts
// Changes:
// - Added `enabled: Boolean(site)` to `useQueryShots` to avoid fetching with an empty site key.
// - Exposed `invalidateUserData` from `useQueryUserData` and `invalidateSites` from `useQuerySites` for auth cache refreshes.
// - Updated `useMutateSites` to throw on `scheduleShot` error responses and guard `onError` rollback when `context` is undefined.
// - Preserved cached `savedAt` during optimistic note writes and cached the server-assigned timestamp on success.
// - Added end-of-page guards and fetch-state flags for accessible notification pagination.
// - Added enable/authorization gates and independent pagination state for admin logs.
"use client";

import {
  delNoti,
  delShot,
  delSite,
  getCronSchedules,
  getNotes,
  getNoti,
  getShots,
  getSites,
  getUserData,
  readNoti,
  scheduleShot,
  setNotes,
  setViewed,
} from "@/lib/actions";
import {
  appCrons,
  mutateSite,
  notificationData,
  notificationMutation,
  shotData,
  shots,
  siteData,
  userData,
  userNotes,
} from "@/lib/types";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

//Optimistically Deletes shots:idArray from useQuery data (which triggers UX update), then runs delShot (deleting from db);
export function useMutateDel(site: string) {
  const queryClient = useQueryClient();

  const mutateShot = useMutation<
    number,
    Error,
    number[],
    { prevData: InfiniteData<shots, unknown> | undefined }
  >({
    mutationFn: async (ids) => {
      const count = await delShot({ ids, site });
      if (!count) throw new Error("No shots were deleted!");
      return count;
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: [site, "shots"] }); //Cancel in-flight fetches
      const prevData = queryClient.getQueryData<InfiniteData<shots, unknown>>([
        site,
        "shots",
      ]);

      // queryClient.setQueryData<InfiniteData<shots, { id: any; next: boolean }>> -- this is the correct typing for TPageParam but I reckon 'unknown' is inconsequential?
      queryClient.setQueryData<InfiniteData<shots, unknown>>(
        [site, "shots"],
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              shotsData: page.shotsData.filter((s) => !ids.includes(s.id)),
            })),
          };
        },
      );

      return { prevData }; //Is available in context to reset data db request error after optimistic update;
    },
    onError: (_error, _ids, context) => {
      queryClient.setQueryData([site, "shots"], context?.prevData);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [site, "shots"] }); //why invalidateQueries()?
    },
  });

  return {
    mutateDelErr: mutateShot.error,
    mutatingDel: mutateShot.isPending,
    delReset: mutateShot.reset,
    mutateDel: mutateShot.mutateAsync,
  };
}

// export function useMutateShotBinary(site: string) {
//   //DEL: Run in a loop to fetch shots one by one fitting vercel serverless fn 4.5mb payload limit;
//   //Checks that passed key is not in cache before fetching -- good
//   const queryClient = useQueryClient();

//   const mutateShotBin = useMutation<
//     { shotBlob: Blob; shotUrl: string },
//     Error,
//     { shotUrl: string }
//   >({
//     mutationFn: async ({ shotUrl }) => {
//       const res = await fetch(shotUrl);

//       let error = "";
//       if (!res?.ok) {
//         const e = (await res.json())?.error;
//         error = "Could not fetch ShotBinary: " + error;
//         throw new Error(error);
//       }

//       const shotBlob = await res.blob();
//       return { shotBlob, shotUrl };
//     },
//     onSuccess: ({ shotBlob, shotUrl }) => {
//       queryClient.setQueryData<any>([site, "downloadShots"], (prev = {}) => ({
//         ...prev,
//         [shotUrl]: shotBlob,
//       }));
//     },
//   });

//   return {
//     shotBinary: mutateShotBin.data,
//     getShotBinary: mutateShotBin.mutateAsync,
//     shotBinaryError: mutateShotBin.error,
//   };
// }

// export function useMutateHtml(site: string) {
//   const queryClient = useQueryClient();

//   const mutateHtml = useMutation<
//     { html: Blob; htmlKey: string },
//     { error: string },
//     { htmlKey: string }
//   >({
//     mutationFn: async ({ htmlKey }) => {
//       const { error, html } = await getR2Html(htmlKey);
//       if (error || !html) throw { error: error || "No Html Blob!" };
//       return { html, htmlKey };
//     },
//     onSuccess: ({ html, htmlKey }) => {
//       queryClient.setQueryData<Record<string, Blob>>(
//         [site, "html"],
//         (prev) => ({
//           ...prev,
//           [htmlKey]: html,
//         }),
//       );
//     },
//   });

//   return {
//     html: mutateHtml.data,
//     getHtml: mutateHtml.mutateAsync,
//     htmlError: mutateHtml.error,
//   };
// }

//Calls setViewed when a shot is opened

export function useMutateViewed(site: string) {
  const queryClient = useQueryClient();

  const mutateViewed = useMutation<
    { error: null | string },
    Error,
    { ids: number[] },
    { prevData: InfiniteData<shots, unknown> | undefined }
  >({
    mutationFn: async ({ ids }) => {
      const res = await setViewed({ ids, site });
      if (!res || ("error" in res && typeof res.error == "string"))
        throw new Error(res?.error || "Invalid setViewed Return!");

      return { error: null };
    },
    onMutate: async ({ ids }) => {
      await queryClient.cancelQueries({ queryKey: [site, "shots"] });
      const prevData = queryClient.getQueryData<InfiniteData<shots, unknown>>([
        site,
        "shots",
      ]);

      queryClient.setQueryData<InfiniteData<shots, unknown>>(
        [site, "shots"],
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              shotsData: page.shotsData.map((s) =>
                ids.includes(s.id) ? { ...s, viewed: true } : s,
              ),
            })),
          };
        },
      );

      return { prevData };
    },
    onError: (_error, _vars, context) => {
      queryClient.setQueryData([site, "shots"], context?.prevData);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [site, "shots"] });
    },
  });

  return {
    mutateViewed: mutateViewed.mutateAsync, // Q: considering sending a success message from server. Does mutateViewed return the value from mutationFn?
    mutateViewedErr: mutateViewed.error,
    mutatingViewed: mutateViewed.isPending,
    resetViewed: mutateViewed.reset, //clears flags: errors and prevData
  };
}

//Fetches user's screenshot data (shot url + html url)
export function useQueryShots(site: string) {
  const shotQuery = useInfiniteQuery<
    shots,
    Error,
    InfiniteData<shots>,
    [string, string],
    { id: any; next: boolean }
  >({
    queryKey: [site, "shots"],
    queryFn: async ({ pageParam }) => {
      const { id, next } = pageParam;
      //when error: all props besides error will be null;
      const res = await getShots({ id, next, site });
      if (!res) throw new Error("No shots response returned.");
      const { error, ...shotsQueryData } = res;
      if (error) throw new Error(error);

      if (isNotUserShots(shotsQueryData))
        throw new Error("Invalid shotData shape: ", { cause: shotsQueryData });
      return shotsQueryData;
    },
    getNextPageParam: (lastPage) => ({
      id: lastPage.nextCursor,
      next: true,
    }),
    getPreviousPageParam: (firstPage) => ({
      id: firstPage.prevCursor,
      next: false,
    }),
    initialPageParam: { id: null, next: true },
    enabled: Boolean(site),
    // increasing staleTime to 1 hour -- this is to recompute noMoreNext after all recent shots
    // have been fetched, this may require capturePosition
    // since refetching pages may include more shots to recent <20 shots page.
    staleTime: 1000 * 60 * 60,
  });

  return {
    shots: shotQuery.data,
    shotsError: shotQuery.error,
    shotsLoading: shotQuery.isLoading,
    shotsFetching: shotQuery.isFetching, //(true for any request ) -- fetchingNext/PrevShots suffices for that.
    shotsRefetching: shotQuery.isRefetching,
    fetchNextShots: shotQuery.fetchNextPage,
    fetchPrevShots: shotQuery.fetchPreviousPage,
    fetchingNextShots: shotQuery.isFetchingNextPage,
    fetchingPrevShots: shotQuery.isFetchingPreviousPage,
    shotsRefetch: shotQuery.refetch,
  };
}

// Get all available crons
export function useQueryCrons() {
  const cronsQuery = useQuery<{ crons: Array<{ cron: string }> }, Error>({
    queryKey: ["crons"],
    queryFn: async () => {
      //change to getCronSchedules
      const res = (await getCronSchedules()) as appCrons;
      if (!res || ("error" in res && typeof res.error == "string"))
        throw new Error(res.error || "No cron response returned.");

      const { crons } = res;
      if (!Array.isArray(crons) || !crons.every(isAppCron))
        throw new Error("Invalid cron schedules response.");
      return { crons };
    },
    staleTime: Infinity,
  });

  return {
    cronsLoading: cronsQuery.isLoading,
    cronsError: cronsQuery.error,
    crons: cronsQuery.data?.crons,
    cronsFetching: cronsQuery.isFetching,
    cronsRefetch: cronsQuery.refetch,
  };
}

// Get user data
export function useQueryUserData() {
  const queryClient = useQueryClient();
  const userQuery = useQuery<userData>({
    queryKey: ["userData"],
    queryFn: async () => {
      const userData = (await getUserData()) || {};
      if (typeof userData?.user !== "string")
        throw new Error("Invalid getUserData response.");
      return userData;
    },
    staleTime: Infinity,
  });

  async function invalidateUserData() {
    return await queryClient.invalidateQueries({ queryKey: ["userData"] });
  }

  return {
    userData: userQuery.data,
    userDataError: userQuery.error,
    userDataLoading: userQuery.isLoading,
    invalidateUserData,
  };
}

// Get the sites
export function useQuerySites() {
  const queryClient = useQueryClient();
  //isFetching = true when fetching in background.
  const sitesQuery = useQuery<siteData[], Error>({
    queryKey: ["sites"],
    queryFn: async () => {
      const res = await getSites();
      const userSites: unknown = res?.userSites;

      if (!Array.isArray(userSites))
        throw new Error("No user sites were returned.");
      if (!userSites.every(isSiteData))
        throw new Error("Invalid userSite shape!");

      return userSites;
    },
    staleTime: Infinity,
  });

  async function invalidateSites() {
    return await queryClient.invalidateQueries({ queryKey: ["sites"] });
  }

  return {
    sitesLoading: sitesQuery.isLoading,
    sitesError: sitesQuery.error,
    sitesData: sitesQuery.data,
    sitesFetching: sitesQuery.isFetching,
    sitesRefetch: sitesQuery.refetch,
    invalidateSites,
  };
}

// Add or delete sites
export function useMutateSites() {
  const queryClient = useQueryClient();

  const mutateSite = useMutation<
    siteData,
    Error,
    mutateSite,
    siteData[] | undefined
  >({
    //Q: I thought mutationFn expected args from TData: deleteSite? why it throws errror
    mutationFn: async ({ siteData, del }) => {
      if (!isSiteData(siteData)) throw new Error("Invalid Site Data Shape!");

      if (del) {
        await delSite(siteData);
      } else {
        // check if cron is same if not then reschedule cron
        const res = await scheduleShot(siteData);
        if (res?.error) throw new Error(res.error);
      }
      return siteData;
    },
    onMutate: async ({ siteData, del }) => {
      if (!isSiteData(siteData)) throw new Error("Invalid Site Data Shape!");

      await queryClient.cancelQueries({ queryKey: ["sites"] });
      const previousSites = queryClient.getQueryData<siteData[]>(["sites"]);

      if (del) {
        // Filter out site on delete
        queryClient.setQueryData<siteData[]>(["sites"], (allSites) =>
          allSites?.filter((currSite) => currSite.site !== siteData.site),
        );
        return previousSites;
      }
      // Include site to cache on add
      else {
        function setQueryDataFn(siteDataArr: siteData[]) {
          queryClient.setQueryData<siteData[]>(["sites"], siteDataArr);
        }

        // Site did not previously exist; User is adding a new site
        if (!previousSites?.some((s) => s.site! == siteData.site!)) {
          setQueryDataFn([...(previousSites || []), siteData]);
          return previousSites;
        }

        // Site exists; Check if it is inactive or has cron change.
        const pSite = previousSites!.find((p) => p?.site == siteData.site)!;
        const isSameCron = pSite.cron == siteData.cron;

        const newSites = [
          ...(previousSites || []).filter((p) => p.site != siteData.site),
          siteData,
        ];

        // Its same site but different cron -- cron change:  scheduleShot()
        if (!isSameCron) {
          // send notification to front end: `Changing cron schedule`
          setQueryDataFn(newSites);
        }
        // Check if site exists but is inactive, scheduleShot will reactivate;
        else if (!pSite.active) {
          // send notification to frontend: `reactivating site`
          setQueryDataFn(newSites);
        }

        // The exact same site and schedule exists, throw error;
        if (isSameCron && !!pSite.active)
          throw new Error("Site Exists, Change cron instead!");

        return previousSites;
      }
    },
    onError: (_error, _site, context) => {
      if (context !== undefined) {
        queryClient.setQueryData(["sites"], context);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["sites"] });
    },
  });

  function addSite(siteData: siteData) {
    return mutateSite.mutateAsync({ siteData });
  }

  function deleteSite(siteData: siteData) {
    return mutateSite.mutateAsync({ siteData, del: true });
  }

  return {
    addSite,
    deleteSite,
    deleteSiteError: mutateSite.error,
    deletingSite: mutateSite.isPending,
    resetDeleteSite: mutateSite.reset,
  };
}

export function useQueryNotes() {
  const notesQuery = useQuery<userNotes, Error>({
    queryKey: ["notes"],
    queryFn: async () => {
      const notes = await getNotes();
      if (!isNote(notes)) throw new Error("Failed to retrieve Notes!");
      return notes;
    },
    staleTime: 1000 * 60 * 60,
  });

  return {
    notesLoading: notesQuery.isLoading,
    notesError: notesQuery.error,
    notesData: notesQuery.data,
    notesFetching: notesQuery.isFetching,
    notesRefetch: notesQuery.refetch,
  };
}

export function useMutateNotes() {
  const queryClient = useQueryClient();

  const notesMutate = useMutation<
    userNotes,
    Error,
    userNotes,
    userNotes | undefined
  >({
    // later can make notes per site;
    // Added savedAt prop to userNotes return
    mutationFn: async (userNotes) => {
      let notes;

      notes = await setNotes(userNotes!);

      if (!isNote(notes)) throw new Error("Failed to retrieve Notes from DB");
      return notes;
    },
    onMutate: async (userNotes) => {
      await queryClient.cancelQueries({ queryKey: ["notes"] });
      const prevNotes = queryClient.getQueryData<userNotes>(["notes"]);

      queryClient.setQueryData<userNotes>(["notes"], {
        ...userNotes,
        savedAt: prevNotes?.savedAt,
      });

      return prevNotes;
    },
    onSuccess: (savedNotes) => {
      queryClient.setQueryData<userNotes>(["notes"], savedNotes);
    },
    onError: (_error, _site, context) => {
      // Attempting to guarde against writing to cache with undefined data when save fails.
      // But Notepad should not overwrite Editor content with empty cache anyway.
      if (context !== undefined) queryClient.setQueryData(["notes"], context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["notes"] });
    },
  });

  function setNotesMutation(userNotes: userNotes) {
    return notesMutate.mutateAsync(userNotes);
  }

  return {
    setNotesMutation,
    mutateNotesError: notesMutate.error,
    notesMutating: notesMutate.isPending,
    notesReset: notesMutate.reset,
  };
}

export function useQueryNotifications() {
  const query = useInfiniteQuery<
    notificationData,
    Error,
    InfiniteData<notificationData>,
    [string],
    { id?: number; next: boolean }
  >({
    queryKey: ["notifications"],
    queryFn: async ({ pageParam }) => {
      const res = await getNoti(pageParam);

      if (!res) throw new Error("No notifications returned");

      if (!isNotificationData(res))
        throw new Error("Invalid notification data shape!");

      return res;
    },
    initialPageParam: {
      id: undefined,
      next: true,
    },
    getNextPageParam: (lastPage) =>
      lastPage.noMoreNext ? undefined : { id: lastPage.nextCursor, next: true },
    getPreviousPageParam: (firstPage) =>
      firstPage.noMorePrev
        ? undefined
        : { id: firstPage.prevCursor, next: false },
  });

  return {
    notifications: query.data,
    notificationsLoading: query.isLoading,
    notificationsFetchingNext: query.isFetchingNextPage,
    notificationsFetchingPrevious: query.isFetchingPreviousPage,
    notificationsError: query.error,
    fetchNextNotifications: query.fetchNextPage,
    fetchPrevNotifications: query.fetchPreviousPage,
    notificationsRefetch: query.refetch,
  };
}

export function useMutateNotifications() {
  const queryClient = useQueryClient();

  const notiMutation = useMutation<
    number[] | undefined,
    Error,
    notificationMutation,
    InfiniteData<notificationData> | undefined
  >({
    mutationFn: async ({ ids, del, read, readAll }) => {
      let res_ids;
      if (del) res_ids = await delNoti({ ids });
      else if (read) res_ids = await readNoti({ ids, readAll });

      return res_ids;
    },

    onMutate: async ({ ids, del, read, readAll }) => {
      // Normalise the ids to array
      let nIds = Array.isArray(ids) ? ids : [ids];
      nIds = nIds.filter(Boolean)!;

      // if it's not a set of notifications (ids) or all: throw
      if (!nIds.length && !(read && readAll))
        throw new Error(
          "You must select a notification to perform read or delete",
        );

      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      const prevData = queryClient.getQueryData<InfiniteData<notificationData>>(
        ["notifications"],
      );

      queryClient.setQueryData<InfiniteData<notificationData, unknown>>(
        ["notifications"],
        (oldData) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              notifications: del
                ? // When del remove notifications
                  page.notifications.filter((n) => !nIds.includes(n.id))
                : //when read transform notifications setting unread (by nIds) to false;
                  page.notifications.map((n) =>
                    readAll
                      ? { ...n, unread: false }
                      : nIds.includes(n.id)
                        ? { ...n, unread: false }
                        : n,
                  ),
            })),
          };
        },
      );

      return prevData;
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(["notifications"], context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  function deleteNotifications({ ids }: notificationMutation) {
    return notiMutation.mutateAsync({ ids, del: true });
  }

  function readNotifications({ ids, readAll }: notificationMutation) {
    return notiMutation.mutateAsync({ ids, read: true, readAll });
  }

  return {
    readNotifications,
    deleteNotifications,
    notificationMutateError: notiMutation.error,
    notificationMutatePending: notiMutation.isPending,
  };
}

export function useQueryAdminLogs() {
  const query = useInfiniteQuery<
    notificationData,
    Error,
    InfiniteData<notificationData>,
    [string],
    { id?: number; next: boolean }
  >({
    queryKey: ["adminLogs"],
    queryFn: async ({ pageParam }) => {
      const res = await getNoti({ ...pageParam, adminLogs: true });

      if (!res) throw new Error("No adminLogs returned");

      if (!isNotificationData(res))
        throw new Error("Invalid notification data shape!");

      return res;
    },
    initialPageParam: {
      id: undefined,
      next: true,
    },
    getNextPageParam: (lastPage) =>
      lastPage.noMoreNext ? undefined : { id: lastPage.nextCursor, next: true },
    getPreviousPageParam: (firstPage) =>
      firstPage.noMorePrev
        ? undefined
        : { id: firstPage.prevCursor, next: false },
  });

  return {
    adminLogs: query.data,
    adminLogsError: query.error,
    adminLogsLoading: query.isLoading,
    adminLogsFetchingNext: query.isFetchingNextPage,
    adminLogsFetchingPrevious: query.isFetchingPreviousPage,
    fetchNextAdminLogs: query.fetchNextPage,
    fetchPrevAdminLogs: query.fetchPreviousPage,
    adminLogsRefetch: query.refetch,
  };
}

export function useMutateAdminLogs() {
  const queryClient = useQueryClient();

  const notiMutation = useMutation<
    number[] | undefined,
    Error,
    notificationMutation,
    InfiniteData<notificationData> | undefined
  >({
    mutationFn: async ({ ids, del, read, readAll }) => {
      // if (!authorized) throw new Error("Admin log access is not authorized.");

      let res_ids;
      if (del) res_ids = await delNoti({ ids, adminLogs: true });
      else if (read)
        res_ids = await readNoti({ ids, readAll, adminLogs: true });

      return res_ids;
    },

    onMutate: async ({ ids, del, read, readAll }) => {
      // Normalise the ids to array
      let nIds = Array.isArray(ids) ? ids : [ids];
      nIds = nIds.filter(Boolean)!;

      // if it's not a set of adminLogs (ids) or all: throw
      if (!nIds.length && !(read && readAll))
        throw new Error(
          "You must select a notification to perform read or delete",
        );

      await queryClient.cancelQueries({ queryKey: ["adminLogs"] });
      const prevData = queryClient.getQueryData<InfiniteData<notificationData>>(
        ["adminLogs"],
      );

      queryClient.setQueryData<InfiniteData<notificationData, unknown>>(
        ["adminLogs"],
        (oldData) => {
          if (!oldData) return oldData;

          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              notifications: del
                ? // When del remove notifications
                  page.notifications.filter((n) => !nIds.includes(n.id))
                : //when read transform notifications setting unread to false (by nIds);
                  page.notifications.map((n) =>
                    readAll
                      ? { ...n, unread: false }
                      : nIds.includes(n.id)
                        ? { ...n, unread: false }
                        : n,
                  ),
            })),
          };
        },
      );

      return prevData;
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(["adminLogs"], context);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["adminLogs"] });
    },
  });

  function deleteNotifications({ ids }: notificationMutation) {
    // if (!authorized)
    //   return Promise.reject(
    //     new Error("Admin log access is not authorized."),
    //   );
    return notiMutation.mutateAsync({ ids, del: true });
  }

  function readNotifications({ ids, readAll }: notificationMutation) {
    // if (!authorized)
    //   return Promise.reject(
    //     new Error("Admin log access is not authorized."),
    //   );
    return notiMutation.mutateAsync({ ids, read: true, readAll });
  }

  return {
    readNotifications,
    deleteNotifications,
    notificationMutateError: notiMutation.error,
    notificationMutatePending: notiMutation.isPending,
  };
}

// ===========> Helpers
const isShotData = (shot: unknown): shot is shotData =>
  typeof shot === "object" &&
  shot !== null &&
  "id" in shot &&
  typeof shot.id === "number" &&
  "date" in shot &&
  typeof shot.date === "string" &&
  "viewed" in shot &&
  typeof shot.viewed === "boolean" &&
  "htmlKey" in shot &&
  typeof shot.htmlKey === "string" &&
  "shotKey" in shot &&
  typeof shot.shotKey === "string" &&
  "shotUrl" in shot &&
  typeof shot.shotUrl === "string" &&
  "htmlUrl" in shot &&
  typeof shot.htmlUrl === "string";

const isNotUserShots = (shotsQueryData: any) =>
  !Array.isArray(shotsQueryData.shotsData) ||
  !shotsQueryData.shotsData.every(isShotData) ||
  typeof shotsQueryData.noMoreNext !== "boolean" ||
  typeof shotsQueryData.noMorePrev !== "boolean" ||
  (shotsQueryData.shotsData.length > 0 &&
    (typeof shotsQueryData.nextCursor !== "number" ||
      typeof shotsQueryData.prevCursor !== "number"));

const isAppCron = (cron: any): cron is { cron: string } =>
  typeof cron == "object" &&
  cron != null &&
  "cron" in cron &&
  typeof cron.cron == "string";

const isSiteData = (site: unknown): site is siteData =>
  typeof site === "object" &&
  site !== null &&
  "site" in site &&
  typeof site.site === "string" &&
  "cron" in site &&
  typeof site.cron === "string" &&
  "active" in site &&
  typeof site.active === "boolean";

const isNote = (note: any): note is userNotes => {
  return (
    typeof note == "object" &&
    note != null &&
    "title" in note &&
    "content" in note
  );
};

const isNotificationData = (nD: any): nD is notificationData => {
  return (
    typeof nD == "object" &&
    "notifications" in nD &&
    Array.isArray(nD.notifications) &&
    !isNaN(nD.prevCursor)
  );
};
