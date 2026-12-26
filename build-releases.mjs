import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const ARTIFACT_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/54f262bc-b0ce-4a9c-9b5f-0201b453731a';
const COVER_SRC = path.join(ARTIFACT_DIR, 'mingjiang_store_cover_1798289902669.jpg');
const ICON_SRC = path.join(ARTIFACT_DIR, 'mingjiang_game_icon_1798289888480.jpg');

// 1. Rebuild single-file mobile HTML first
execSync('node build-mobile.mjs', { stdio: 'inherit' });

const RELEASES = path.join(ROOT, 'releases');
const WX_DIR = path.join(RELEASES, 'wechat-minigame');
const WEB_DIR = path.join(RELEASES, 'overseas-web');

fs.rmSync(WX_DIR, { recursive: true, force: true });
fs.rmSync(WEB_DIR, { recursive: true, force: true });
fs.mkdirSync(WX_DIR, { recursive: true });
fs.mkdirSync(WEB_DIR, { recursive: true });

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 2. Assemble clean WeChat Mini Game package (zero web/server bloat)
for (const f of ['game.js', 'game.json', 'project.config.json']) {
  fs.copyFileSync(path.join(ROOT, f), path.join(WX_DIR, f));
}
copyDir(path.join(ROOT, 'src'), path.join(WX_DIR, 'src'));
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(WX_DIR, 'share.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(WX_DIR, 'icon.jpg'));

// 3. Assemble Overseas HTML5 Web package (itch.io / CrazyGames / Poki / Cloudflare Pages)
let mobileHtml = fs.readFileSync(path.join(ROOT, 'dist/mingjiang-mobile.html'), 'utf8');
mobileHtml = mobileHtml
  .replace('<html lang="zh-CN">', '<html lang="en">')
  .replace('<title>名将破阵 — 手机版</title>', '<title>Generals Duel (名将破阵) — Ancient Chinese 1v1 Fighter</title>')
  .replace(
    'content="名将破阵 — 手机端单文件离线可玩版（支持竖屏大按键/横屏满屏触控）。"',
    'content="Generals Duel — 1v1 ancient Chinese historical martial arts fighting game in crisp 64-bit pixel & ink style. 12 legendary generals, unique cinematic ultimates, 3-way counter system, and Daily Boss Challenge."'
  );
fs.writeFileSync(path.join(WEB_DIR, 'index.html'), mobileHtml, 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(WEB_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(WEB_DIR, 'icon.jpg'));

// 4. Write ready-to-paste Overseas Store Copy (itch.io / CrazyGames / Poki)
const storeCopy = `# Generals Duel (名将破阵) — Overseas Store Copy

## Short Tagline (itch.io / CrazyGames)
1v1 Ancient Chinese Generals Fighter — 12 Legendary Heroes, Unique Cinematic Ultimates & 3-Way Counter Combat!

## Full Description
Step onto the ancient battlefield in **Generals Duel (名将破阵)**, a fast-paced 1v1 fighting game featuring **12 legendary Chinese historical generals** rendered in crisp **64-bit HD pixel art** (with an instant **Ink-Wash** art style toggle).

### Key Features
- **12 Iconic Historical Generals**: Xiang Yu, Guan Yu, Yue Fei, Hua Mulan, Lu Bu, Huo Qubing, Bai Qi, Mu Guiying, Qin Qiong, Xin Qiji, Han Xin, and Qi Jiguang — each with authentic historical weapons, distinct attack speed, reach, armor defense, and 2 unlockable alternate skins (36 total looks).
- **12 Unique Full-Screen Cinematic Ultimates**: Every general unleashes a one-of-a-kind signature set-piece (3x Spectral Guan Yu Dragon Cleave, Xiang Yu Tyrant Slam, Yue Fei Sky Spear Rain, Mulan Eclipse Cross-Cuts, Han Xin War-Banner Ambush, Qi Jiguang Sea-Wave Iaijutsu, and more).
- **3-Way Martial Archetype Counter System**:
  - **Heavy (重锋)** beats **Swift (疾骑)** (+15% dmg / -12% taken)
  - **Swift (疾骑)** beats **Tactic (阵谋)** (+15% dmg / -12% taken)
  - **Tactic (阵谋)** beats **Heavy (重锋)** (+15% dmg / -12% taken)
- **Tactile Combat Depth**: Short-press 3-hit combos, long-press Guard-Breaking Heavy Slash, Direction + Block Dodge with 0.1s invulnerability frames, and Perfect Parry Counter-Ripostes.
- **Daily Boss Challenge (每日名将)**: Defeat the daily rotating general's vanguard soldier and then the Boss general (BO1) once per day to unlock a new skin!
- **Play Anywhere**: Portrait mobile touch deck with carved mahogany & gilt-bronze controls, optional in-battle Landscape toggle, and full Desktop keyboard support (VS AI & 2P Local).

## Controls
- **Touch / Mobile**: Slide track to move · Jump · Block (Direction + Block = Dodge with 0.1s i-frame) · Tap Attack (Combo) / Hold Attack (Heavy Guard-Break) · Skill 1 · Skill 2 · Ultimate
- **Desktop Keyboard (P1)**: \`A\` / \`D\` Move · \`W\` Jump · \`S\` Block (\`A/D + S\` Dodge) · \`J\` Attack (Hold = Heavy) · \`K\` Skill 1 · \`L\` Skill 2 · \`U\` Ultimate
- **Desktop Keyboard (2P Local)**: Arrow keys Move/Jump/Block · \`1\` / \`2\` / \`3\` / \`4\` Attacks & Skills

## Recommended Tags
\`fighting\`, \`pixel-art\`, \`1v1\`, \`martial-arts\`, \`historical\`, \`2d\`, \`action\`, \`html5\`, \`mobile-friendly\`, \`three-kingdoms\`
`;
fs.writeFileSync(path.join(RELEASES, 'STORE_COPY_EN.md'), storeCopy, 'utf8');

// 5. Create ready-to-upload ZIP archives using python3 zipfile (guaranteed installed)
execSync(`python3 -c "
import os, zipfile
def zip_dir(src, out_zip):
    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for root, _, files in os.walk(src):
            for f in sorted(files):
                full = os.path.join(root, f)
                rel = os.path.relpath(full, src)
                zf.write(full, rel)
    print(out_zip, os.path.getsize(out_zip), 'bytes')

zip_dir('releases/wechat-minigame', 'releases/mingjiang-wechat-minigame.zip')
zip_dir('releases/overseas-web', 'releases/mingjiang-overseas-web.zip')
"`, { stdio: 'inherit' });
