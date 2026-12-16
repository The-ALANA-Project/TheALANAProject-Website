// Scoped typography for the editing surface (matches the public article look).
export const editorCss = `
.post-editor .ProseMirror { min-height: 420px; outline: none; font-size: 1rem; line-height: 1.75; }
.post-editor .ProseMirror > * + * { margin-top: 1rem; }
.post-editor .ProseMirror h2 { font-size: 1.6rem; font-weight: 700; line-height: 1.25; margin-top: 2rem; }
.post-editor .ProseMirror h3 { font-size: 1.3rem; font-weight: 700; margin-top: 1.5rem; }
.post-editor .ProseMirror h4 { font-size: 1.1rem; font-weight: 700; }
.post-editor .ProseMirror a { color: var(--accent); text-decoration: underline; }
.post-editor .ProseMirror ul { list-style: disc; padding-left: 1.5rem; }
.post-editor .ProseMirror ol { list-style: decimal; padding-left: 1.5rem; }
.post-editor .ProseMirror ul.task-list { list-style: none; padding-left: 0; }
.post-editor .ProseMirror li.task-list-item { display: flex; gap: .5rem; align-items: flex-start; }
.post-editor .ProseMirror blockquote { border-left: 3px solid currentColor; padding-left: 1rem; opacity: .85; }
.post-editor .ProseMirror pre { background: rgba(0,0,0,.08); padding: .75rem 1rem; border-radius: 4px; overflow-x: auto; font-family: monospace; font-size: .85rem; }
.post-editor .ProseMirror code { font-family: monospace; font-size: .9em; background: rgba(0,0,0,.06); padding: 0 .25rem; }
.post-editor .ProseMirror img { max-width: 100%; height: auto; border-radius: 4px; }
.post-editor .ProseMirror img.ProseMirror-selectednode { outline: 2px solid var(--accent); }
.post-editor .ProseMirror table { border-collapse: collapse; width: 100%; }
.post-editor .ProseMirror th, .post-editor .ProseMirror td { border: 1px solid rgba(0,0,0,.25); padding: .4rem .6rem; vertical-align: top; }
.post-editor .ProseMirror th { background: rgba(0,0,0,.06); text-align: left; }
.post-editor .ProseMirror .details { border: 1px solid rgba(0,0,0,.25); border-radius: 4px; padding: .75rem 1rem; }
.post-editor .ProseMirror .detailsSummary { font-weight: 700; }
.post-editor .ProseMirror .gallery { display: flex; gap: .5rem; }
.post-editor .ProseMirror .link-embed-card { display: flex; gap: .75rem; border: 1px solid rgba(0,0,0,.25); border-radius: 4px; padding: .5rem; }
.post-editor .ProseMirror .link-embed-thumb { width: 96px; height: 96px; object-fit: cover; }
.post-editor .ProseMirror .link-embed-provider { font-size: .7rem; text-transform: uppercase; letter-spacing: .1em; opacity: .6; }
.post-editor .ProseMirror p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; height: 0; pointer-events: none; opacity: .4; }
`;
