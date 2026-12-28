# One-Tap Fighter — Global Store Copy (itch.io / CrazyGames / Poki)

## Game Title (<= 35 chars, matches in-game title screen)
One-Tap Fighter

## Short Tagline
18 Legendary Generals · One-Finger Flash-Slash 1v1 Fighter · Endless Roguelite & 2P Local!

## Full Description
Step into ink-and-gold ancient battlefields in **One-Tap Fighter**, a fast-paced 1v1 martial arts fighting game built for instant play on both desktop and mobile browsers!

### Key Highlights
- **18 Iconic Historical Generals**: Guan Yu, Xiang Yu, Yue Fei, Hua Mulan, Lu Bu, Huo Qubing, Bai Qi, Mu Guiying, Qin Qiong, Xin Qiji, Han Xin, Qi Jiguang, Li Cunxiao, Xue Rengui, Yang Zaixing, Chang Yuchun, Li Guang, and Zhao Kuangyin — each with authentic weapon styles, multi-hit martial combos, crouch-counter strikes, aerial plunge attacks, and cinematic ultimates.
- **One-Finger Flash-Slash OR Classic Controls**: Toggle anytime between effortless One-Finger combat (tap Attack for auto-closing combos, hold inside the golden sweet-spot for a guard-breaking **Perfect Flash**, tap **Parry** on red flashes to riposte) and full Classic Arcade controls.
- **Endless Roguelite Martial Tower**: Defeat scaling bosses and draft 1 of 3 ancient Art-of-War tactics after every floor — build explosive vampiric, critical, infinite-fury, or counter-parry synergies!
- **Daily 3-Stage Trial & 6-Floor Tower**: Conquer daily blessings, climb the 6-floor gauntlet, and unlock 126 collectible armor & weapon skins in the Royal Armory.
- **2P Local Versus**: Share one keyboard with a friend for instant head-to-head martial duels.

## Controls
- **Desktop Keyboard (1P)**: `A` / `D` Move · `W` Jump · `C` Crouch · `S` Parry / Block (Direction + `S` = Dodge) · `J` or `Space` Attack (Tap = Combo, Hold = Golden Flash-Slash) · `U` / `K` Skill 1 · `I` / `L` Skill 2 · `O` Ultimate · `Esc` / `P` Pause
- **2P Local Keyboard**: P2 uses `←` / `→` Move · `↑` Jump · `↓` Block/Dodge · Numpad `1` Attack · `4` / `5` Skills · `6` Ultimate
- **Mobile & Touch**: Virtual 360° Joystick + One-Finger 3-Button Deck (Attack / Parry-Dash / Smart Skill-Ultimate), or switch to Classic Multi-Button layout mid-battle.

## CrazyGames HTML5 SDK v3 Integration Summary
- `SDK.init()` awaited before boot with `environment` guard (`'crazygames'` / `'local'` / `'disabled'`).
- `loadingStart` / `loadingStop`, strict paired `gameplayStart` / `gameplayStop`, and `happytime()` on major victories.
- `requestAd('midgame')` & `requestAd('rewarded')` with audio-mute/pause strictly inside `adStarted`, graceful `adError` fallback, zero ad-stacking, and zero rewarded buttons inside active combat.
- `SDK.game.settings.muteAudio` & `addSettingsChangeListener` synced with game audio, plus `SDK.data` cloud save sync.

## Recommended Tags
`fighting`, `martial-arts`, `roguelike`, `1v1`, `action`, `2d`, `2-player`, `boss-rush`, `mobile`, `sword`
