# Skill-X Dashboard

This dashboard shows all Skills and Tools from project files with:

- Right sidebar: searchable list of Skills and Tools
- Left preview: full details/content of the selected item
- Markdown-style rendering for SKILL/tool content in preview
- Collapsible groups with live counts for Skills and Tools
- Open-file action to jump to source file in VS Code

## Run

From project root:

node dashboard/server.js

Then open:

http://localhost:3030

## Notes

- Click any item to load full preview.
- Use the "Open Source File in VS Code" button inside preview to jump to the selected file.
- The open-file button uses a `vscode://file/...` link, so it works best when opened on a machine with VS Code installed.

Optional custom port:

PORT=4000 node dashboard/server.js
