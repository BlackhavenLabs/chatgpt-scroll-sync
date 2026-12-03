# ChatGPT Scroll Sync

A lightweight, dependency-free JavaScript bookmarklet from Blackhaven Labs that synchronizes vertical scrolling across ChatGPT conversations in separate tabs or windows.

## Installation (Microsoft Edge / Chrome)

1. Open [dist/bookmarklet.txt](dist/bookmarklet.txt) and copy the entire line, including `javascript:`.
2. Create a bookmark (favorite) named **ChatGPT Scroll Sync**.
3. Edit the bookmark and replace its URL with the copied line. Save it. If the browser strips `javascript:` when pasting, restore the prefix in the bookmark editor.
4. If you previously used the wheel-only version, refresh all affected tabs first.

## Usage

Open two or more conversations at the same ChatGPT origin (for example, `https://chatgpt.com`) in the same browser profile and storage partition. Position each conversation at the desired starting point. Click the bookmark in each tab to enable it. Scroll normally in any enabled tab. Click the bookmark again in a tab to disable it; refreshing or closing a tab also disables it. A small status notification confirms the toggle.

## How it works

- Synchronizes actual vertical scroll deltas, rather than raw mouse-wheel input. Keyboard, scrollbar and touchpad scrolling use the same mechanism.
- Preserves the initial offset between conversations instead of forcing matching percentages.
- Uses a same-origin `BroadcastChannel`; only numeric scroll deltas are exchanged. No external network calls, conversation contents, accounts or credentials are used.
- Prevents remote scroll events from echoing back to other tabs and cleans up listeners, observers and the channel on disable.
- Caches the conversation scroll container and rediscovers it after DOM replacement.

## Limitations

- ChatGPT's interface may change; the bookmarklet depends on its conversation scroll container and DOM attributes.
- Conversations with different heights or layouts may drift apart, especially when one reaches an end. Scrolling caused by ChatGPT itself (such as auto-scroll during a response) also synchronizes.
- Browser scheduling may delay scrolling in background tabs. Separate browser profiles, private sessions or different origins do not share a channel.
- Automated logic tests use simulated tabs and scroll containers. Browser integration testing is provided but has not been completed; live ChatGPT and Edge behavior remain unverified.

## Development

`src/scroll-sync.js` contains the readable source. Run `node scripts/build.mjs` to regenerate the single-line bookmarklet in `dist/bookmarklet.txt` (Node.js, no dependencies).

Run `node --test tests/scroll-sync.test.mjs` for the dependency-free logic tests. The optional browser integration test uses Python and Playwright with Chromium: `python tests/test_scroll_sync.py`. Set `CHROMIUM_PATH` if Chromium is installed at a nonstandard path, or install Playwright's bundled Chromium. The tests run locally and do not access ChatGPT.

## License

MIT. See [LICENSE](LICENSE). This is an independent utility, not affiliated with OpenAI.
