/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, FluxDispatcher, GuildChannelStore, GuildStore, ReadStateStore } from "@webpack/common";

const logger = new Logger("HideAdChannels");

const settings = definePluginSettings({
    keywords: {
        type: OptionType.STRING,
        description: "Comma-separated words. A channel is hidden if its name contains ANY of these (case-insensitive). \"advert\" catches advert/adverts/advertisement/advertisements. Add more like: advert, promo, ads",
        default: "advert",
        restartNeeded: false
    },
    hideFromList: {
        type: OptionType.BOOLEAN,
        description: "Hide matching channels from the channel list entirely.",
        default: true,
        restartNeeded: false
    },
    suppressNotifications: {
        type: OptionType.BOOLEAN,
        description: "Suppress pings, notifications, unread badges and mentions from matching channels (also clears existing ones).",
        default: true,
        restartNeeded: false
    },
    revealAll: {
        type: OptionType.BOOLEAN,
        description: "Temporarily show all hidden channels again. Reload (Ctrl+R) after changing this.",
        default: false,
        restartNeeded: false
    }
});

/** The configured keywords, lowercased and trimmed. */
function getKeywords(): string[] {
    return (settings.store.keywords ?? "")
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
}

/** Does this channel name contain any configured keyword? */
function nameMatches(name?: string | null): boolean {
    if (!name) return false;
    const lower = name.toLowerCase();
    return getKeywords().some(kw => lower.includes(kw));
}

/** Mark every matching channel across all servers as read, clearing its pings/unread. */
function ackAdChannels(): void {
    try {
        if (!settings.store.suppressNotifications) return;

        const channels: Array<{ channelId: string; messageId: string | null; readStateType: number; }> = [];

        for (const guild of Object.values(GuildStore.getGuilds())) {
            const guildChannels = GuildChannelStore.getChannels((guild as any).id);
            if (!guildChannels) continue;

            const all = [
                ...(guildChannels.SELECTABLE ?? []),
                ...(guildChannels.VOCAL ?? [])
            ];

            for (const entry of all) {
                const channel = (entry as any).channel;
                if (!channel || !nameMatches(channel.name)) continue;
                if (!ReadStateStore.hasUnread(channel.id)) continue;

                channels.push({
                    channelId: channel.id,
                    messageId: ReadStateStore.lastMessageId(channel.id),
                    readStateType: 0
                });
            }
        }

        if (channels.length) {
            FluxDispatcher.dispatch({ type: "BULK_ACK", context: "APP", channels });
            logger.info(`Cleared unread/pings for ${channels.length} ad channel(s).`);
        }
    } catch (e) {
        logger.error("ackAdChannels failed:", e);
    }
}

/** Ack now and again shortly after, to catch servers whose channel lists load lazily. */
function ackAdChannelsRepeatedly(): void {
    ackAdChannels();
    for (const delay of [2000, 6000, 15000]) setTimeout(ackAdChannels, delay);
}

export default definePlugin({
    name: "HideAdChannels",
    description: "Hides channels whose name contains one of your keywords. Removes them from the channel list and stops their pings, notifications, and unread badges, including ones that are already there. Supports multiple keywords and a reveal toggle.",
    authors: [{ name: "erik", id: 0n }],
    tags: ["Notifications", "Channels", "Customisation"],
    settings,

    patches: [
        // 1) Hide matching channels from the sidebar. getRenderLevel() hides a channel when the user
        //    lacks VIEW_CHANNEL permission. We make ad channels take that exact same "no access" path,
        //    so they are hidden just like private channels.
        {
            find: '"placeholder-channel-id"',
            replacement: {
                match: /(!\i\.\i\.can\(\i\.\i\.VIEW_CHANNEL,this\.record\))/,
                replace: "($self.shouldHideRecord(this.record)||$1)"
            }
        },
        // 2) Don't let matching channels register unread state / mentions.
        {
            find: '"MessageStore"',
            replacement: {
                match: /(?<=MESSAGE_CREATE:function\((\i)\){)/,
                replace: (_, props) => `if($self.shouldSuppress(${props}.message?.channel_id))return;`
            }
        },
        {
            find: '"ReadStateStore"',
            replacement: {
                match: /(?<=MESSAGE_CREATE:function\((\i)\){)/,
                replace: (_, props) => `if($self.shouldSuppress(${props}.message?.channel_id))return;`
            }
        },
        // 3) Suppress the desktop / in-app notification for matching channels.
        {
            find: ".getDesktopType()===",
            replacement: {
                match: /(\i\.\i\.getDesktopType\(\)===\i\.\i\.NEVER)\)/,
                replace: "$&if($self.shouldSuppress(arguments[0]?.message?.channel_id))return;else "
            }
        }
    ],

    flux: {
        // On (re)connect, clear any pings that already existed on ad channels.
        CONNECTION_OPEN() {
            ackAdChannelsRepeatedly();
        },
        // If an ad message still arrives, clear that channel again.
        MESSAGE_CREATE({ message }: { message?: { channel_id?: string; }; }) {
            if (message?.channel_id && nameMatches(ChannelStore.getChannel(message.channel_id)?.name)) {
                ackAdChannels();
            }
        }
    },

    start() {
        // Clear existing pings on load. Repeat a few times because some servers load
        // their channel list lazily a few seconds after startup.
        ackAdChannelsRepeatedly();
    },

    /** Used by the sidebar-hide patch. `record` is a Discord channel record with `.name`. */
    shouldHideRecord(record: any): boolean {
        try {
            if (!settings.store.hideFromList || settings.store.revealAll) return false;
            return nameMatches(record?.name);
        } catch (e) {
            logger.error("shouldHideRecord failed:", e);
            return false;
        }
    },

    /** Used by notification / unread patches. Independent of the reveal toggle. */
    shouldSuppress(channelId?: string): boolean {
        try {
            if (!settings.store.suppressNotifications || !channelId) return false;
            const channel = ChannelStore.getChannel(channelId);
            return nameMatches(channel?.name);
        } catch (e) {
            logger.error("shouldSuppress failed:", e);
            return false;
        }
    }
});
