# Vencord Userplugins

A few [Vencord](https://vencord.dev) userplugins for reducing notification noise and cleaning up Discord's UI.

Note: userplugins only work on a Vencord dev build (Vencord installed from source). They cannot be added to the normal one-click Vencord install. See [Installing](#installing) below.

## Plugins

### HideAdChannels
Hides any channel whose name contains one of your keywords. The default keyword is `advert`, which matches `advert`, `adverts`, `advertisement`, and `advertisements`.

- Removes the channel from the channel list, so there is no channel, no unread badge, and no mention count.
- Stops pings and notifications from matching channels.
- Clears pings that already exist on those channels when Discord starts.
- Settings: comma-separated keywords, a hide-from-list toggle, a suppress-notifications toggle, and a reveal toggle to show hidden channels again.

### QuietRequests
Friend requests and message requests you have already seen stop counting toward the notification badge. This covers the Discord home button, the Friends and Message Requests items, and the OS taskbar or dock badge.

- Nothing is accepted or declined. The requests stay where they are.
- Opening the Friends tab or Message Requests marks the current ones as seen.
- A new request still shows up once. The seen state is saved across restarts.
- Settings: separate toggles for friend requests and message requests.

### QuietFolders
Choose which server folders hide their unread indicator and which keep showing it.

- Per-folder on/off switches in the plugin settings, listed by folder name.
- Only the folder's own unread indicator is hidden. Servers inside an opened folder are not affected.
- The choices are saved across restarts.

## Installing

You need Vencord running from source.

1. Install [Git](https://git-scm.com/), [Node.js](https://nodejs.org/) (LTS), and pnpm (`npm i -g pnpm`).
2. Clone Vencord and install dependencies:
   ```sh
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install
   ```
3. Add the plugins. Create `src/userplugins` if it does not exist, then add the plugin folders you want:
   ```sh
   git clone https://github.com/erikpennyton-cell/vencord-userplugins src/userplugins/extra
   ```
   You can also just copy any of the `hideAdChannels`, `quietRequests`, or `quietFolders` folders into `src/userplugins/`.
4. Build and inject:
   ```sh
   pnpm build
   pnpm inject
   ```
5. Restart Discord, then enable the plugins under Settings > Vencord > Plugins.

Full guide: https://docs.vencord.dev/installing/custom-plugins/

## Updating

After editing or pulling new versions, run `pnpm build` and reload Discord (Ctrl+R).

## License

GPL-3.0-or-later, the same license as Vencord.
