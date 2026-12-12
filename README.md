# Emberwild Online

A small 2.5D multiplayer RPG. You build your own stats, can use any weapon, learn skills, forge and refine gear, and fight the Ashen Golem with friends. Everyone who opens your link plays in the same world.

## Put it online (free, about 15 minutes)

You need two free accounts: GitHub (stores the code) and Render (runs the server).

### 1. Upload the code to GitHub

1. Sign up at https://github.com and verify your email.
2. Click **+** (top right) then **New repository**. Name it `emberwild-online`, leave it **Public**, and click **Create repository**.
3. On the next page, click **uploading an existing file**.
4. Unzip `emberwild-online.zip` on your computer. Open the unzipped folder, select all the files inside it (`server.js`, `game.js`, `shared.js`, `three.module.js`, `index.html`, `package.json`, `package-lock.json`, `README.md`) and drag it all onto the GitHub page.
5. Wait for the uploads to finish, then click **Commit changes**.

Check that all eight files show in the repository, with `server.js` and `package.json` among them. There are no folders to worry about.

### 2. Run it on Render

1. Sign up at https://render.com and choose **Sign in with GitHub**.
2. Click **New +** then **Web Service**, and pick your `emberwild-online` repository. If it isn't listed, click **Configure account** and give Render access to it.
3. Fill in:
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free
4. Click **Deploy web service**. After two or three minutes the log says `Emberwild Online running`.
5. Your link is at the top of the page, something like `https://emberwild-online-xxxx.onrender.com`. Send it to your friends.

### Things to know

- **The free server sleeps.** After 15 minutes with nobody playing, Render pauses it. The next person to open the link waits about a minute while it wakes up. Render's cheapest paid plan removes the wait.
- **Characters save in each player's browser.** If someone clears their browser data or switches device, they start again.
- **The server trusts each browser's save.** A determined player could edit theirs. That's fine for friends but not for a public game with strangers.
- **Chat isn't moderated.** Anyone with the link can type. Only share it with people you trust.

### Updating the game

Upload the changed files to your GitHub repository (drag them in again and commit). Render redeploys by itself within a few minutes.

## Run it on your own computer

Install Node.js 18 or newer, then in this folder run:

```
npm install
npm start
```

Open http://localhost:3000. Other devices on your home Wi-Fi can join with your computer's local IP address, such as `http://192.168.1.20:3000`.

## How to play

- **Move:** joystick on phones, WASD or arrow keys on a computer.
- **Attack:** press Attack (or Space) to lock onto the nearest monster. Your character walks over and keeps attacking. Tap a monster to pick it.
- **Skills:** the three round buttons, or keys 1, 2 and 3. Each weapon has two skills, plus Heal, which works with any weapon and also heals players near you.
- **Menu (M):** spend stat points, learn skills, switch weapons.
- **Town:** Hilde the smith forges and refines gear. Brann the merchant sells potions. Talk to them with E or the Talk button.
- **The Ashen Golem** lives in the stone arena to the north. Red zones on the ground show where it's about to strike, so step out before they fill. It comes back 2.5 minutes after it falls.

Monster zones get harder the further you go from town: slimes near the walls, wolves in the forest, skeletons on the far shores.
