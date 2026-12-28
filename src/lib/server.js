// Keep cron.cronValue strings at runtime boundaries and avoid shadowing the cronData loop index.
// Return empty notification pages and update read-all cursors from affected records.
//To do:
//Create notepad:jsonb r/w action
//Create changeAdmin({del});
// Create a notification system where db notifications flash to user as they come
// -- Can send notification message to client side

"use server";

import bcrypt from "bcryptjs";
import postgres, { Sql } from "postgres";
import { v4 } from "uuid";
import {
  title,
  unviewedType,
  shotData,
  notificationData,
  downloadProps,
} from "./types";
import { createCookie, createJWT, getToken } from "./actions";
import { cronNameFromValue, formatDate, isDate } from "./dateformatter";
import { safeCron, safeSite } from "./utils";
import { promises } from "node:dns";
import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  SchedulerClient,
  UpdateScheduleCommand,
} from "@aws-sdk/client-scheduler";

const db = postgres(process?.env?.DB_CONN, {
  debug: (connection, query, params) => {
    console.log("Query: ", query);
    console.log("Params: ", params);
  },
});

// What: Reuse the Scheduler API client and AWS SDK's default credential chain.
// Why: The deployed app should use its IAM execution role instead of stored access keys.
// Edge Case: Region is checked by updateSchedule so missing deployment config becomes a surfaced action error.
const schedulerClient = new SchedulerClient({
  region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION,
});

// let db: Sql<{}> = DB(process.env.DB_CONN);

//------> shooterWorker actions
export async function makeEntry(shotData) {
  //Id used for removing `failed shot` notifications.
  //sets prevId as fileData when duplicate is found.
  const { shotKey, htmlKey, site, user, cron, id } = shotData;
  try {
    if (!shotKey || !htmlKey || !user || !site) throw "Missing params";

    const sS = safeSite(site, "noDots");
    const u = db(user);

    if (!sS)
      throw {
        error: `in makeEntry: Unsafe site; site '${site}', user: '${user}'`,
      };

    const shotCol = db(sS + "_shot_key");
    const htmlCol = db(sS + "_html_key");

    //checks that relevant section of html (range) is unique from previous entry -- Obsolete since R2 move (cannot efficiently probe bucket entries partial value match)
    // const prevId = await entryExists({ htmlData, user });
    // const updHtml = prevId ? prevId : html;

    const [res1] =
      await db`insert into public.${u} (${shotCol}, ${htmlCol}) values (${shotKey}, ${htmlKey}) returning id`;

    const { id: id1 } = res1 || {};

    if (!id1) throw { error: "in makeEntry. insert failed!" };

    // //remove "failed attempt" notification that was set when retrieving users' siteData
    // const noti = { notiData: { id, user }, userLog: true, del: true };
    // const { error } = await setNotification(noti);
    // if (error) throw error;

    return { error: null };
  } catch (e) {
    console.error(`Error in makeEntry: `, e);

    const notiData = {
      msg: typeof e == "string" ? e : JSON.stringify(e),
      title: "Error storing shot!",
      danger: true,
      ...shotData, // site, cron, user
    };
    const noti = { notiData, adminLog: true };
    await setNotification(noti);
    return { error: "Error in makeEntry: " + (e?.message || e) };
  }
}

// Obsolete since R2 (Too Expensive) -- would require retrieving and looping over all previous entries and performing check
// Check that relevant part of new html is not similar to a previous entry
// async function entryExists({ htmlData, user }) {
//   try {
//     //checks if the selected html range of new shot matches a previous entry.
//     if (!db) throw { error: "Db uninitialised!" };
//     const { html, range } = htmlData;
//     if (!html) throw { error: `Missing parameters` };

//     const { start, end } = range;
//     const partHtml = db`%${html.slice(start || 0, end || -1)}%`;

//     const u = db(user);

//     const r1 =
//       await db`select id from public.${u} where date > now() - interval 1 day and html like ${partHtml} order by date desc limit 1`;

//     if (r1[0].id) return r1[0].id;

//     return null;
//   } catch (e) {
//     console.error("error in entryExists. ", e);
//     return null;
//   }
// }

export async function delPrevEntry({ cron, site, user }) {
  // called from worker > getCronSite, runs before setting shot; 30 days limit May be too constraining considering R2 storage capacity (10gb);
  try {
    if (!user || !cron || !site) throw { error: "Missing params." };

    const r1 =
      await db`select "storeDuration" from private.users where username = ${user}`;
    const sD = r1?.[0]?.storeDuration || 30;

    // const storeLimit = new Date();
    // storeLimit.setDate(storeLimit.getDate() - sD);

    //dels both shot and html -- htmlKey will be derived in worker
    const shotCol = db(`${safeSite(site, "noDots")}_shot_key`);
    const u = db(user);

    const r2 =
      await db`delete from public.${u} where ${shotCol} is not null and date < now() - (${sD} * interval '1 days') returning ${shotCol} as "shotKey"`;

    //exit function if there are no existing shots
    if (!r2.length) {
      console.log("User has no prev shots! Expected occurrence not an error!");
      return { error: null };
    }

    await db`update private.usermeta set total_shots = total_shots + ${r2?.length} where username = ${user}`;

    const delShotKeys = r2.map((shotData) => shotData?.shotKey);

    const { error } = await deleteS3Shot(delShotKeys);
    if (error) console.error("In delPrevEntry: " + error);

    return { error: null };
  } catch (e) {
    const params = { msg: "error in delPrevEntry", e, cron, site, user };
    console.error("error in delPrevEntry", params);
    return { error: "error in delPrevEntry" + (e?.error || e?.message || e) };
  }
}

/**
 * @param {string[]} shotKeysArr
 * @returns {Promise<{error:string|null}>}
 */
// Deletes Shots from Lambda Shooter Function
async function deleteS3Shot(shotKeysArr) {
  try {
    //Can handle objects, strings, arrays --  unnecessary: pass array;
    // let safeShotKeys = shotKeys; const isObj = typeof shotKeys == "object" && !Array.isArray(safeShotKeys); if (isObj) safeShotKeys = Object.values(shotKeys); else if (!Array.isArray(safeShotKeys)) safeShotKeys = [safeShotKeys]; //is string;

    if (!shotKeysArr?.length)
      throw { error: `Empty shotKeysArr: ${shotKeysArr}` };

    if (!Array.isArray(shotKeysArr)) {
      const error = `shotKeysArr must be an array! shotKeysArr: ${shotKeysArr}`;
      throw { error };
    }

    const Authorization = await createJWT();

    const res = await fetch(process.env.LAMBDA_SHOOTER_URL + "delShot", {
      method: "POST",
      headers: { Authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ keys: shotKeysArr }),
    });

    //result can be in json form or text() form.
    if (res.ok) return { error: null };

    let error;
    const clone = res?.clone();
    try {
      error = await res?.json();
    } catch (e) {
      error = await clone?.text();
    }

    if (error) throw { error };
  } catch (e) {
    console.error(e);
    return { error: "error in deleteS3Shot: " + (e.error || "") };
  }
}

export async function getCronSites(cronValue) {
  //called from worker -- gets readySites (sites on cron schedule), runs cron cleanup for users whose lastLog > 3mos.
  try {
    const readySites = [];
    let errLogs = [];
    let ids = [];
    // let id = Math.floor(Math.random() * 1000000);
    let userInactivePeriod = new Date();
    userInactivePeriod.setMonth(userInactivePeriod.getMonth() - 3);

    const [res1] =
      await db`select cron, "cronData" as "cD" from private.crons where cron ->> 'cronValue' = ${cronValue}`;

    const { cron, cD } = res1 || {};
    const cronVal = cron?.cronValue ?? cronValue;

    const l = "In getCronSites. Stringified:  ";
    console.log("In getCronSites. ", { cron, cD });
    console.log(l, JSON.stringify({ cron, cD }));

    if (!cD?.length || (cD?.length == 1 && !cD?.[0]?.site)) {
      //cronData is empty; Logs and deletes
      const msg = `in getCronSites. Cron schedule '${cronVal}' does not exist or has no sites. Running cleanup!`;
      const notiData = {
        msg,
        title: "Cron has no sites",
        cron: cronVal,
      };

      await setNotification({ notiData, userLog: true, adminLog: true });
      console.error(msg);

      await db`delete from private.crons where cron ->> 'cronValue' = ${cronVal}`;

      // What: Delete the AWS schedule after removing an empty cron row.
      // Why: Empty rows otherwise leave a recurring Lambda invocation behind.
      // Edge Case: A failed delete is surfaced so the Scheduler invocation can retry cleanup.
      const updW = { user: "Cleaner", cron: cronVal, del: true };
      const { error: scheduleError } = await updateSchedule(updW);
      if (scheduleError) throw new Error(scheduleError);

      console.log(`in getCronSites. Cron: '${cronVal}' cleaned!`);
      return { error: null };
    }

    //loops over cronData retreiving siteData per userCron (as cronData[] entries)
    for (const [i, { site, range, user }] of cD?.entries()) {
      let erred;
      let userPurged;

      const [res2] =
        await db`select s."lastLog" from private.users u inner join private.sessions s on u.uuid = s.uuid where u.username = ${user} `;

      const { lastLog } = res2 || {};

      console.log(`in getCronSites; cronData index: : ${i}`, {
        user,
        lastLog,
      });

      //if user is unlogged past 3 months: set user sites and cron inactive & deleted;
      if (!lastLog || userInactivePeriod > new Date(lastLog)) {
        const msg = `User signed out over 3 months! Cron: '${cronVal}' on Site: '${site}' and its shots have been purged!`;
        const notiData = { msg, danger: true, site, cron: cronVal, user };
        await setNotification({ notiData, userLog: true });
        console.log(msg, lastLog);

        const safeSD = { site, cron: cronVal, range, user };
        const updCron = { safeSD, user, del: true };

        const { error: delSitesErr } = await setSiteInactive(safeSD);
        const { delSchedule, error: delCronErr } =
          await updateCronTable(updCron);

        // What: Delete the AWS schedule only when this inactive user's removal emptied the cron.
        // Why: Other users may still depend on the shared schedule.
        // Edge Case: Keep cleanup errors in the site's admin error log.
        let delScheduleErr;
        if (delSchedule) {
          const { error } = await updateSchedule({
            cron: cronVal,
            user,
            del: true,
          });
          delScheduleErr = error;
        }

        userPurged = true;

        if (delSitesErr || delCronErr || delScheduleErr) {
          erred = true;

          const errorsArr = Object.entries({
            delSitesErr,
            delCronErr,
            delScheduleErr,
          });
          const errors = Object.fromEntries(
            errorsArr.filter(([key, val]) => Boolean(val)),
          );

          errLogs.push({ user, cron: cronVal, site, ...errors });
        }
      }

      //When cron exists: remove previous keys greater than 30 days -- can probably extend store days since R2 bucket provides 10GB storage limit .
      const { error: delPrevErr } = await delPrevEntry({
        cron: cronVal,
        site,
        user,
      });
      if (delPrevErr) {
        //mutate "errorLogs" to include delPrevErr;
        erred = true;
        const siteData = { user, cron: cronVal, site };
        const thisLog = errLogs.find((e) => e?.user == user) || siteData;

        errLogs = [
          ...errLogs.filter((e) => e?.user != user),
          { ...thisLog, delPrevErr },
        ];
      }

      if (erred || userPurged) continue; //Skip pushing to readySites if erred;

      //preemptively log failed shot -- will be removed on successful write;
      const msg = `Failed shot! Cron '${cronVal}' on site '${site}' ran on '${formatDate(new Date())}'`;
      const notiData = {
        msg,
        danger: true,
        site,
        title: "Failed shot",
        cron: cronVal,
        user,
      };
      const { ids: nIds } = await setNotification({
        notiData,
        userLog: true,
      });
      ids.push(nIds);

      console.log(
        `Sent Preemptive 'failed shot' message; returnedIds: ${JSON.stringify(ids)} `,
      );

      readySites.push({ user, site, range });
    }

    //Logs per user errors if they exist. Logging to Admin will be removed in future versions.
    const logPromises = errLogs?.map((err) => {
      const { user, cron, site, ...rest } = err || {};
      const notiData = {
        msg: JSON.stringify(err),
        cron,
        site,
        title: "Error while retrieving site",
        user,
        danger: true,
      };
      return setNotification({ notiData, userLog: true, adminLog: true });
    });

    await Promise.all(logPromises);

    return { readySites, ids };
  } catch (e) {
    console.error("error in getCronSites: ", e);
    const notiData = {
      msg: JSON.stringify(e),
      title: "Error getting sites",
      cron: cronValue,
    };
    await setNotification({ notiData, adminLog: true });
    return { error: e };
  }
}

//------------------------------------------------------------------------> cron scheduling

export async function updateShotSchema({ site, user, del }) {
  //creates a table for user in root db with default cols. Can also delete siteCols (site)
  //usermeta = id, username, total_shots, total_sites
  try {
    const saferSite = safeSite(site, "noDots");
    if (!saferSite) throw { error: "Unsafe site: " + site };
    const { tableName, userSites } = await getUserSites({ user });

    //If it is existing site, then update its cron
    const safeSite = saferSite(site);
    if (userSites?.find((u) => u.site == safeSite)) {
      console.log(
        "Site already Exists And is Active. Change Schedule Instead!",
      );
      // Set notification and send to client
      return { re: true, saferSite, user };
    }

    const u = db(user);
    const htmlCol = db(saferSite + "_html_key");
    const shotCol = db(saferSite + "_shot_key");

    if (!tableName) {
      //User has no table yet
      if (del)
        await db`create table public.${u} (id serial primary key, date timestamptz default now())`; //do you not need viewed, key_expires, shot_url, html_url cols? check if these are included in alter
      else {
        //key_expires for setting the TTL for presignedUrls obsolete; Apparently the TTL cannot be set on method call but instead tied to log session
        await db`create table public.${u} (id serial primary key, date timestamptz default now(), viewed boolean default false, ${shotCol} text, ${htmlCol} text, shot_url text, html_url text, key_expires timestamptz )`;
        await db`insert into private.usermeta (username, total_sites) values (${user}, 1)`;
      }
    } else {
      // User's table exists
      const alterTb = db`alter table public.${u}`;
      if (del) {
        //deleting site from an existing table
        const dR =
          await db`delete from public.${u} where ${shotCol} is not null returning ${shotCol}`;
        await db`${alterTb} drop column ${htmlCol}, drop column ${shotCol}`;

        if (dR?.length)
          await db`update private.usermeta set total_shots = total_shots + ${dR.length} where username = ${user}`;
      } else {
        //Adding site to existing table -- Check if same name column already exists;
        const sameCol =
          await db`select column_name from information_schema.columns where table_name = ${user} and table_schema = 'public' and column_name = ${shotCol}`;

        if (!sameCol?.length) {
          // shotCol does not exist and don't need 'if not exists' check.
          await db`${alterTb} add column if not exists viewed boolean default false, add column if not exists key_expires timestamptz default now(), add column if not exists shot_url text, add column if not exists html_url text, add column ${htmlCol} text, add column ${shotCol} text`;
          await db`update private.usermeta set total_sites = total_sites + 1 where username = ${user}`;
        }
      }
    }
    return { user, saferSite, userSites };
  } catch (e) {
    console.error("error in updateShotSchema: ", e);
    return { error: "Couldn't create  ShotSchema. " + (e.error || "") };
  }
}

export async function updateUserSites({ safeSD, user, del, re }) {
  try {
    //Needs fixing: range is now obsolete (using s3);
    //Merges safeSD with existing data if any: invalid safeSD props in upd/re used as del indicator (just range)

    const { cron, site, range } = safeSD;

    if (del) {
      await db`update private.users set sites = array(select s from unnest(sites) as s where s ->> 'site' != ${site} ) where username = ${user}`;
      const uSite = JSON.stringify({ site, cron });
      console.log(`in updateUserSites. Removed site: ${uSite}`);
      return { error: null };
    }

    const { canAddSite, ...rest } = await getActiveSites(user);
    const { userSites } = rest;

    const thisSite = userSites?.find((s) => s.site == site);

    if (thisSite?.active) {
      console.log("Tried adding an active site");
      return { error: null };
    }

    //can upd range in both re and upd so set safeRange regardless; sR = 'invalid value' indicates to del range
    let sR = await safeRange(range);

    //Range is now obsolete; Change to cookies;
    const newR = sR?.start != range?.start && sR?.end != range.end; //there's invalid sR

    //when not changing range, or cron or reactivating site (does not allow changing site)
    if (!newR && cron == thisSite?.cron && !re) {
      const msg = "No change to existing siteData. Did not update.";

      console.log("In updateUserSites: ", msg, { site, cron });
      return { error: null };
    }

    const updSite = {
      site,
      ...(re ? thisSite : {}),
      ...(cron && cron != thisSite?.cron ? { cron } : {}),
      ...(range && !sR ? { range: null } : {}), //set to null when range invalid, else default to thisSite.range
      ...(range && sR ? { range } : {}), //upd range when passed, else default
      ...(canAddSite && (!thisSite || re) ? { active: true } : {}), //only set active:true when it's a new site or reactivating
    };

    await db`update private.users set sites = array( select (case when s->>'site' = ${site} then ${updSite} else s end) from unnest(sites) as s ) where username = ${user}`;

    console.log("in updateUserSites. User's siteData has been changed.");
    if (!canAddSite) throw { error: "Max crons reached" };
    return { error: null };
  } catch (e) {
    console.error("Error in updateUserSites: ", e);
    return { error: "Couldn't update user sites: " + (e.error || "") };
  }
}

export async function updateCronTable({ safeSD, user, del }) {
  //Table structure: cron: {cronName, cronValue}, cronData: {site, user}[].
  //canAddCron: checks max app crons is not reahed -- 5 right now; Returns {delSchedule: true} indicates to run del in addSchedule().

  //Retroactively deletes inactive user crons per invocation (not an immediate delete);
  //if on sign, Call after updateUserSites, as that potentially throws errors (user's maxCron), which this depends on.

  const { cron: cronValue, site, range } = safeSD;
  try {
    // used in cron schdule change case where, only site exists in a previous cron schedule
    let delSchedule = false;
    const cronName = cronNameFromValue(cronValue);
    const cronData = { user, site, ...(range ? { range } : {}) };

    //check if site exists -- site may exist under a different cron check if sameCron if not update else skip
    const [res1] =
      await db`select cron ->> 'cronValue' as "prevCron", "cronData" as "cD" from private.crons where exists (select 1 from unnest("cronData") as "cD" where "cD" ->> 'site' = ${site} and "cD" ->> 'user' = ${user})`;

    const { prevCron, cD } = res1 || {};

    // What: A same-cron match is a duplicate only for additions; deletions must reach the removal branch below.
    // Why: The same cron value identifies the row from which the site is being removed.
    // Edge Case: A site moved to a different cron still has its former entry removed before insertion.
    if (prevCron) {
      //There is no change to cron schedule -- exit
      if (prevCron == cronValue && !del)
        throw { error: "Site already exists in same Schedule!" };

      if (!del) {
        // the user changed the cron schedule; delete old schedule membership
        const [res2] =
          await db`update private.crons set "cronData" = array(select * from unnest("cronData") as "cD" where not ("cD" ->> 'site' = ${site} and "cD" ->> 'user' = ${user})) where cron ->> 'cronValue' = ${prevCron} returning "cronData" as "cD"`;

        const { cD } = res2 || {};
        //Check if old schedule has no other sites; then Delete
        if (!cD?.length) {
          await db`delete from private.crons where cron ->> 'cronValue' = ${prevCron}`;
          // What: Remove the old AWS schedule when a cron change leaves it unused.
          // Why: The caller is adding the replacement cron; it must not preserve the old cadence.
          // Edge Case: Keep the old scheduler entry if AWS deletion fails, allowing the error to be reported.
          const { error } = await updateSchedule({
            cron: prevCron,
            user,
            del: true,
          });
          if (error) throw error;
        }
      }
    }

    // Compute cronCount now that User's site if it existed on a previous schedule potentially had the schedule deleted;
    const [res3] = await db`select count(cron) from private.crons`;
    const { count: cronCount } = res3 || {};

    const [res4] =
      await db`select "maxCrons" from private.settings where id = 1`;

    const { maxCrons } = res4 || {};
    const canAddCron = cronCount < (maxCrons || 50);

    // Check provided cron schedule if it exists
    const [res5] =
      await db`select cron from private.crons where cron ->> 'cronValue' = ${cronValue}`;
    const { cron: existingCron } = res5 || {};

    //There are no app crons
    if (!cronCount) {
      if (del) throw { error: "No crons found to delete!" };

      console.log("in updateCronTable. No crons found. Inserting first cron");
      await db`insert into private.crons (cron, "cronData") values (${{ cronName, cronValue }}::jsonb, array[${cronData}::jsonb])`;

      return { delSchedule: false, addSchedule: true };
    }

    /*
     * users can still add new sites to same cron but need blocks against adding the same site twice;
     * -- handled here, if site exitsts in different cron it's deleted, if it exists in same cron function exits
     * I should probably account for this in the sessions.ts workflow.
     * -- to confirm!
     */

    if (!existingCron) {
      //App crons > 1; Check for existing same cron
      //cron is new or is an update

      if (del) throw { error: "Cron does not exist!" };

      //new or reactivating site can't get cron schedule, so must set site inactive
      if (!canAddCron) throw { error: "App maxCrons reached." };

      // Can get a schedule
      await db`insert into private.crons (cron, "cronData") values (${{ cronName, cronValue }}::jsonb, array[${cronData}::jsonb])`;

      return { addSchedule: true };
    } else if (del) {
      // Passed Cron exists; deleting an existing cron
      const [res6] =
        await db`update private.crons set "cronData" = array(select c from unnest("cronData") as c where not (c ->> 'site' = ${site} and c ->> 'user' = ${user})) where cron ->> 'cronValue' = ${cronValue} returning "cronData"`;

      const { cronData } = res6 || {};

      if (!cronData?.length || (cronData?.length == 1 && !cronData[0])) {
        //no more sites in cron schedule; delete from aws or schedule does not exist
        await db`delete from private.crons where cron ->> 'cronValue' = ${cronValue}`;
        return { delSchedule: true };
      }
    } else {
      //existingCron && !del: Check if user's site is in schedule else add.
      await db`update private.crons set "cronData" = case when exists (select 1 from unnest("cronData") as c where c ->> 'site' = ${site} and c ->> 'user' = ${user}) then "cronData" else array_append("cronData", ${cronData}::jsonb) end where cron ->> 'cronValue' = ${cronValue}`;
    }

    return { delSchedule: false, addSchedule: false };
  } catch (e) {
    //if adding cron (!del): set userSite.inactive; del presumes userSites().del has already run
    const e0 = "In updateCronTable. Couldn't add cron to table.";
    const e1 = !del
      ? e0 + "Setting site to inactive"
      : "Trouble deleting cron!"; // Cron residue may persist -- ensure no cron leftOvers in cronTable and userSites

    const msg = `${e1} ${JSON.stringify({ user, error: e })}`;
    console.error(msg);

    if (!del) await setSiteInactive(safeSD);

    const notiData = {
      msg,
      title: "Error adding cron to table",
      user,
      site,
      danger: true,
      cron: cronValue,
    };
    await setNotification({ notiData, userLog: true });
    return { error: e0 + (e.error || "") };
  }
}

// ---------
/**
 * Changes:
 * - Replaced the legacy worker schedule-list API with AWS EventBridge Scheduler commands.
 * - Added idempotent schedule upsert/delete and cleanup for failed new schedules.
 * - Connected stale-cron cleanup paths to the Scheduler API.
 * Why: Keep app cron records and AWS schedules aligned without exposing credentials in logs.
 * Edge Case: Missing AWS configuration fails explicitly; deleting an already-missing schedule is treated as success.
 */

export async function deleteSchedule() {
  // Call Lambda with delSchedule
}

export async function createSchedule() {
  // Call Lambda with createSchedule
}

export async function updateSchedule({ cron, user, del, safeSD }) {
  try {
    const cronValue = safeCron(cron || "");
    const cronName = cronNameFromValue(cronValue);
    const targetArn = process.env.AWS_SCHEDULER_TARGET_ARN;
    const targetRoleArn = process.env.AWS_SCHEDULER_TARGET_ROLE_ARN;
    const groupName = process.env.AWS_SCHEDULER_GROUP_NAME || "Default";
    const timezone = process.env.AWS_SCHEDULER_TIMEZONE || "UTC";
    const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;

    if (!cronValue || !cronName) throw new Error("Invalid cron expression.");
    if (!region)
      throw new Error("AWS_REGION or AWS_DEFAULT_REGION is required.");
    if (!del && (!targetArn || !targetRoleArn))
      throw new Error(
        "AWS_SCHEDULER_TARGET_ARN and AWS_SCHEDULER_TARGET_ROLE_ARN are required.",
      );

    // What: Configure a recurring six-field AWS cron schedule and pass its source expression to Lambda.
    // Why: The existing Lambda-Shooter needs the cron value to load its due sites from the app.
    // Edge Case: Scheduler's `cron(...)` wrapper is only for ScheduleExpression, not the Lambda event.
    const schedule = {
      Name: cronName,
      GroupName: groupName,
      ScheduleExpression: `cron(${cronValue})`,
      ScheduleExpressionTimezone: timezone,
      FlexibleTimeWindow: { Mode: "OFF" },
      State: "ENABLED",
      Target: {
        Arn: targetArn,
        RoleArn: targetRoleArn,
        Input: JSON.stringify({ cron: cronValue }),
      },
    };

    if (del) {
      try {
        await schedulerClient.send(
          new DeleteScheduleCommand({ Name: cronName, GroupName: groupName }),
        );
      } catch (e) {
        if (e?.name !== "ResourceNotFoundException") throw e;
      }
    } else {
      try {
        await schedulerClient.send(new UpdateScheduleCommand(schedule));
      } catch (e) {
        if (e?.name !== "ResourceNotFoundException") throw e;
        await schedulerClient.send(new CreateScheduleCommand(schedule));
      }
    }

    console.log(`AWS schedule ${del ? "deleted" : "upserted"}.`, {
      cronName,
      user,
    });

    // What: Notify admins after an AWS schedule is added or deleted.
    // Why: Schedule mutations are infrastructure changes and should be visible in the error log.
    // Edge Case: Notification failures must not turn a successful Scheduler mutation into an application error.
    const scheduleAction = del ? "deleted" : "added";
    const notiData = {
      msg: `Schedule '${cronName}' was ${scheduleAction}. Cron: '${cronValue}'.`,
      title: del ? "Schedule Deleted" : "Schedule Added",
      cron: cronValue,
      user,
      danger: false,
    };
    await setNotification({ notiData, adminLog: true });

    return { error: null };
  } catch (e) {
    const reason =
      e instanceof Error
        ? e.message
        : typeof e === "string"
          ? e
          : e?.message || String(e);

    const msg = `Error updating AWS schedule for user '${user ?? "unknown"}': ${reason}`;
    const rollbackErrors = [];

    // What: Undo the database activation only when this operation was adding a schedule.
    // Why: A failed AWS create must not leave the new site looking scheduled in the app.
    // Edge Case: Compensation is best-effort; retain all rollback errors in the admin notification.
    if (!del && safeSD && user) {
      try {
        const { error: cronRollbackError } = await updateCronTable({
          safeSD,
          user,
          del: true,
        });
        const { error: inactiveError } = await setSiteInactive({
          ...safeSD,
          user,
        });
        if (cronRollbackError) rollbackErrors.push(cronRollbackError);
        if (inactiveError) rollbackErrors.push(inactiveError);
      } catch (rollbackError) {
        rollbackErrors.push(
          rollbackError instanceof Error
            ? rollbackError.message
            : String(rollbackError),
        );
      }
    }

    const fullMessage = rollbackErrors.length
      ? `${msg} Rollback issues: ${rollbackErrors.join("; ")}`
      : msg;
    const notiData = {
      msg: fullMessage,
      user,
      cron,
      title: "Error updating AWS schedule",
      danger: true,
    };
    await setNotification({ notiData, adminLog: true });
    console.error(fullMessage);

    return { error: fullMessage };
  }
}

//-------------------------------------------------------------------------------> client actions

// /**
//  * @typedef {Object} file
//  * @property {string} fileName
//  * @property {string} fileData
//  * @property {string} fileType
//  */
// /**
//  * @typedef {Object} shot
//  * @property {string} html
//  * @property {file} file
//  * @property {Date} date
//  * @property {number} id
//  * @property {boolean} viewed
//  */

/**
 * @param {{site: string, user: string, id: number, next?:boolean}} shotSet
 * @returns {Promise<{error: string, nextCursor: number, prevCursor:
 * number, noMoreNext: boolean, noMorePrev: boolean, shotsData: shotData[]}>}
 */
export async function getUserShots(shotSet) {
  //gets shot & html keys
  //noMoreNext/Prev: returns true when the retrieved set is less than the limit.
  // id: indicates the current position; next: indicates fetch forward direction.
  try {
    const { site, next: n, user, id: id0 } = shotSet;
    let id = id0;

    const r1 =
      await db`select sites from private.users where username = ${user} `;
    const sites = r1?.[0]?.sites;

    if (!sites.length) throw { error: "User has no sites" };

    const saferSite = safeSite(site, "noDots");
    const sS = safeSite(site);
    const hC = db(`${saferSite}_html_key`);
    const sC = db(`${saferSite}_shot_key`);
    const u = db(user);

    const thisSite = sites?.find((s) => s.site == sS);
    if (!thisSite)
      throw {
        message: `Site not found. safeSite: ${sS}, sites: ${JSON.stringify(sites)} `,
      };

    //When no id is passed (at initial fetch) assign the last stored viewedId to id
    if (!id) {
      const r2 = //jsonb_array_elements(viewedId: column)
        await db`select v ->> 'viewedId' as "lastViewedId" from private.users cross join lateral jsonb_array_elements("viewedId") as v where username = ${user} and v ->> 'site' = ${sS}`;
      id = r2?.[0]?.lastViewedId;
    }

    // const clause = db`id ${n || (!n && !id0) ? db`>` : db`<`} ${id}`; //former -- did not see the logic in setting (!n && !id0) relying on lastVewdId which may be missing
    // Get the shots by cursor indicator or from the most recent when !id -- I assume the default is order by id asc
    const clause = id ? db`and id ${n ? db`>` : db`<`} ${id}` : db``;
    const order = id ? db`order by id asc` : db`order by id desc`;
    //Get user shot data from user's table; where sC is not null filters array off deleted shots
    let shotsData =
      await db`select id, ${hC} as "htmlKey", ${sC} as "shotKey", shot_url as "shotUrl", html_url as "htmlUrl", date, viewed, key_expires as expires from public.${u} where ${sC} is not null ${clause} ${order} limit 20`;

    if (!shotsData[0]) throw { error: "No rows in user table!" };
    // Normalise descending order to ascending order when !id
    if (!id) shotsData.reverse();

    // Create shape for getting signedUrls, handled in Lambda-Shooter
    const keys = shotsData.map((s) => ({
      shotKey: s.shotKey,
      htmlKey: s.htmlKey,
    }));

    const { signedUrls, error: e } = await getSignedUrls(keys);

    if (e || !signedUrls?.length)
      throw { error: "Could not get signed urls!" + e };

    //normalize shotsData array to include new signedUrls
    shotsData = shotsData.map((shot) => {
      const sU = signedUrls.find((sU) => sU.shotKey == shot.shotKey);
      return { ...shot, ...(sU ? sU : {}) };
    });

    //Update table with new signedUrls;
    const r4 =
      //jsonb_array_elem() helps parse the db.json stringified 'signedUrls' apparently db.json is essential for converting js object to pg jsonb[];
      await db`update ${u} set shot_url = sU ->> 'shotUrl', html_url = sU ->> 'htmlUrl' from jsonb_array_elements(${db.json(signedUrls)}::jsonb) as sU where ${sC} = sU ->> 'shotKey'`;

    const shotIds = shotsData.map((s) => s.id);
    const nextCursor = shotIds.at(-1);
    const prevCursor = shotIds.at(0);
    const noMoreNext = !!n && shotIds.length < 20;
    const noMorePrev = !n && shotIds.length < 20;

    return { nextCursor, prevCursor, noMoreNext, noMorePrev, shotsData };
  } catch (e) {
    console.error("Error in getUserShots: ", e);
    return { error: "Couldn't get userShots " + (e?.error || "") };
  }
}

/**
 * @param {{site: string, id: number, next?:boolean}} shotSet
 * @returns {Promise<{error: string, nextCursor: number, prevCursor:
 * number, noMoreNext: boolean, noMorePrev: boolean, shotsData:shotData[]}>}
 */
// Can use getUserShots for visitors in future: simply send VSITE = site, vtb = user
export async function getVisitorShots(shotSet) {
  //check if VSITE, VTB vars are set
  try {
    const { id, next: n } = shotSet;

    const saferSite = safeSite(process.env.VSITE, "noDots");
    const vShotCol = db(`${saferSite}_shot_key`);
    const vHtmlCol = db(`${saferSite}_html_key`);
    const vtb = db(process.env.VTB);

    const p = { saferSite, vShotCol, vHtmlCol, vtb };
    console.log("In getVisitorShots: ", p);

    // where clause construction: get next/prev shotsData when id, else order by id desc;
    const clause = id ? db`and id ${n ? db`>` : db`<`} ${id}` : db``;
    const order = id ? db`order by id asc` : db`order by id desc`;

    //where vShotCol is not null filters out deleted shots;
    let shotsData =
      await db`select id, ${vShotCol} as "shotKey", shot_url as "shotUrl", ${vHtmlCol} as "htmlKey", html_url as "htmlUrl", date, viewed, key_expires as expires from public.${vtb} where ${vShotCol} is not null ${clause} ${order} limit 20 `;

    if (!shotsData[0]) throw { error: "Visitor table returned no rows!" };
    //when !id, shotData is fetched reversed in desc order; this normalises it;
    if (!id) shotsData.reverse();

    // Create shape for getting signedUrls, handled in Lambda-Shooter
    const keys = shotsData.map((s) => ({
      shotKey: s.shotKey,
      htmlKey: s.htmlKey,
    }));

    const { signedUrls, error: e } = await getSignedUrls(keys);

    if (e || !signedUrls?.length)
      throw { error: "Could not get signed urls!" + JSON.stringify(e) };

    //normalize shotsData array to include new signedUrls
    shotsData = shotsData.map((shot) => {
      const sU = signedUrls.find((sU) => sU.shotKey == shot.shotKey);
      return { ...shot, ...(sU ? sU : {}) };
    });

    //update table with new signedUrls;
    const r4 =
      await db`update ${vtb} set shot_url = sU ->> 'shotUrl', html_url = sU->> 'htmlUrl' from jsonb_array_elements(${db.json(signedUrls)}::jsonb) as sU where ${vShotCol} = sU ->> 'shotKey'`;

    //viewedIds would filter out deleted shots which have key_expires (expires) as null, but that is redundant since it is filtered in shotsData.
    const shotIds = shotsData.map((s) => s.id);
    const nextCursor = shotIds.at(-1);
    const prevCursor = shotIds.at(0);
    const noMoreNext = !!n && shotIds.length < 20;
    const noMorePrev = !n && shotIds.length < 20;

    return { nextCursor, prevCursor, noMoreNext, noMorePrev, shotsData };
  } catch (e) {
    console.error("Error in getVisitorShots. ", e);
    return { error: "Couldn't get visitor keys. " + (e.error || "") };
  }
}

//create separate getHtml() function.
//Unneeded -- Blobable shotUrls exist in shotData.
/**
 * @param {{site?: string, user?: string, downloadProps: downloadProps}}
 * @returns {Promise<{error?: string, dShotData: Omit<shotData, "viewed">[]}>}
 */
export async function getDownloadShotKeys({ site, user, downloadProps }) {
  //can pass timePeriod, cursor (includes current shot), viewed, else all; Or combos
  //does not limit results but that is unnecessary for low cost strings tx

  try {
    const u = user && site ? true : false; //check user is logged and has scheduled a shot
    const { timePeriod, cursor, unviewed } = downloadProps;

    //check timeperiod is present else !t1
    const t1 = isDate(timePeriod?.from) ? timePeriod.from : null;
    const t2 = isDate(timePeriod?.to) ? timePeriod.to : new Date();

    //alternatively get id cursor
    const { id, next } = cursor || {};

    //clause conditionally selecting timePeriod, cursor, or unvieweds -- or combos
    let clause = db``;
    if (id) clause = db`and id ${next ? db`>=` : db`<=`} ${id}`;
    if (unviewed) clause = db`${clause} and viewed = false::boolean`;
    if (t1) clause = db`${clause} and date >= ${t1} and date <= ${t2}`;

    const saferSite = safeSite(u ? site : process.env.VSITE, "noDots");
    const htmlCol = db(saferSite + "_html_key");
    const shotCol = db(saferSite + "_shot_key");
    const tb = db(u ? user : process.env.VTB);

    // TO DO: This gets shots some of which will not have a shot/htmlUrl, run get presigned urls for these first.
    let dShotData =
      await db`select id, ${shotCol} as "shotKey", shot_url as "shotUrl", html_url as "htmlUrl", ${htmlCol} as "htmlKey", date from public.${tb} where ${shotCol} is not null ${clause}`; //send a cursor of last id if using limit
    if (!dShotData[0]) throw { error: "No rows in user's table!" };

    const keys = dShotData.map((s) => ({
      shotKey: s.shotKey,
      htmlKey: s.htmlKey,
    }));

    const { error, signedUrls } = await getSignedUrls(keys);
    if (error || !signedUrls) throw "Could not get Signed Urls" + error;

    // Normalise dShotData with new signedUrls
    dShotData = dShotData.map((s) => {
      const newKeys = signedUrls.find((u) => u.shotKey == s.shotKey);
      return { ...s, ...(newKeys || {}) };
    });

    return { dShotData };
  } catch (e) {
    console.error("In getDownloadShotKeys: ", e);
    return {
      error: `Error in getDownloadShotKeys: ${e.error || " Could not get shotKeys!"}`,
    };
  }
}

/**
 * @param {{htmlKey: string, shotKey: string}[]} keys
 * @returns {Promise<{error?: string, signedUrls?: {shotUrl:string, shotKey:string, htmlUrl: string}[]}>}
 */
async function getSignedUrls(keys) {
  //Gets html and shot signedUrls from s3; res.json(): {htmlUrl, shotUrl, shotKey}[];
  // getUrls() expects {shotKey, htmlKey}[]
  try {
    if (!keys.length) throw "keys (shotKeys) array is empty!";

    const shooterAPI = process.env.LAMBDA_SHOOTER_URL + "getUrls";
    const Authorization = await createJWT();
    const headers = { Authorization, "Content-Type": "application/json" };
    const options = {
      headers,
      method: "POST",
      body: JSON.stringify(keys),
    };

    console.log("In getSignedUrls", { keys, shooterAPI });

    const res = await fetch(shooterAPI, options);

    if (res.ok) return { signedUrls: await res.json() };

    let error;
    const clone = res?.clone();
    try {
      error = await res?.json();
    } catch (e) {
      error = await clone?.text();
    }

    if (error) throw { error };
  } catch (e) {
    console.error("Error in getSignedUrl: ", e);
    return { error: "Error getting getSignedUrls: " + (e?.error || "") };
  }
}

/**
 * @param {{uuid: string, title: string, content: string}} setNotes
 * @returns {Promise<{title?: string, content?:string, savedAt?: string|Date, error?: string}>}
 */
export async function setUserNotes({ uuid, title, content }) {
  // Shape: `id` serial, `uuid` text, `title` text, `content` text, `savedAt` TIMESTAMPTZ,
  try {
    if (!uuid) throw "Missing parameters";

    const [res1] = await db`select id from private.notes where uuid = ${uuid}`;
    const { id } = res1 || {};

    if (!id) {
      //A note did not exist before; Insert
      const [res2] =
        await db`insert into private.notes (uuid, title, content, savedAt) values (${uuid}, ${title}, ${content}, now()) returning *`;

      // `if` irrelevant, should throw if insert fails.
      const { title, content, savedAt } = res2 || {};
      return { title, content, savedAt };
    }

    // Note exists; Update
    const [res2] =
      await db`update private.notes set title = ${title}, content = ${content}, savedAt = now() where uuid = ${uuid} returning *`;

    const { title, content, savedAt } = res2 || {};
    return { title, content, savedAt };

    // should throw if update fails
  } catch (e) {
    console.error("Error in setNotes: ", e);
    return { error: "Error in setNotes: " + (e.message || e) };
  }
}

/**
 *
 * @param {string} uuid
 * @returns {Promise<{title?: string, content?:string, savedAt?:string|Date, error?: string}>}
 */
export async function getUserNotes(uuid) {
  try {
    if (!uuid) throw "Missing parameters";

    const [res1] = await db`select * from private.notes where uuid = ${uuid}`;

    // // Not an error, should not treat as such
    // const {id} = res1 || {};
    // if (!id) throw "User has no notes"
    console.log(res1);
    const { title, content, savedAt } = res1 || {};

    return { title, content, savedAt };
  } catch (e) {
    console.error("Error in getNotes: ", e);
    return { error: "Error in getNotes: " + (e.message || e) };
  }
}

//Deprecated -- shots fetched directly from presignedUrl;
// /**
//  * @returns {Promise<{shotBlob: Blob, error: string}>}
//  */
// export async function getDownloadShot(key) {
//   try {
//     //Call in a loop -- Refrieves one shot per call (to fit vercel 4.5mb payload cap)
//     if (!key.trim()) throw { error: "Missing shotkeys!" };

//     const shooterAPI = `${process.env.LAMBDA_SHOOTER_URL}/getShot`;
//     const Authorization = await createJWT();
//     const headers = { Authorization, "Content-Type": "application/json" };
//     const options = { headers, method: "POST", body: JSON.stringify({ key }) };

//     const shot = await fetch(shooterAPI, options);

//     if (!shot.ok) throw { error: "Could not get shot binary for " + key };

//     const shotBlob = await shot.blob();

//     return { shotBlob };
//   } catch (e) {
//     console.error("Error in getDownloadShot", e);
//     return { error: "Error in getDownloadShot: " + e.error };
//   }
// }

//Deprecated: Can download from presignedURL;
// export async function getHtml(key) {
//   try {
//     const shooterAPI = `${process.env.LAMBDA_SHOOTER_URL}/getHtml`;
//     const Authorization = await createJWT();
//     const headers = { Authorization, "Content-Type": "application/json" };
//     const options = { headers, method: "POST", body: JSON.stringify({ key }) };

//     const html = await fetch(shooterAPI, options);

//     if (!html.ok) throw { error: "Could not get html for " + key };

//     return { html: await html.blob() };
//   } catch (e) {
//     console.log(e);
//     return { error: "Error in getHtml: " + e.error };
//   }
// }

/**
 * @param {*} param0
 * @returns {Promise<{count?: number, error?: string}>};
 */
export async function deleteShot({ ids, user, site }) {
  //can send an array of shot IDs
  try {
    if (!ids?.length || !site || !user) throw { error: "Missing Params" };

    !Array.isArray(ids) && (ids = [ids]);
    const u = db(user);
    const htmlCol = db(safeSite(site, "noDots") + "_html_key");
    const shotCol = db(safeSite(site, "noDots") + "_shot_key");

    const [res] =
      //Q: SQL ok?
      await db`delete from public.${u} where id = any(${ids}) returning count(id)`;

    if (!res.count)
      throw { error: "No deletions returned from sql, ids: " + ids };

    //update usermeta to include deleted shot count
    await db`update private.usermeta set total_shots = total_shots + ${r1.length} where username = ${user}`;

    const shotKeysArr = r1.map((s) => s[shotCol]);

    const { error } = await deleteS3Shot(shotKeysArr);
    if (error) throw { error: "Could not delete shot" };

    return { count: res.count };
  } catch (e) {
    console.error("Error in deleteShot: ", e);
    return { error: `Could not delete shot: ${e.error}` };
  }
}

export async function setShotViewed({ site, ids, user }) {
  //call from frontend when user opens unviewed images
  // sets viewed in user's table to true: ids: [] -- will call per opened shot or selectedShots.

  try {
    if (!user || !site || !ids) throw { error: "Missing parameters" };

    !Array.isArray(ids) && (ids = [ids]);

    const u = db(user);
    const sS = safeSite(site);
    const shotCol = db(`${safeSite(site, "noDots")}_shot_key`);

    await db`update public.${u} set viewed = true where ${shotCol} is not null and id = any(${ids})`;

    //Store current viewedId with site filter applied to the existing viewedId array.
    await db`update private.users set "viewedId" = array_append(array(select v from unnest("viewedId") as v where v->>'site' is not null and v->> 'site' != ${sS}), jsonb_build_object('site', ${sS}::text, 'lastId', ${ids.at(-1)}::int) ) where username = ${user}`;
    return { error: null };
  } catch (e) {
    console.error("error in setEntryViewed: ", e);
    return { error: "couldn't setEntryViewed: " + (e.error || "") };
  }
}

/**
 * @param {*} user
 * @returns {Promise<{allSitesUnvieweds?: unviewedType[], error?: string}>}
 */
export async function getUnviewedShotIds(user) {
  //unviewed: {site, count}
  //Gets the number of unopened keys per site
  try {
    const { tableName, userSites } = await getUserSites({ user });
    if (!userSites) throw { error: "User has no sites" };
    const u = db(tableName);

    const allSitesUnvieweds0 = userSites.map(async (s) => {
      const shotCol = db(`${safeSite(s.site, "noDots")}_shot_key`);
      try {
        const uv =
          await db`select id from public.${u} where ${shotCol} is not null and viewed = false::boolean`;
        const unvieweds = uv.map((uv) => uv.id); //gets unviewed ids;
        return { site: s.site, unvieweds };
      } catch (e) {
        console.error("Error in getUnviewedShotIds > userSites.map: ", e);
        return { site: s.site, unvieweds: [] };
      }
    });

    const allSitesUnvieweds = await Promise.all(allSitesUnvieweds0);
    return { allSitesUnvieweds };
  } catch (e) {
    console.error("Error in getUnviewedShotIds. ", e);
    return { error: "Could not get unviewed keys. " + (e.error || "") };
  }
}

/**
 * @param {string} user
 * @returns {Promise<{crons:Array<{cron: string}>, error?:string}>}
 */
export async function getCrons() {
  // Returns an array of available cron schedules; can handle empty crons in frontend -- no need for '!res' throw
  try {
    const cronsArr = await db`select cron from private.crons`;
    const crons = cronsArr.map((c) => ({ cron: c.cron.cronValue }));
    return { crons };
  } catch (e) {
    console.error("Error in getCrons", e);
    return { error: "Error in getCrons: " + (e.error || "") };
  }
}

//-------> User control

export async function checkUser({ username, password }) {
  //uid is defined only when the pass is matched
  try {
    if (!username) throw { error: "Missing credentials" };
    const r =
      await db`select username as user, password as pass, uuid, s."sessionId" as "sid" from private.users u left join private.sessions s on u.uuid = s.uuid where username = ${username}`;
    if (!r.length) throw { error: "User does not exist" };

    const samePass = await bcrypt.compare(password, r[0].pass);
    if (samePass) return { user: r[0].user, sid: r[0].sid, uid: r[0].uuid };
    else return { user: r[0].user };
  } catch (e) {
    console.error("Error in checkUser: ", e);
    return { error: e.error || "Couldn't confirm user." };
  }
}

export async function createUser({ userPass, safeSD }) {
  //creates a record for new user in user table, optionally adding cron schedule (safeSD) if included.
  try {
    const { username, password } = userPass || {};
    if (!username || !password) throw { error: "Missing parameters" };

    const { user } = await checkUser({ username, password });
    if (user) throw { error: "User Exists! Sign in instead." };

    const cookie = await createCookie();
    const token = await getToken(cookie);
    const uuid = v4();
    const safePass = await bcrypt.hash(password, 11);

    safeSD && (safeSD = { ...safeSD, active: true });

    const sCol = safeSD ? db`, sites` : db``;
    const sVal = safeSD ? db`, array[${safeSD}::jsonb]` : db``;

    await db`insert into private.users (username, password, uuid ${sCol}) values (${username}, ${safePass}, ${uuid} ${sVal} )`;
    await db`insert into private.sessions (uuid, "sessionId") values (${uuid}, ${token})`;

    return { cookie, safeSD };
  } catch (e) {
    console.error("Error in createUser: ", e);
    return { error: "Couldn't create user. " + (e.error || "") };
  }
}

export async function deleteUser(user, delPass) {
  //verify password in top module;
  try {
    let delReady = false;
    let deletionDue;

    if (!delPass) {
      const threeWeeks = new Date(Date.now() + 3 * 7 * 24 * 3600 * 1000); //3 weeks from request;
      // await db`update private.users set "deletionAttempt" = (case when "deletionAttempt" is not null then "deletionAttempt" else ${nextMonth} end) where username = ${user} returning "deletionAttempt"`;
      const msg = `An attempt at deleting your account was made, and this will be possible on \'${threeWeeks.toLocaleString()}\' with or without your password. To prevent this, simply delete this notification or uncheck \"Delete Account anyway\" in profile.`;

      const [res1] =
        await db`update private.users set "deletionAttempt" = (case when "deletionAttempt" ->> 'message' is not null then "deletionAttempt" else jsonb_build_object('deletionDue', ${threeWeeks}, 'message', ${msg} ) end) where username = ${user} returning "deletionAttempt"`;
      const { deletionAttempt } = res1 || {};
      deletionDue = deletionAttempt?.deletionDue;

      if (new Date(deletionDue) < new Date()) delReady = true;
    }

    if (delPass || delReady) {
      //Store usage data on user deletion
      const [res2] = await db`select count(*) from public.${db(user)}`;
      const { count } = res2 || {};
      await db`update private.usermeta m set joined_on = u.created, deleted_on = now(), total_shots = total_shots + ${count || 0} from (select * from private.users where username = ${user}) as u where m.username = ${user}`;

      await db`delete from private.users where username = ${user}`;
      await db`drop table public.${db(user)}`;
      return { deletionDue, deleted: true };
    }

    return { deletionDue, deleted: false };
  } catch (e) {
    console.error("Error in deleteUser: ", e);
    return { error: "Couldn't delete user." };
  }
}

export async function cancelDeleteUser(user) {
  try {
    const r1 =
      await db`update private.users set "deletionAttempt" = null where username = ${user}`;
    return { error: null };
  } catch (e) {
    console.error("Trouble canceling 'delete account' action", e);
    return { error: "Trouble canceling 'delete account'!" };
  }
}

/**
 * @param {*} param0
 * @typedef {{site:string, cron:string, range:{start:number, end:number}, active: boolean}} userSite
 * @returns {Promise<{tableName?: string, userSites?: userSite[], maxCrons?: number, error?: string}>}
 */
export async function getUserSites({ user }) {
  //userSites: {site, cron, range}[]
  try {
    if (!db) throw { error: "Db uninitialised!" };
    if (!user) throw { error: "Unknown user!" };

    const [res1] =
      await db`select table_name as "tableName" from information_schema.tables where table_schema = 'public' and table_name = ${user}`;
    const [res2] =
      await db`select sites as "userSites", "maxCrons" from private.users where username = ${user}`;

    // normalise to a result var then do guarded destructure
    const { tableName } = res1 || {};
    const { userSites, maxCrons } = res2 || {};
    if (!tableName) throw { error: "Could not get user table!" };
    if (!userSites) throw { error: "User has no sites!" };

    return { tableName, userSites, maxCrons };
  } catch (e) {
    console.error(`Error in getUserSites: `, e);
    return { error: `Error in getUserSites: ${e.error}` };
  }
}

// // Redundant -- can get active sites from getUserSites
// export async function getActiveSites(user) {
//   //for this, set active: true on all new site/cron addition and false on stale or deactivation
//   try {
//     const { userSites, maxCrons, error } = await getUserSites({ user });
//     if (!maxCrons) throw { error: 'User "maxCrons" missing.' };
//     if (error) throw error;

//     const activeSites = userSites?.filter((s) => s.active == true);
//     const canAddSite = (activeSites?.length || 0) < maxCrons;

//     return { canAddSite, maxCrons, activeSites, userSites };
//   } catch (e) {
//     console.error("in getActiveSites: ", e);
//     return { canAddSite: false, error: e.error || "Cannot add site!" };
//   }
// }

export async function setSiteInactive({ site, cron, user }) {
  //sets site in userSites to inactive -- can optionally deletes all site rows from user table;
  try {
    if (!site || !cron || !user) throw { error: "Missing parameters" };
    if (!db) throw { error: "Db uninitialized!" };

    const sCol = safeSite(site, "noDots");

    const r2 =
      await db`update private.users set sites = array( select (case when s ->> 'site' = ${site} and s ->> 'cron' = ${cron} then jsonb_set(s, '{active}', 'false'::jsonb ) else s end ) from unnest(sites) as s ) where username = ${user}`;

    //Uncomment to delete all siteRows from user table -- unrecommened as user may reset as active and prefer a resumed schedule;
    // const r3 = await db`delete from public.${db(user)} where ${sCol} is not null`;
    return { error: null };
  } catch (e) {
    console.error("In setSiteInactive: ", e);
    return { error: "Couldn't set site inactive." };
  }
}

// /**
//  * @typedef {{id?:number, date?:Date, msg:string, title:string, danger?:boolean}} notiData
//  * @param {{notiData: notiData, user?:string | string[], del?:boolean, adminLog?:boolean }} notiData
//  * @returns {Promise<{id: number, error: string}>}
//  */
// export async function previousSetNotification({
//   notiData,
//   user,
//   del,
//   adminLog,
// }) {
//   // Changing from users.notifications:jsonb[] to notifications table
//   // Table structure : id, title, message, date, danger?, unread

//   /* notiData: {id?, date?. msg, danger};
//    * sets notification enmass for users (user[]) or just 1 user (user); sets to Admin 'errorLog: {user, cron, error}' when 'adminLog = true';
//    * uses same id for a passed array of users -- non unique ids shouldn't pose security problems.
//    */

//   try {
//     if (!db) throw { error: "Db uninitialised" };

//     function ID() {
//       return Math.floor(Math.random() * 1000000);
//     }

//     const { id: i, date: d, msg, danger } = notiData;

//     //adminLog msg can be object
//     const message = typeof msg == "string" ? msg.trim() : msg;

//     if (!message && !del) throw { error: "Message missing in delete request!" };
//     if (del && !i) throw { error: "ID missing in delete request!" };

//     const u = Array.isArray(user) ? user : [user];
//     const id = i || ID();
//     const date = d || new Date();
//     const noti = { id, date, message, danger };

//     if (!del) {
//       // Insert notification action
//       u[0] &&
//         (await db`update private.users set notifications = array_append(notifications, ${noti}::jsonb ) where username = any(${u})`);
//       adminLog &&
//         (await db`insert into private."errorLogs" (error, id) values (${{ date, message }}, ${id})`);
//     } else {
//       // Delete notification action
//       u[0] &&
//         (await db`update private.users set notifications = array(select n from unnest(notifications) as n where n ->> 'id' != ${id}) where username = any(${u})`);
//       adminLog &&
//         (await db` delete from private."errorLogs" where id = ${id} `);
//     }

//     return { id };
//   } catch (e) {
//     console.error("Error in notifyEntry: ", e);
//     return {
//       error: "Could not set or delete notification. " + (e?.error || ""),
//     };
//   }
// }

/**
 * @typedef {{ids?:number|number[], user?:string|string[], msg?:string, title?:string, danger?:boolean, site?:string, cron?:string}} notiData
 * @param {{notiData: notiData, userLog?:boolean, del?:boolean, adminLog?:boolean }}
 * @returns {Promise<{ids?:number[], error?: string}>}
 */
export async function setNotification({ notiData, userLog, adminLog, del }) {
  // Can add or delete notifications by id in latter
  // notifications structure : id, title, message, date, danger?, unread
  // errorLog structure : id, title, message, date, cron, site, users:[], unread

  /* notiData: {id?, msg, title, danger?, site?, cron?, users};
   * users used as where clause for enmass notifications (users: user[] | user) when userLog;
   * users used as error value when adminLog
   */

  try {
    let { ids: id, msg, title, danger, cron, site, user } = notiData;

    if (!msg && !del) throw "Message missing and it is not a delete request!";
    //adminLog msg can be object
    const message = typeof msg == "string" ? msg.trim() : JSON.stringify(msg);

    // function ID() {
    //   return Math.floor(Math.random() * 1000000);
    // }

    // normalise id as array, as user can select multiple notifications for deletion;
    const ids0 = Array.isArray(id) ? id : [id];
    const ids = ids0?.filter(Boolean); //filterout [undefined]

    if (del && !ids?.length)
      throw "You must pass 'id' in a 'Delete Notification' request!";

    // Normalise users to array, an array of users can be passed to pass a general notification
    let u = Array.isArray(user) ? user : [user];
    u = u.filter(Boolean);
    // const ids = ids?.length ? ids : [ID()]; // Id is passed on del, else Create a unique Id -- no need for this, id is auto created

    // Handle user notifications table
    let res1;
    if (userLog) {
      console.log("In setNotification > if userLog");
      // delete exiting notification
      if (del)
        res1 =
          // any(u) as different users may have same id in mass insert.
          // any(ids) as user may want to delete multiple notifications.
          await db`delete from private.notifications where id = any(${ids}) and user = any(${u}) returning id`;
      // Insert user notification
      if (!del)
        res1 =
          // In insert you can put only one user, rows per user so u[0] -- can change to mass insert later
          await db`insert into private.notifications ( title, message, danger, site, cron, "user") 
          values ( ${title}, ${message}, ${danger ?? true}, ${site ?? null}, ${cron ?? null}, ${u[0] ?? null} ) returning id`;
    }

    // Handle admin error logs table
    if (adminLog) {
      console.log("In setNotification > if adminLog");
      if (del)
        res1 =
          await db`delete from private."errorLogs" where id = any(${ids}) returning id`;
      // add a notification
      if (!del)
        res1 =
          await db`insert into private."errorLogs" (title, message, site, cron, users) 
      values (${title}, ${message}, ${site ?? null}, ${cron ?? null}, ${u ?? null} ) returning id`;
    }

    const res_ids = res1?.map((r) => r.id);
    console.log("In setNotification:", { res_ids });

    return { ids: res_ids };
  } catch (e) {
    console.error("Error in setNotification: ", e);
    return {
      error: "Could not set or delete notification. " + (e?.error || ""),
    };
  }
}

/**
 * @param {{ids?:number|number[], user?:string, adminRole?:boolean, readAll?:boolean }}
 * @returns {Promise<{ids?: number[], error?: string}>}
 */
export async function readNotification({ ids, user, adminRole, readAll }) {
  try {
    if (!user && !adminRole) throw "Invalid Parameters! Must be admin or user";
    // if ids is not a number or number array and 'readAll' is false
    // If is array and array is populated set to eId else wrap value in array
    ids = Array.isArray(ids) && ids?.[0] ? ids : [ids];
    // if no value is wraped in array: set to null
    ids = ids?.length ? ids : null;

    if (!ids || (ids && !ids.length && !readAll))
      throw "Must pass Notification 'Id' or 'readAll' parameter";

    const clause = ids ? db`where id = any(${ids})` : db``;

    // if !id then assume readAll and perform read on all entries
    const userClause = ids ? db`and user = ${user}` : db`where user = ${user}`;

    let res1;
    if (adminRole) {
      res1 =
        await db`update private."errorLogs" set unread = false ${clause} returning id`;

      if (res1?.length > 0) {
        const lastReadId = Math.max(...res1.map((r) => r.id));
        await db`update private.settings set "lastReadErrorLogId" = ${lastReadId}`;
      }
    }
    if (!adminRole) {
      res1 =
        await db`update private.notifications set unread = false ${clause} ${userClause} returning id`;

      if (res1?.length > 0) {
        const lastReadId = Math.max(...res1.map((r) => r.id));
        await db`update private.users set "lastReadNotificationId" = ${lastReadId}`;
      }
    }

    const res_ids = res1.map((r) => r.id) || {};
    return { ids: res_ids };
  } catch (e) {
    console.error("Error in readNotification", e);
    return { error: "Error in readNotification" + (e?.message || e) };
  }
}
/**
 * @param {{user:string, adminRole?:boolean, tier?:number, next?:boolean, id?:number|number[] }} user
 * @returns {Promise<{notificationData?: notificationData, error?: string}>}
 */
export async function getNotification({ user, adminRole, next, id }) {
  //Pass admin and tier for admin logs

  try {
    if (!user && !adminRole) throw "Invalid Parameters! Must be admin or user";

    let res2;

    // if adminRole -- fetch from errorLogs
    if (adminRole) {
      let lastId;
      let clause;
      // If no Id, get last read Error log or first log
      if (!id) {
        const [res1] =
          await db`select "lastReadErrorLogId" as "lastId" from private.settings where id = 1`;
        lastId = res1?.lastId;
        // Considers only init fetch -- No need for `next` condition to render `<= lastId` since `next == true`
        clause = db`id >= ${res1?.lastId || 1}`;
      } else {
        // If id then use cursor
        clause = next ? db`id > ${id}` : db`id < ${id}`;
      }

      res2 =
        await db`select * from private."errorLogs" where ${clause} order by id asc limit 20`;

      // When there is no new notifications on init fetch (!id > lastId): fetch older
      if (lastId && !res2?.length) {
        clause = db`id <= ${lastId}`;
        res2 =
          await db`select * from private."errorLogs" where ${clause} order by id asc limit 20`;
      }
    }
    if (!adminRole) {
      let clause;
      let lastId;
      if (!id) {
        const [res1] =
          await db`select "lastReadNotificationId" as "lastId" from private.users where username = ${user}`;
        lastId = res1?.lastId;
        clause = db`id >= ${lastId || 1}`;
      } else {
        clause = next ? db`id > ${id}` : db`id < ${id}`;
      }

      res2 =
        await db`select * from private.notifications where user = ${user} and ${clause} order by id asc limit 20`;

      // When there is no new notifications on init fetch (!id > lastId): fetch older
      if (lastId && !res2?.length) {
        clause = db`id <= ${lastId}`;
        res2 =
          await db`select * from private.notifications where user = ${user} and ${clause} order by id asc limit 20`;
      }
    }

    // No need for reverse if order direction is always asc (1,2,8,9)
    // Thought using `<` itenary would make return order `desc`, but now realise `no`, return order is explicitly by `asc`
    // if (!next) res2.reverse();

    const notificationData = {
      notifications: res2 || [],
      nextCursor: res2.at(-1)?.id || 0,
      prevCursor: res2.at(0)?.id || 0,
      noMoreNext: !res2?.length ? true : !!next && res2.length < 20,
      noMorePrev: !res2?.length ? true : !next && res2.length < 20,
    };
    return { notificationData };
  } catch (e) {
    console.error("Error in getNotification", e);
    return { error: "Error in getNotification" + (e?.message || e) };
  }
}

//------------ User session
export async function createSession(password, username, expires) {
  //call after validateSession -- which checks that a session is not active.
  try {
    if (!password || !username) throw { error: "Missing credentials" };

    const { uid } = await checkUser({ username, password });
    if (!uid) throw { error: "Wrong Username or Password!" };

    const cookie = await createCookie();
    const token = await getToken(cookie);
    const [res1] =
      await db`update private.sessions s set "sessionId" = ${token}, expires = ${expires} from private.users u where s.uuid = u.uuid and s.uuid = ${uid} returning u.username`;
    const { username } = res1 || {};

    //can set fingerprint ID -- nope, handled elsewhere;

    return { cookie, user: username };
  } catch (e) {
    console.error("Error in createSession: ", e);
    return { error: e?.error || "Couldn't create session!" };
  }
}

/**
 * @param {{token: string, expires?: Date }} args
 * @returns {Promise<{ user: string, uid: string, joined: string, error?: string, memberTitle: title, tier: number}>}
 */
export async function getSession({ token, expires }) {
  //scrap isAdmin -- will need to do db check before retrieving sensitive info, so must get admin status in function -- same thing -- I can get from validateSession in said function.
  // Using levels for member tiers: level 1,2,3 (members), level 4,5 (Admins)
  //Call with expires to update lastLog else it retrieves session.
  try {
    if (!token) throw { error: "No Cookie Token" };

    // expires Value is passed; then update session with new expiry date
    if (expires) {
      await db`update private.sessions set "lastLog" = now(), expires = ${expires} where "sessionId" = ${token}`;
      return {};
    }

    //Included deletionAttempt to userData, will use this as a delete Account indicator in Accounts
    const [userData] =
      await db`select u.username as user, u.uuid as uid, u.tier, u.created as joined, u."deletionAttempt" 
      expires from private.sessions s inner join private.users u on s.uuid = u.uuid where s."sessionId" = ${token}`;

    if (!userData) throw { error: "Unknown user" };

    if (new Date() > new Date(userData.expires))
      throw { error: "Session expired!" };

    console.log("in getSession. Valid user: ", userData);

    const title = ["", "Regular", "Premium", "Moderator", "Admin"];
    const memberTitle = title[userData?.tier];

    return { ...userData, memberTitle };
  } catch (e) {
    console.error("Error in validateSession: ", e);
    return { error: "Trouble validating user! " + (e.error || "") };
  }
}

export async function deleteSession(token) {
  try {
    if (!token) throw { error: "Empty token string" };

    await db`update private.sessions set "sessionId" = null, expires = now() where "sessionId" = ${token}`;
    return { error: null };
  } catch (e) {
    console.error("in deleteSession. Error: ", e);
    return { error: "Couldnt delete session. Something went wrong!" };
  }
}
