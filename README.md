
# Edu Nutrition Game (demo)

This is a simple demo educational game platform (full source included).  
Features:
- Register / Login (JWT)
- A single **host** user (default `host / hostpass`) can add & delete questions.
- Questions and scores stored in local SQLite database (`data.db`).
- Simple challenges implemented: Food Group Frenzy, Balanced Plate Builder, Sustainability Sprint, Hydration Hero (basic).
- Leaderboard and score saving.
- Real-time presence & invites via Socket.IO (demo).

---

## Quick local run (recommended)

Requirements: Node.js (>=16), npm.

1. Download/unzip the project.
2. In terminal, go to project folder:
```bash
cd edu-nutrition-game
```
3. Install dependencies:
```bash
npm install
```
4. Start the server:
```bash
npm start
```
5. Open your browser to `http://localhost:3000`

Default host credentials: `host` / `hostpass`  
Change these by setting environment variables before starting:
```bash
export JWT_SECRET="a_strong_secret"
export HOST_PASSWORD="newHostPass"
export HOST_USERNAME="host"
npm start
```

---

## Run using Git + GitHub (push the code to GitHub)

1. Initialize Git and push:
```bash
git init
git add .
git commit -m "initial commit - edu nutrition game"
# create a repo on GitHub (e.g., username/edu-nutrition-game) and then:
git remote add origin https://github.com/<your-username>/edu-nutrition-game.git
git branch -M main
git push -u origin main
```

2. (Optional) To make your app publicly accessible you can deploy to a hosting provider (see next section). Pushing to GitHub will keep the "original website link" as your repository URL: `https://github.com/<your-username>/edu-nutrition-game`

---

## Deploying (example) — Render.com (simple)

1. Create an account on Render (https://render.com) and connect your GitHub repo.
2. Create a new Web Service, pick your repo and `main` branch.
3. Set Environment:
   - `JWT_SECRET` = your secret
   - (Optional) `HOST_PASSWORD` = change host password
4. Build Command: leave blank or `npm install`
5. Start Command: `npm start`
6. Deploy — render will show you a public URL like `https://edu-nutrition-game.onrender.com`.

Other platforms: Railway, Fly.io, Heroku (if still available), or self-host on a VPS.

---

## Notes & Next steps

- This is a demo starter. For production:
  - Use a real DB (Postgres), secure sessions, HTTPS, environment secrets.
  - Add input validation and rate limiting.
  - Use proper frontend framework (React/Vite) for polished UX.
  - Replace default host password immediately.
  - Improve real-time matching logic for head-to-head gameplay.

---

Enjoy!  
