/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import * as DataStore from "@api/DataStore";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { findStoreLazy } from "@webpack";
import { RelationshipStore } from "@webpack/common";

const logger = new Logger("QuietRequests");

const MessageRequestStore = findStoreLazy("MessageRequestStore");

const FRIENDS_ROUTE = "/channels/@me";
const MSGREQ_ROUTE = "/message-requests";
const DATA_FRIENDS = "QuietRequests_seenFriends";
const DATA_MSGS = "QuietRequests_seenMsgs";

// IDs the user has already seen (persisted). Rebuilt to exactly the currently-pending
// set each time the relevant tab is opened, so it never grows unbounded and resolved
// requests fall out automatically.
let seenFriends = new Set<string>();
let seenMsgs = new Set<string>();

const settings = definePluginSettings({
    friendRequests: {
        type: OptionType.BOOLEAN,
        description: "Once you open the Friends tab, stop counting those friend requests in the badge (they stay in your Pending list).",
        default: true,
        restartNeeded: false
    },
    messageRequests: {
        type: OptionType.BOOLEAN,
        description: "Once you open Message Requests, stop counting those in the badge (they stay in your Message Requests list).",
        default: true,
        restartNeeded: false
    }
});

/** Currently-pending incoming friend request user IDs. */
function pendingFriendIds(): string[] {
    try {
        const sinces = RelationshipStore.getSinces();
        return Object.keys(sinces).filter(id => RelationshipStore.isUnfilteredPendingIncoming(id));
    } catch (e) {
        logger.error("pendingFriendIds failed:", e);
        return [];
    }
}

/** Currently-pending message request channel IDs. */
function msgRequestIds(): string[] {
    try {
        const ids = MessageRequestStore.getMessageRequestChannelIds();
        return ids ? [...ids] : [];
    } catch (e) {
        logger.error("msgRequestIds failed:", e);
        return [];
    }
}

function unseenFriendCount(): number {
    return pendingFriendIds().filter(id => !seenFriends.has(id)).length;
}

function unseenMsgCount(): number {
    return msgRequestIds().filter(id => !seenMsgs.has(id)).length;
}

const plugin = {
    name: "QuietRequests",
    description: "Friend requests and message requests you have already seen stop counting toward the notification badge (home button, Friends and Message Requests items, and the taskbar). Nothing is accepted or declined. Opening the tab marks its requests as seen. New requests still show up once.",
    authors: [{ name: "erik", id: 0n }],
    tags: ["Notifications", "Friends", "Customisation"],
    settings,

    // Saved originals so we can restore on stop().
    _origPendingCount: null as null | (() => number),
    _origMsgCount: null as null | (() => number),

    /** Mark all currently-pending friend requests as seen and refresh badges. */
    markFriendsSeen() {
        if (!settings.store.friendRequests) return;
        seenFriends = new Set(pendingFriendIds());
        DataStore.set(DATA_FRIENDS, [...seenFriends]).catch(e => logger.error("save friends failed:", e));
        try { (RelationshipStore as any).emitChange(); } catch { }
    },

    /** Mark all currently-pending message requests as seen and refresh badges. */
    markMsgsSeen() {
        if (!settings.store.messageRequests) return;
        seenMsgs = new Set(msgRequestIds());
        DataStore.set(DATA_MSGS, [...seenMsgs]).catch(e => logger.error("save msgs failed:", e));
        try { (MessageRequestStore as any).emitChange(); } catch { }
    },

    /** React to navigation: opening a tab counts as seeing its requests. */
    onRoute() {
        try {
            const path = window.location.pathname;
            if (path === MSGREQ_ROUTE) this.markMsgsSeen();
            else if (path === FRIENDS_ROUTE) this.markFriendsSeen();
        } catch (e) {
            logger.error("onRoute failed:", e);
        }
    },

    flux: {
        ROUTE_CHANGED() { plugin.onRoute(); },
        CHANNEL_SELECT() { plugin.onRoute(); },
        // If a new friend request arrives while the Friends tab is already open,
        // mark it seen too, since it is on screen.
        RELATIONSHIP_ADD() {
            if (window.location.pathname === FRIENDS_ROUTE) plugin.markFriendsSeen();
        }
    },

    async start() {
        const R = RelationshipStore as any;
        const M = MessageRequestStore as any;

        // Install overrides that subtract seen requests from the counts the badges read.
        this._origPendingCount = R.getPendingCount.bind(R);
        this._origMsgCount = M.getMessageRequestsCount.bind(M);

        R.getPendingCount = () =>
            settings.store.friendRequests ? unseenFriendCount() : this._origPendingCount!();
        M.getMessageRequestsCount = () =>
            settings.store.messageRequests ? unseenMsgCount() : this._origMsgCount!();

        // Load persisted "seen" sets, then apply to the current view + refresh badges.
        try {
            const [f, m] = await Promise.all([
                DataStore.get<string[]>(DATA_FRIENDS),
                DataStore.get<string[]>(DATA_MSGS)
            ]);
            if (f) seenFriends = new Set(f);
            if (m) seenMsgs = new Set(m);
        } catch (e) {
            logger.error("load seen sets failed:", e);
        }

        this.onRoute();
        try { R.emitChange(); } catch { }
        try { M.emitChange(); } catch { }
    },

    stop() {
        const R = RelationshipStore as any;
        const M = MessageRequestStore as any;
        if (this._origPendingCount) R.getPendingCount = this._origPendingCount;
        if (this._origMsgCount) M.getMessageRequestsCount = this._origMsgCount;
        this._origPendingCount = null;
        this._origMsgCount = null;
        try { R.emitChange(); } catch { }
        try { M.emitChange(); } catch { }
    }
};

export default definePlugin(plugin);
