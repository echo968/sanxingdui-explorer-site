"""Build the experience pages from the three adjacent projects and replace the old hall."""
from pathlib import Path
import shutil
import re

site = Path(__file__).resolve().parents[1]
workspace = site.parent
dist = site / 'dist'
out = dist / 'experience'
backup = workspace / '.work' / 'experience-integration-backup'
backup.mkdir(parents=True, exist_ok=True)
def save_backup(p):
    dest = backup / p.relative_to(site)
    if p.exists() and not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
def replace_once(s, old, new):
    if old not in s:
        raise ValueError('Missing marker: ' + old[:100])
    return s.replace(old, new, 1)
def cut(s, start, end, replacement=''):
    a = s.index(start)
    b = s.index(end, a)
    return s[:a] + replacement + s[b:]

items = [
    ('game', '古蜀·鸟纹之门', 'foyer-poster.png', '进入石窟', '走入石窟，寻找鸟纹线索，解开石门机关。'),
    ('video', '三星堆 AI 视频创作工厂', 'civilization-echoes-ending.png', '开始视频创作', '从创作方案到脚本、分镜和视频导出，制作文化宣传短片。'),
    ('diy', '堆造 DIY 工坊', 'tree-scene-specific-v4.png', '进入 DIY 工坊', '描绘三星堆纹样，填色并预览浮雕，导出你的文创设计。'),
]
for kind, title, image, action, description in items:
    folder = out / kind
    folder.mkdir(parents=True, exist_ok=True)
    imagepath = dist / 'assets' / 'ai-exhibition' / image
    if not imagepath.exists(): imagepath = backup / 'dist' / 'assets' / 'ai-exhibition' / image
    shutil.copy2(imagepath, folder / 'background.png')
    links = ''.join(f'<a href="/experience/{k}/" {"aria-current=page" if k==kind else ""}>{t}</a>' for k,t,*_ in items)
    html = f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · 数字体验馆</title><link rel="stylesheet" href="/experience/entrance.css"></head><body class="experience-entrance"><main class="entrance" style="--background:url('/experience/{kind}/background.png')"><a class="back" href="/#exhibition">← 返回数字体验馆</a><div class="entrance-copy"><p class="overline">三星堆 · 数字体验馆</p><h1>{title}</h1><p>{description}</p><a class="enter" href="./app/">{action} <span aria-hidden="true">↗</span></a></div><nav aria-label="切换体验项目">{links}</nav></main></body></html>'''
    (folder / 'index.html').write_text(html, encoding='utf-8')

shutil.copytree(workspace / 'sanxingdui-game' / 'dist', out / 'game' / 'app', dirs_exist_ok=True)
shutil.copytree(workspace / 'sanxingdui-studio-20261209' / 'dist', out / 'video' / 'app', dirs_exist_ok=True)
diy = workspace / 'duizao-diy-studio-v2'
diyout = out / 'diy' / 'app'
diyout.mkdir(parents=True, exist_ok=True)
for name in ('index.html','app.js','style.css'):
    shutil.copy2(diy / name, diyout / name)
shutil.copytree(diy / 'assets', diyout / 'assets', dirs_exist_ok=True)
for kind in ('game','video','diy'):
    p = out / kind / 'app' / 'index.html'
    html = p.read_text(encoding='utf-8')
    html = replace_once(html, '<head>', f'<head><script src="/experience/{kind}/session.js"></script>')
    p.write_text(html, encoding='utf-8')
p = out / 'video' / 'app' / 'api.js'
p.write_text(p.read_text(encoding='utf-8').replace("fetch('/api/", "fetch('/experience/video/api/"), encoding='utf-8')
p = diyout / 'app.js'
p.write_text(p.read_text(encoding='utf-8').replace("'/api/", "'/experience/diy/api/").replace('`/api/', '`/experience/diy/api/'), encoding='utf-8')

# The main site owns the integrated backends in experience-server/.
# Merge backend changes there separately when updating the standalone projects.

index = dist / 'index.html'
app = dist / 'app.js'
server = site / 'server.js'
for p in (index, app, server): save_backup(p)
html = index.read_text(encoding='utf-8')
if 'id="experience-entries"' not in html:
    cards = ''.join(f'<a class="experience-card" href="/experience/{k}/"><img src="/experience/{k}/background.png" alt=""><span><b>{t}</b><small>查看入口 ↗</small></span></a>' for k,t,*_ in items)
    hub = f'''    <section class="experience-hub section-wrap" id="exhibition" aria-labelledby="experience-title"><div class="section-kicker"><span>06</span><span>数字体验馆</span><span class="rule"></span><span>DIGITAL EXPERIENCE</span></div><h2 id="experience-title">数字体验馆</h2><p>选择一项体验，探索三星堆的游戏与创作空间。</p><div id="experience-entries">{cards}</div></section>\n\n'''
    html = cut(html, '    <section class="exhibition" id="exhibition">', '    <section class="thematic-exhibitions', hub)
    html = cut(html, '    <section class="ai-exhibition-foyer"', '    <section id="login-view"')
    html = html.replace('数字展厅', '数字体验馆')
    html = re.sub(r'^  <(?:script|link)\b[^\n]*(?:eye-room|tree-room|echo-room|finale-room|coze-workflow)[^\n]*\n', '', html, flags=re.M)
    html = html.replace('</head>', '  <link rel="stylesheet" href="/experience/hub.css">\n</head>', 1)
    index.write_text(html, encoding='utf-8')

js = app.read_text(encoding='utf-8')
if 'function updateAiFoyerControls()' in js:
    js = cut(js, 'function updateAiFoyerControls()', 'function renderCurrentRoute()')
    js = cut(js, '  const aiRoom = params.get(', '  const detailView =', '  const isAiExhibition = false;\n')
    js = re.sub(r'^  const (?:aiExhibitionView|aiEyeView|aiTreeView|aiEchoView|aiFinaleView|wasAi\w+) = .*?;\n', '', js, flags=re.M)
    js = re.sub(r'^  (?:aiExhibitionView|aiEyeView|aiTreeView|aiEchoView|aiFinaleView)\.hidden = .*?;\n', '', js, flags=re.M)
    js = re.sub(r'^  document\.body\.classList\.toggle\(\'ai-[^\n]+\n', '', js, flags=re.M)
    js = cut(js, '  if (isAiFoyer && !wasAiFoyer)', '  if (isFieldwork && !wasFieldwork)')
    js = cut(js, '  } else if (isAiExhibition) {', '  } else {', '')
    js = cut(js, "$('#ai-foyer-video').addEventListener('play'", "$$('.artifact-card').forEach")
    js = cut(js, '  const aiRoomLink = event.target.closest(', '  const artifactLink = event.target.closest(')
    js = re.sub(r'^    ai_(?:foyer|eye|tree|echo|finale):.*?\n', '', js, flags=re.M)
    js = js.replace("  if (page === 'ai-exhibition') return `${page}:${params.get('room') || 'foyer'}`;\n", '')
    js = js.replace(' || isAiExhibition', '')
    js = js.replace("  let params = new URLSearchParams(window.location.search);", "  let params = new URLSearchParams(window.location.search);\n  if (params.get('page') === 'ai-exhibition') { history.replaceState({}, '', '/#exhibition'); params = new URLSearchParams(); }")
    js = js.replace("    updateAuthUser(payload.user);\n    navigateToHome('');", "    updateAuthUser(payload.user);\n    const next = new URLSearchParams(location.search).get('returnTo');\n    if (next && /^\\/experience\\/(game|video|diy)\\//.test(next)) location.assign(next);\n    else navigateToHome('');")
    app.write_text(js, encoding='utf-8')

# The former hall's object carousel was part of the removed home section.
js = app.read_text(encoding='utf-8')
if 'function updateGallery(step)' in js:
    js = cut(js, 'function updateGallery(step)', "$$('.graph-node').forEach")
    js = re.sub(r'^const galleryItems = .*?;\n|^let galleryIndex = .*?;\n', '', js, flags=re.M)
    js = js.replace('  const isAiExhibition = false;\n', '')
    app.write_text(js, encoding='utf-8')

src = server.read_text(encoding='utf-8')
if "require('./experience-gateway')" not in src:
    src = replace_once(src, "const root = path.resolve(__dirname, 'dist');", "const {handleExperience} = require('./experience-gateway');\nconst root = path.resolve(__dirname, 'dist');")
    marker = "  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);"
    src = replace_once(src, marker, marker + "\n  if (await handleExperience(req, res, url, currentSessionUser, serveStatic)) return;\n  if (url.searchParams.get('page') === 'ai-exhibition') { res.writeHead(302, {location:'/#exhibition'}); return res.end(); }")
    src = re.sub(r'^  ai_(?:foyer|eye|tree|echo|finale):\{[^\n]+\n', '', src, flags=re.M)
    src = src.replace("exhibition:{label:'数字展厅', description:'回到首页的数字展厅区域'}", "exhibition:{label:'数字体验馆', description:'回到首页的数字体验馆区域'}")
    src = src.replace("'.obj':'text/plain; charset=utf-8'", "'.wasm':'application/wasm', '.obj':'text/plain; charset=utf-8'")
    server.write_text(src, encoding='utf-8')

src = server.read_text(encoding='utf-8')
if 'function isCozeImageHost(' in src:
    src = cut(src, 'function isCozeImageHost(', 'async function fetchPublicArtwork(')
    src = cut(src, 'async function createCozeImagePreview(', 'async function accountArtworks(')
    src = cut(src, 'const cozeSpaceInputs =', 'function serveStatic(')
    src = cut(src, "  if (req.method === 'GET' && url.pathname === '/api/coze/status')", "  if (req.method !== 'GET' && req.method !== 'HEAD')")
    src = re.sub(r'^(?:const|let) (?:coze\w+|maxCoze\w+) = .*?;\n', '', src, flags=re.M)
    server.write_text(src, encoding='utf-8')

# Keep the previous exhibition files outside the public web root for recovery.
for name in ('assets/ai-exhibition','eye-room.js','tree-room.js','echo-room.js','finale-room.js','coze-workflow.js','tree-room.css','echo-room.css','finale-room.css'):
    p = dist / name
    dest = backup / 'dist' / name
    if p.exists() and not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(p), str(dest))
