// Change: savedAt is optional because note drafts are sent before the database assigns a timestamp.
export type shotData = {
  id: number;
  date: string; //sql timestamptz
  viewed: boolean;
  htmlKey: string; //may be problematic sending key, can switch to hash.
  shotKey: string;
  shotUrl: string;
  htmlUrl: string;
};

export type downloadProps = {
  cursor?: cursor;
  timePeriod?: timePeriod;
  unviewed?: boolean;
};

export type cursor = { id: number; next?: boolean };

export type timePeriod = { from: Date; to?: Date };

export type title = "Regular" | "Premium" | "Moderator" | "Admin";

export type userData = {
  user?: string;
  joined?: string;
  memberTitle?: title;
  tier?: number;
  maxCrons?: number;
  userSites?: userSites;
  deletionAttempt?: { deletionDue: Date; message: string };
};

export type handleDownload = {
  id?: number; //Needed from context menu; not needed from navbar,
  local?: boolean; // Indicates if the download should be of rendered/db shots
  unique?: number; // Date.now() which will trigger fresh downloads from navbar
};

export type getUrlBlob = {
  url: string;
  key: string;
  isHtml?: boolean;
  date: string;
};
export type dCacheReturn = Promise<file | undefined>;

export type multiShots = {
  site: string;
  shots: shots[];
};

export type file = {
  date?: string | Date; //date is not defined when used in getShots
  fileName: string;
  fileData: Blob | string;
  fileType: string;
};

export type deletionAttempt = {
  due: Date;
  message: string;
};

export type shots = {
  shotsData: shotData[];
  nextCursor: number;
  prevCursor: number;
  noMoreNext: boolean;
  noMorePrev: boolean;
  // error: string;
};

export type siteData = {
  cron: string;
  site: string;
  range?: { start: number; end: number };
  active: boolean;
};

export type allUnvieweds = {
  siteShots?: shotData[]; // can get unviewd Count from this, store, then calculate the difference in further updates and add that to allSiteUnvieweds
  allSitesUnvieweds?: unviewedType[];
};

export type unviewedType = {
  site: string;
  unvieweds: number[]; //id[]
};

export type handleViewed = {
  id?: number;
  viewSelectedShots?: boolean;
};

export type optimisticUnvieweds = {
  delIds?: number[]; //deleted shot ids
  allSitesUnvieweds?: unviewedType[];
};

export type selectedShot = {
  id?: number; //db id
  localId?: number; // can use this for both swiperId and   shotsCount ID in masonry mode
  single?: boolean; // clear other selected shots
};

export type delShotType = {
  ids: number | number[];
  site?: string;
};

export type range = { start: number; end: number } | null;

export type userSites = siteData[];

export type queryData = {
  pages: shots[];
  pageParam: { id: number; next: boolean };
};

export type appCrons = {
  crons: { cron: string }[];
  error: string;
};

export type mutateSite = { siteData: siteData; del?: boolean };

export type userNotes = {
  id?: number;
  title: string;
  content: string;
  savedAt?: string; // server-assigned date string
};

export type userQueryNotes = {
  userNotes?: userNotes;
  set?: boolean; // set/getNotes
};

export type notification = {
  id: number;
  date: Date;
  title: string;
  message: string;
  cron?: string;
  site?: string;
  users?: string[]; //for adminRole/errorLogs
  danger?: boolean; // Not available in errorLogs (AdminRole)
  unread: boolean;
};

export type notificationQuery = {
  id?: number; // Used for cursor in get noti;
  ids?: number | number[]; //Used for specific notifiactions; do not pass Id when 'readALL'
  user?: string | string[];
  adminLogs?: boolean;
  tier?: number;
  next?: boolean;
  readAll?: boolean;
};

export type notificationMutation = {
  ids?: number | number[];
  del?: boolean;
  read?: boolean;
  readAll?: boolean;
};

export type notificationData = {
  notifications: notification[];
  nextCursor: number;
  prevCursor: number;
  noMoreNext: boolean;
  noMorePrev: boolean;
};

export type mutateNotification = {
  read: boolean;
  delete: boolean;
  readAll: boolean;
};
