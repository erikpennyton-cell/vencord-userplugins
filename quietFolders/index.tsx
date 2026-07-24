/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { FormSwitch } from "@components/FormSwitch";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { findStoreLazy } from "@webpack";
import { Forms, useState } from "@webpack/common";

const logger = new Logger("QuietFolders");
const SortedGuildStore = findStoreLazy("SortedGuildStore");
const STYLE_ID = "vc-quiet-folders";

interface FolderInfo {
    id: string;
    name: string;
    count: number;
}

/** The user's server folders (only real folders, which have a folderId). */
function getFolders(): FolderInfo[] {
    try {
        return (SortedGuildStore.getGuildFolders() || [])
            .filter((f: any) => f.folderId != null)
            .map((f: any) => ({
                id: String(f.folderId),
                name: f.folderName || "Unnamed folder",
                count: f.guildIds?.length ?? 0
            }));
    } catch (e) {
        logger.error("getFolders failed:", e);
        return [];
    }
}

/**
 * CSS that hides the aggregate unread pill for each selected folder. A folder's list
 * item is tagged data-list-item-id="guildsnav___<folderId>", so :has() lets us scope
 * to exactly that folder; its own pill is the first-child wrapper of the folderGroup.
 */
function buildCss(hidden: Record<string, boolean>): string {
    return Object.keys(hidden)
        .filter(id => hidden[id])
        .map(id =>
            `[class*="folderGroup"]:has([data-list-item-id="guildsnav___${id}"]) > [class*="listItem"]:first-child > [class*="wrapper_"]{display:none !important;}`
        )
        .join("\n");
}

function applyStyle() {
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
        el = document.createElement("style");
        el.id = STYLE_ID;
        document.head.appendChild(el);
    }
    el.textContent = buildCss(settings.store.hiddenFolders || {});
}

const FolderList = ErrorBoundary.wrap(() => {
    const [, forceUpdate] = useState({});
    const folders = getFolders();
    const hidden: Record<string, boolean> = settings.store.hiddenFolders || {};

    return (
        <Forms.FormSection>
            <Forms.FormTitle>Hide the unread indicator on these folders</Forms.FormTitle>
            <Forms.FormText style={{ marginBottom: 8 }}>
                Turn a folder ON to hide its unread indicator. Folders left OFF keep showing
                it. Servers inside an opened folder are not affected.
            </Forms.FormText>

            {folders.length === 0 && (
                <Forms.FormText>No server folders found. Create one, then reopen this page.</Forms.FormText>
            )}

            {folders.map(f => (
                <FormSwitch
                    key={f.id}
                    title={f.name}
                    description={`${f.count} server${f.count === 1 ? "" : "s"}`}
                    value={!!hidden[f.id]}
                    onChange={v => {
                        settings.store.hiddenFolders = { ...hidden, [f.id]: v };
                        applyStyle();
                        forceUpdate({});
                    }}
                />
            ))}
        </Forms.FormSection>
    );
});

const settings = definePluginSettings({
    hiddenFolders: {
        type: OptionType.COMPONENT,
        component: FolderList,
        default: {} as Record<string, boolean>
    }
});

export default definePlugin({
    name: "QuietFolders",
    description: "Choose which server folders hide their unread indicator and which keep showing it. Per-folder toggles in settings.",
    authors: [{ name: "erik", id: 0n }],
    tags: ["Folders", "Customisation", "Notifications"],
    settings,

    start() {
        applyStyle();
    },

    stop() {
        document.getElementById(STYLE_ID)?.remove();
    }
});
