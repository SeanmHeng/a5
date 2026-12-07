# A5
## Authors
Names: Sean heng

Emails: smheng@uci.edu

Note: the README template uses the word "app" to mean the "website" OR "mobile app" you build for this project.

## Project Basics
1. What framework(s) did you use?

Angular with TypeScript, plus the Angular Router, Reactive Forms and the Angular CDK (for drag and drop). Data is saved on the device with Dexie over IndexedDB. There's no backend and no accounts.

2. How can we run your app? Let us know any packages that need to be installed, what folder to start in, and either what file to open or what command(s) to run.

You need Node.js (^22.22.3, ^24.15.0, or 26+) and npm. From the repo root:

```
cd workout-buddy
npm install
npm start
```

Then open http://localhost:4200/. To build, run `npm run build`. To run the tests, run `npm test`.


3. How long, in hours, did it take you to complete this assignment?
 30-40 hours, including design, coding, testing and creating assets


4. What online resources did you consult when completing this assignment? List specific URLs, and cite example queries given to any AI tools.

Documentation consulted:
- Angular (components, Router, Reactive Forms, signals): https://angular.dev
- Angular CDK: https://material.angular.dev/cdk/categories
- Dexie.js (IndexedDB wrapper): https://dexie.org/docs/
- IndexedDB API: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- CSS `steps()` timing function (sprite animation): https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function#steps
- `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- RxJS: https://rxjs.dev

AI tools:
- Claude (Claude Code) helped write the unit test cases and design the visual assets (the papercraft look and the buddy sprites).
- Example query: "Write unit tests for the streak multiplier and payout rules."
- Example query: "Design papercraft-style assets for the Mission console and the buddy sprite poses."



5. What classmates or other individuals did you consult as part of this assignment? What did you discuss?

N/A

## Requirements
### Overall
6. How many assignment points do you believe you completed (replace the *'s with your numbers)?

10/10
- 1/1 Styling
- 1/1 Re-used Component
- 1/1 Multiple pages
- 2/2 Interactivity
- 3/3 Advanced feature
- 1/2 Use of design/ accessibility principle (1 base + 1 bonus)
- 1/2 Overall compelling submission (1 base + 1 bonus)

### Part 1: Styling
7. In a couple of sentences, describe what **styling** you applied to your app to differentiate it from your framework's default components. Make sure to point out your colors, font, and other CSS property.

I styled the whole app like a paper scrapbook. Pages have a grainy paper background, thick ink outlines and hard offset shadows on every card, button and field, plus sticky notes, tape, ink stamps and cardboard frames. Each page sits on its own papercraft scene. Colors are named CSS variables in src/styles.scss (--paper, --ink, --accent, --stamp, --cardboard, --focus and more). Headings use the Google font Patrick Hand, and reps, weight and time use the system sans-serif so the numbers are easy to read. All motion uses CSS steps() so it looks like stop-motion, and it turns off under prefers-reduced-motion.

### Part 2: Basic features
In a couple of sentences each, describe your app's ...

8. re-usable components.

BuddySprite draws the origami buddy in four poses and is used on Today, Mission, Setup, Game Stats and inside BuddyCard (a trading card with a buddy's level and XP). PaperCard is the paper container used on every page. StickyNote and StampBadge turn any element into a sticky note or an ink stamp, and all the errors, tips and rewards use them. NavBar is the paper tab bar.

9. pages.

Seven pages, all using the Angular Router: /setup (first launch only), /today, /mission, /planner, /record (Strength Record), /stats (Game Stats and the shop) and /profile.

10. interactive feature(s).

The set logger on the Mission page. You start a set, enter reps and weight, and log it. A rest countdown then runs, and it stays correct after a refresh. You can switch exercises, change the rest time, finish early, and finish for a reward. You can also drag workouts onto days in Setup and Planner (each day also has a select, so dragging is never the only way), move or swap this week's workouts, and spend gold in the shop.

### Part 3: Advanced feature
11. What advanced feature did your app implement? In **about a paragraph**, describe the feature, making sure to justify how it meaningfully impacts the user experience.

The app saves structured JSON records in IndexedDB with Dexie: the profile, exercises, workout presets, the weekly plan, missions, sets, buddy ownership and purchases. Nothing like a PR, streak, XP or gold total is stored as its own counter. They are all worked out from the saved sets, awards and purchases, so they can't get out of sync. Finishing a mission and paying its reward happen in one transaction, so a refresh or double tap can't pay twice or lose the reward. A mission in progress survives a refresh and picks up where it left off. That matters because people put their phone down between sets and the app still has to be right when they pick it up.

### Part 4: Design & accessibility
12. In about a paragraph, describe the design or accessibility principle that your app demonstrates, making sure to justify both **WHY that principle mattered** to prioritize for your app specifically, and HOW that principle is demonstrated in your app's functionality.

I prioritized responsive design. People use a workout app on a phone in the gym, so the 360 px layout comes first and logging a set never needs side-scrolling. On wide screens (48rem and up) the Mission console sits next to the exercise list and logged sets, Today puts the buddy next to the plan, Record shows two columns, and the nav tabs move to the left edge. You can see this by resizing the browser from phone to desktop width.

For the bonus I also built screen-reader and keyboard support. A polite aria-live region on the Mission page announces "Mission started", "Set logged, rest 90 seconds", "Rest over, ready for next set", the reward and any level-up, so someone who can't see the countdown still knows when to lift again. States are also written as text ("Ready", "Lifting", "Resting"), the whole mission works by keyboard with a visible focus ring, the console buttons are named by what they do, and reduced motion shows still poses.
