# Youtube Music : Redesigned

An unofficial Chrome extension for [YouTube Music](https://music.youtube.com/) with a cover carousel, a compact queue, and a full-screen player with lyrics and a live visualizer.

**[Download ZIP](https://github.com/uraj1/youtube-music-redesigned/archive/refs/heads/main.zip)** &emsp; [Installation guide](#install-from-github) &emsp; [Troubleshooting](#troubleshooting) &emsp; [Report an issue](https://github.com/uraj1/youtube-music-redesigned/issues)

[![Now playing in Chrome with Gehra Hua album art, a live visualizer, playback controls, Lyrics and Up next](design/screenshots/player.jpg)](design/screenshots/player.jpg)

## Inside the app

Captured on YouTube Music in Chrome. Select any screenshot to open it at full size.

| Home | Explore |
| :--- | :--- |
| [![Home with the Focus filter selected, Deep Chill in the carousel and Flow state playlists below](design/screenshots/home.jpg)](design/screenshots/home.jpg) | [![New releases, charts and genres above trending songs and mood collections](design/screenshots/explore.jpg)](design/screenshots/explore.jpg) |
| **Search** | **Charts** |
| [![Search suggestions for Coldplay with artist and song matches](design/screenshots/search.jpg)](design/screenshots/search.jpg) | [![India’s daily and weekly video charts and language collections](design/screenshots/charts.jpg)](design/screenshots/charts.jpg) |
| **Library (signed out)** | **Mini player** |
| [![Library sign-in screen with the player docked along the bottom](design/screenshots/library.jpg)](design/screenshots/library.jpg) | [![Now playing panel with album art, playback controls and upcoming tracks alongside Home](design/screenshots/mini-player.jpg)](design/screenshots/mini-player.jpg) |
| **Up next** | **Lyrics** |
| [![The queue open beside the current track in the expanded player](design/screenshots/queue.jpg)](design/screenshots/queue.jpg) | [![Hindi lyrics for Gehra Hua beside the track title in the expanded player](design/screenshots/lyrics.jpg)](design/screenshots/lyrics.jpg) |

## Install from GitHub

Use Google Chrome on **Windows or macOS**. The extension works in a browser tab and in the desktop app installed through Chrome. The ZIP includes everything you need. Only load extensions from sources you trust.

1. **[Download the ZIP](https://github.com/uraj1/youtube-music-redesigned/archive/refs/heads/main.zip)** or open the green **Code** menu and choose **Download ZIP**.
2. **Extract the download.** On Windows, right-click the ZIP and choose **Extract All**. On macOS, double-click the ZIP in Finder.
3. **Keep the extension folder.** Open the extracted project and move the [`extension`](extension/) folder somewhere permanent, such as Documents. You can rename it to `YouTube Music Redesigned` before loading it. Chrome will keep using this folder.
4. **Open Chrome’s extension settings.** In the Chrome profile you use for YouTube Music, paste `chrome://extensions` into the address bar and press Enter.
5. **Load the folder.** Turn on **Developer mode** in the top right. Click **Load unpacked** and select the folder you kept in step 3. You should see **Youtube Music : Redesigned** in the list.
6. **Open [YouTube Music](https://music.youtube.com/)** or refresh an existing tab. If you use the installed desktop app, close it and reopen it in the same Chrome profile.

> **Which folder do I select?** Choose the folder containing `manifest.json`, `theme.js`, `theme.css`, and `toggle.js`. If you see `README.md` and `src`, open the `extension` folder inside.

## Playback and browsing

<details>
<summary>Cover carousel, Library, queue, lyrics, and keyboard controls</summary>

- Home uses artwork from the current feed. Select a side cover to center it. Select the center cover to open the original item. Use arrows or swipe to browse and switch to the grid for a wider selection. The list icon restores the original shelf and its context menus. Feeds with fewer than five suitable covers keep their original layout.
- Explore uses the site's category and mood buttons. The chart, additional genres, podcasts and release shelves stay on the page. When a label cannot be matched, the native controls remain available.
- Library shows the available filters and recently played items, with the original collection when history is unavailable. **View all** returns to the full native collection. Sign in through YouTube Music to see saved music. When a track is playing on a wide desktop, Library can open the queue panel automatically.
- During audio playback use **Show now playing panel** for the compact queue. Its down arrow returns to the dock. **Expand player**, the cover and the fullscreen control open the same immersive view. Leaving fullscreen stays in that view. Close it with the down arrow or Escape. Ads and video stay in the native player.
- In the expanded player, a ribbon behind the artwork follows the track’s bass, midrange and treble. The extension analyzes a copy of the song in memory and never saves or transmits audio. No microphone or tab permission is needed. The ribbon fades when paused or muted, and stays off with reduced motion or when Chrome restricts access to the track.
- During playback the center button fades after one second of inactivity. The other immersive controls fade after five seconds. Move the pointer, touch the screen or press a key to reveal them. Queue and Lyrics stay visible until dismissed. **Native lyrics**, **Edit queue**, Related, voting and menus hand control back to YouTube Music. Available actions, artwork resolution and timed lyrics depend on the track and account.
- Scroll rails with a trackpad, touch, mouse drag, Shift + wheel or arrow keys on focused items. Search, account, playlist management and sign-in use the original site.

</details>

## Switch views, update, or remove

- **Switch views** with the layers icon in the YouTube Music header or the extension button in Chrome. Click again to restore the redesign.
- **Update manually** when a new version is available. Download and extract the latest ZIP. Copy the contents of its `extension` folder into the folder Chrome already uses, replacing the old files. Click the circular **Reload** arrow on the extension at `chrome://extensions`, then refresh YouTube Music or reopen the app.
- **Remove** the extension from `chrome://extensions` by clicking **Remove** and confirming. You can then delete the folder you saved.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| “Manifest file is missing or unreadable” | Extract the ZIP first. Choose the folder that directly contains `manifest.json`. |
| Chrome cannot load `theme.js` | Download the complete project again and check that `theme.js` is inside `extension`. |
| YouTube Music still looks the same | Check that the extension is enabled in the correct Chrome profile. Refresh the page and click the layers icon once. |
| The tab works but the desktop app looks unchanged | Close all YouTube Music app windows and reopen the app from the Chrome profile where you loaded the extension. |
| **Developer mode** is unavailable | A work or school administrator may restrict extensions. Ask your administrator whether manual installation is allowed. |

See [Chrome’s instructions for loading an unpacked extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) for a screenshot of the controls.

## Privacy

The extension runs only on `https://music.youtube.com/*`. It uses YouTube Music’s existing sign-in and playback session. Its only requested permission is storage, used to remember whether the redesign is enabled. The visualizer processes audio locally in memory. The extension does not save or send audio, account tokens, or listening history.

## Contribute

[Report a bug or suggest a feature](https://github.com/uraj1/youtube-music-redesigned/issues). Include your Chrome version, operating system, whether you used a tab or the installed app, and steps to reproduce. Remove personal details from screenshots.

<details>
<summary>Build, test, and submit changes</summary>

To contribute code, fork this repository, create a branch and follow the build instructions below. Run `npm test`, include the rebuilt `extension/theme.js` for React changes, and [open a pull request](https://github.com/uraj1/youtube-music-redesigned/compare) against `main`. Describe what changed and which checks you ran. Include before and after screenshots for visual changes.

The repository includes the ready-to-load extension. To change the React source, use Node.js 22 with npm and run these commands from the repository root.

```sh
npm ci
npm run build
```

Load `extension/` in Chrome. Rebuild after editing React files, reload the extension in Chrome, then refresh YouTube Music.

Run `npm test` with desktop Chrome installed. The isolated regression suite uses a pulsed bass fixture in a muted browser to check player controls, account actions, responsive layouts, DOM replacement, reinjection and 55 route changes. The test opens a temporary profile, uses the public site, checks navigation and mood links, exercises populated Library controls using a local fixture, then installs the app in that profile and checks muted playback. It writes screenshots to `test-results/` or the directory specified in `GLASS_TEST_OUTPUT`. Account-specific flows and macOS still need manual verification. Live results depend on network access, regional content and the site's current markup.

Run `npm run test:routes` for the live route screenshots and `npm run test:profile` for Chrome traces. Set `GLASS_EXTENSION` to an extracted package folder to verify that build. The test runner uses extension debugging only in disposable profiles.

Rebuild after source changes and include the updated `extension/theme.js` in Git so **Code → Download ZIP** stays ready to use. On Windows, `npm run pack:win` also creates a standalone `youtube-music-redesigned.zip`. For that archive, load the extracted folder directly because `manifest.json` is at its root.

For visual changes, compare the affected screens with the [live screenshots](#inside-the-app). Update the gallery using a signed-out Chrome profile to keep personal details out of the repository.

</details>

## License

Original project code is available under the [MIT License](LICENSE). The [carousel adaptation](src/Carousel.jsx) of [React Bits Carousel](https://github.com/DavidHDev/react-bits/tree/main/src/content/Components/Carousel) and its bundled copy retain the [React Bits MIT + Commons Clause terms](extension/REACT-BITS-LICENSE.md). Those terms allow use within this application and restrict separate redistribution of the component. Other dependencies retain their [own licenses](extension/NOTICES.txt).
