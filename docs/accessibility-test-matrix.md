# Structured board accessibility test matrix

The structured view and the visual Excalidraw canvas edit the same encrypted scene. Run this matrix on a finalized build before releases that change board interaction.

## Automated baseline

- `npm test` covers accessible names for notes, text, clusters, and connectors, ignores deleted elements, and verifies that text and cluster changes increment element versions for synchronization.
- `npm run typecheck` checks the structured model, native-control view, and session integration.
- Browser smoke tests should confirm the structured-view toggle exposes a labelled region and that every interactive control is reachable in source order.

## Manual screen-reader matrix

| Platform | Screen reader | Browser | Required checks |
| --- | --- | --- | --- |
| Windows | NVDA current | Firefox current | Enter the structured view; navigate headings and groups; select a note; edit its text; move it into a section; open the Ctrl+K command menu and run a command; hear phase and throttled remote-update announcements. |
| Windows | JAWS current | Chrome current | Repeat the NVDA flow; confirm pressed state, selection count, labels, and validation messages are announced once. |
| macOS | VoiceOver current | Safari current | Use rotor headings and form controls; edit a text item; change its cluster; toggle selection; return to the visual canvas. |
| iOS | VoiceOver current | Safari current | Navigate groups by swipe; select a note; open the notebook panel and add a task from the selection. |
| Android | TalkBack current | Chrome current | Navigate groups and controls; edit text; change cluster; confirm remote updates do not repeatedly interrupt speech. |

## Keyboard-only checks

1. Reach the structured-view toggle from the room header and activate it with Enter or Space.
2. Move through headings, select buttons, text fields, and cluster selectors using Tab and Shift+Tab.
3. Select or deselect board items without pointer input.
4. Edit a note and move it into and out of a frame. Return to the visual canvas and confirm both changes are visible.
5. Make a visual-canvas change in a second browser. Confirm the structured list updates and the first browser announces one throttled remote update.
6. In the Plan step, select notes in the list view, use **From selected notes** in the notebook panel, then give each task an owner and due date.
7. In a closed room, confirm edit and cluster controls are absent while navigation and selection remain available.

Record the OS, assistive-technology version, browser version, failures, and tester initials in the release notes. Automated checks are not a substitute for this matrix.
