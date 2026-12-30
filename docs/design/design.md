# Pick a Target: design

Status: Approved on 21 December 2026, including the phone grid in two rows and the six screens in section 11, row 9

Date: 20 December 2026

This document records the approved look and behaviour of the booking page, and why each choice was made. The clickable mock-up is the reference. Where this document says that something is not in the mock-up, or was changed from it, this document wins. For any other difference, the mock-up wins, and this document must be corrected.

## 1. What is in this folder

| Path | What it is |
| --- | --- |
| `booking-page.html` | The clickable mock-up. Open it in a browser. |
| `pictures/` | Every screen and state of the mock-up, in section 10. |

### Using the mock-up

* The bookings are invented. Nothing is sent to Picktime.
* The part at the foot, from "Mock-up only" down, is not part of the app. Its list shows each screen: Normal week, First visit, Loading, Picktime is down, One day missing, One hour taken and Mixed results.
* **Start again** puts back the invented bookings and details, and clears your picks.
* The mock-up only pretends to save your details.
* Add these to the address to try other cases:

| Add | Effect |
| --- | --- |
| `#week-a` | Opens week view. This is the default. |
| `#day-a` | Opens day view. |
| `?fast` | Loads and books at once, without the wait. |
| `?new`, `?loading`, `?down`, `?part`, `?taken`, `?mixed` | Opens one of the screens in the list at the foot. |

* The mock-up loads its fonts from Google Fonts. Without internet it shows a plain font.

## 2. Who it is for

* The goal is the whole club: many archers who book targets faster than they can on Picktime.
* It starts with the owner, and one friend from archery. The owner shows it to other people once it works, and changes it after that.

### The problem it solves

Some archers do not use the club's booking system, because it takes too long:

1. You pick a target, and only then see if it is free. If it is not, you go back and try another.
2. To book 3 or 4 sessions, you book one, fill in your details, go back to the start and do it all again.
3. You have to remember the times you wanted while you do it.

This page answers each one: every target and time is visible at once, all sessions go in one booking, and you give your details once.

## 3. Goals

These come from the owner's requests:

1. Everything on one page.
2. The fewest steps, with the clearest information.
3. Your name and email are the only things you type.
4. You can see a whole week, and book a week's worth of hours at once.
5. You can see how many people are at the range at any hour.
6. You can see exactly which target is free and which is not.

The owner's example week, which the design must make easy:

* Tuesday and Thursday, 17:00 to 20:00.
* Saturday and Sunday, 19:00 to 20:00.
* Put your name at the top, press Book, done.

## 4. The page, top to bottom

| Part | What it holds |
| --- | --- |
| Top band (cobalt) | The target logo and "Pick a Target" on the left. The **Day** and **Week** switch on the right. |
| Your details (on the same band) | **First name**, **Last name**, **Email**, and **Your target** (1a to 4b). |
| Week view only: "Add hours by day and time" card | Eight day buttons, **From** and **to** times, **Add these hours**, and a line that says what was added. |
| Day view only: day buttons | Eight buttons, one for each day. The chosen day is filled cobalt. |
| Grid card | A heading, the key, and the grid. |
| Book bar (stays at the bottom of the screen) | Your picks as gold chips, the **Book** button, and a line for warnings and errors. |
| Pop-up | Opens when you press Book. |

### Your details

* First name, last name and email are required before booking. They are the fields Picktime needs.
* The fields stop at the longest name and email that the app accepts, so there is no message for this.
* **Your target** is the half-target you prefer. The app uses it first when it picks a target for you (section 6). It starts on 1a for a new archer. The mock-up also offers **Any**, and starts on it.
* The mock-up fills in "Robin", "Sample" and "robin@example.com" as sample text.

## 5. The grid

### Days and hours

* Eight days: today and the next seven. In the mock-up that is Sunday 20 to Sunday 27 December.
* Hours down the side, one row for each start time, from 07:00 to 22:00.
* On screens of 840 px and over, the hours are less high when the window is low, so that more of the day shows. The hours and the gaps between them look equal on a screen at 125%, 150% or 175%. In the mock-up they can differ by one pixel.
* Past hours today are a small dash, with no fill. You cannot pick them. The mock-up shows a faint fill, which looks almost the same as a free hour in dark mode.

### Week view

Days go across and hours go down. Each hour on each day is one cell.

| Cell | Means |
| --- | --- |
| Eight bars in four pairs | Each pair is one target. The left bar is "a", the right bar is "b". A grey bar is free. A red bar is booked. On screens of 600 px and over, the pairs are in one row. On phones they are in two rows: targets 1 and 2 above, 3 and 4 below. |
| Red with the word "Full" | All eight half-targets are booked. You cannot pick it. |
| Gold with a target name, such as "2a" | Your pick, on that half-target. Two picks in one hour show both names, "2a 2b". Three or more show the first name and a count, "2a +2", because more names do not fit on a phone. The mock-up shows every name. A screen reader says them all, "targets 2a, 3a, 4b". |
| A small dash | The hour has passed. The key does not explain it. |

* Pointing at a cell shows the free half-targets, for example "Free: 1a, 2a, 3a". Screen readers read the same list.
* Pressing a day heading (such as "Tue 22") opens that day in day view. A screen reader says "Open Tue 22", so that an archer can also say the words on the button. The mock-up says the full date.
* The day headings stay at the top of the screen while the hours scroll, so that you can always see which day a column is. Not in the mock-up.
* The heading shows the dates, for example "20 to 27 December". A week in two months shows both, for example "27 December to 3 January". Not in the mock-up.

### Day view

One day, with the eight half-targets across: 1a, 1b, 2a, 2b, 3a, 3b, 4a, 4b.

* A button for each of the eight days sits over the grid. Pressing one shows that day. A screen reader calls the row "Days", which the mock-up leaves out.
* A small target picture sits over each pair.
* The names 1a to 4b stay at the top of the screen while the hours scroll, so that you can always see which half-target a column is. Not in the mock-up.
* Each cell is one hour on one half-target: grey free, red with stripes booked, gold your pick, a small dash past.
* A **Booked** column on the right counts how many half-targets are booked in that hour. The number is red when more than 5 of 8 are booked.
* The heading is the full date, for example "Tuesday 22 December".

### The key

* **Week view:** four pairs of bars, numbered 1 to 4, with pair 3 showing its left bar red. Next to them: "Each pair of bars is one target." and "Left bar a, right bar b." Then **Free**, **Booked, like 3a here**, and **Your pick**.
  * On screens 1024 px or wider, the key sits on the same line as the dates, at the far right. In a week with two months, such as "30 December to 6 January", there is not always room. Then the key sits on its own row under the dates. The mock-up has no such week.
  * On narrower screens, it sits on its own row under the dates.
  * On phones, its four pairs are in two rows, the same shape as the cells.
* **Day view:** **Free**, **Booked**, **Your pick** and **Past**, beside the date. On narrow screens it moves under the date.

## 6. Picking hours

There are two ways to pick, and they can be mixed.

### In the grid

* **With a mouse:** press and drag over hours to pick several at once. Dragging from a picked hour unpicks.
* **With a finger:** tap each hour. Tapping does not drag, so the page still scrolls. An hour that a tap unpicks keeps no blue edge. In day view, the space beside an "a" takes taps too, so each half has the same room. The mock-up does neither.
* **With the keyboard:** Enter or Space picks an hour, and unpicks it.
* In day view you pick the exact half-target.
* In week view the app picks the half-target for you, in this order:
  1. The half-target you picked for the hour before or after, so a run stays on one target.
  2. **Your target**.
  3. The half-target that is free for the most time around that hour: the 2 hours before it and the 2 hours after it. When several are equal, the first in the order 1a to 4b.
* In week view, picked hours in a row stay on one half-target where they can. Not in the mock-up.
  * When the new hour cannot go on the half-target of the others, the app looks for one that is free for all of them, and moves them there. It takes **Your target** when that is free for all of them, else the first in the order 1a to 4b. For example, **Your target** is 2b, and 2b is booked at 19:00. Picking 17:00, 18:00 and 19:00 gives 1a for all three.
  * When none is free for all of them, the hours that are picked already stay where they are.
  * A half-target that you picked in day view never moves.

### With "Add hours by day and time" (week view)

1. Press one or more day buttons.
2. Choose **From** and **to**. They start at 17:00 and 20:00. **to** is always later than **From**.
3. Press **Add these hours**.

* The app keeps one half-target for the whole time where it can: **Your target** first, else the one that is free for most of the time.
* Hours that are full or have passed are left out, and the message names them.
* The message says what happened, for example: "Added 2 hours. Sat 26: on 1a, as 2b is booked."
* Adding the same days and times again adds nothing.
* The day buttons clear after each add.
* After an add, the keyboard goes to the message, because the button is off. If the Book bar hides part of the message, the page moves until all of it shows. The mock-up does neither. For a screen reader, the card's title is at the same level as the dates over the week.

### Your picks in the Book bar

* Hours next to each other on the same half-target join into one gold chip, for example "Tue 22, 2a, 17:00 to 20:00".
* The **×** on a chip removes that run. **Clear**, at the right of the chips, removes every pick. It shows only when something is picked.
* For the keyboard and a screen reader, four things differ from the mock-up. The ring on the **×** is dark and inside the chip, so that the row does not cut it off. After a **×** or **Clear**, the keyboard goes to the next chip, or to the message in the bar. The **×** also says the time, for example "Remove Tuesday 22 December, target 2a, 17:00 to 20:00". The row of chips is called "Your picks".
* With nothing picked, the bar says "Pick the hours you want." and the **Book** button is grey and does nothing.
* The button counts the hours, for example **Book 6 hours**.

### The club's 3-hour limit

* If you pick more than 3 hours in one unbroken stretch of a day, counting the hours on every target, the bar shows: "Tuesday 22 December has more than 3 hours at a time, counting all targets. The club asks for 3-hour blocks. You can still book."
* The same hour on two targets counts as 2 hours. So 3a and 3b, both 11:00 to 14:00, show the warning.
* The mock-up and its pictures show an earlier rule and text: only more than 3 hours in a row.
* This is a warning only. Booking still works.

## 7. Booking

1. Press **Book**, or press Enter in First name, Last name or Email. With nothing picked, Enter does nothing, as the button is off. In the mock-up Enter never books.
2. The app checks your details.
   * If a field is empty, or the email does not look like an email, that field gets a red edge and the cursor moves to it.
   * The bar shows, for example: "Add your first name and email address at the top, then press Book again."
   * Nothing is booked. The message names only what is still wrong, and clears as soon as the details are complete. The mock-up keeps its first words until then.
3. A pop-up opens with the title "Booking 6 hours" and one row for each hour, for example "Tue 22 Dec, 2a, 17:00".
   * Each row shows **Waiting**, then **Booking…**, then its result: **Booked** (green), **Taken** or **Not booked** (red edge), or **Check email** (amber edge).
   * The note says: "Keep this page open. Each hour takes a few seconds."
   * The pop-up cannot be closed while it books.
   * The keyboard can move to the list and scroll it. In the mock-up it cannot.
4. When it ends, the list shows the first hour that is not booked, or its top when every hour is booked. The title and **Done** stay in view. Not in the mock-up.

| Result | Title | Note |
| --- | --- | --- |
| Every hour booked | A green tick and "You’re booked" | "Booked for Robin Sample. Picktime sends an email for each hour. To cancel, use that email." |
| Some hours booked | "5 of 6 hours booked" | One line for each kind of result, from the table below |
| No hour booked | "Nothing was booked" | The same |
| No hour booked, and one or more had no answer | "Check your email" | The same |

| Result of an hour | Line |
| --- | --- |
| **Taken** | "Taken: someone else booked it first. Pick another hour if you need one." |
| **Not booked** | "Not booked: Picktime refused it. Try again later, or book it on Picktime." |
| **Not booked**, because of the fair use limit | "Not booked: that is a lot of hours in a short time. Wait 10 minutes, then try again." Not in the mock-up. |
| **Not booked**, because the hour has started | "Not booked: that hour has already started." Not in the mock-up. |
| **Check email** | "Check email: we got no answer, so it may be booked. Look for Picktime’s email before you try again." |

5. Press **Done**. The page refreshes: your picks clear, and the hours you booked show as booked.
   * After **Done**, the keyboard goes to the message in the bar. Not in the mock-up.

The message about picks that have gone comes before the message about your details and the 3-hour warning. It stays until the picks change or **Book** is pressed. Not in the mock-up.

### While it loads, and when Picktime does not answer

| Case | What the page shows |
| --- | --- |
| Loading | The days and hours, with plain cells that pulse. The bar says "Loading this week’s bookings…". You can fill in your details, but not pick. An hour that has passed looks past, and a screen reader says "past". The mock-up says "loading". In day view a screen reader also says the half-target, which the mock-up leaves out. |
| Picktime does not answer | In place of the grid: "Picktime isn’t answering", with **Try again** and **Open Picktime**. The bar says "Booking isn’t possible right now." |
| One day did not load | A line over the grid, "Wed 23 didn’t load, so you can’t pick those hours yet.", with **Try again**. That day shows "?" in each hour. The other days work. In day view, that day shows "Wed 23 didn’t load". |
| You come back to the page, and a pick has been taken | The pick is removed, and the bar says "Tue 22, 2a, 18:00 has just been booked, so it is no longer in your picks." For several: "2 hours have just been booked, so they are no longer in your picks: Tue 22, 2a, 18:00 and Thu 24, 1b, 17:00." Hours in a row on one half-target join, as in the chips: "Tue 22, 2a, 17:00 to 20:00". Not in the mock-up. |
| You come back to the page, and a picked hour has started | The pick is removed, and the bar says "Tue 22, 2a, 18:00 has started, so it is no longer in your picks." For several: "2 hours have started, so they are no longer in your picks: Tue 22, 2a, 17:00 to 19:00." When other picks have been taken, that sentence comes first. Not in the mock-up. |
| A later read fails while the week is on screen | The week stays. A line over the grid says "Couldn’t get the latest bookings. These are from 17:05.", with **Try again**. Not in the mock-up. |

### Your saved details

* On a first visit the fields are empty, and **Your target** is on 1a.
* After a booking, a line under the grid says "Your details are saved on this device only." with **Forget me**. That clears the four fields, and the line goes away.

## 8. The look

### Colour

The main colour is **Cobalt**, `#2343d6`. It is used for:

* the top band behind the name and your details,
* the **Book** and **Done** buttons, filled,
* the **Add these hours** button, as an outline (`#a3b2ff` in dark mode, so it can be read),
* the chosen day buttons, filled,
* the ring when you point at a free hour, and the focus ring. On the band the focus ring is white, so that it shows. Round an hour it shows whole, where the mock-up covers part of it,
* the chosen **Day** or **Week** is white on the band, with dark text,
* a light tint on the page background (7%), the fields and the grid cells.

The form and the grid sit on white cards with a soft shadow, on the tinted page.

These colours mean the same thing everywhere, whatever the main colour:

| Meaning | Light | Dark |
| --- | --- | --- |
| Booked | Red `#dc2f3d` | Red `#e5484d` |
| Your pick | Gold `#ffd23f`, dark text | The same |
| Free bar | Grey `#c9d0d8` | Grey `#454c55` |
| "Full" cell | Red `#dc2f3d`, white text | Red `#cf3339`, white text |
| Booked, in the pop-up | Green `#146c37` | Green `#5fd08f` |
| Check email | Amber `#855000` | Amber `#f2b84b` |
| Error | Red `#c2202f` | Pink `#ff8f99` |

### Light and dark

* The page follows the device's light or dark setting.
* In dark mode the band is a deep cobalt, the cards are near-black, and the buttons stay cobalt with white text.

### Type

* **Outfit** for the app name, headings, dates, chips and the pop-up rows.
* **Inter** for all other text.
* No text is smaller than 13 px, and all text has a contrast of at least 4.5 to 1.

### Shapes

* No borders around cards, fields or cells. They are filled shapes with rounded corners.
* Cards: 18 px corners. On phones the grid card has 14 px corners, to give the grid more room. Fields and buttons: 10 to 12 px. Cells: 7 px. Chips: fully round ends. Pop-up: 20 px.
* The Book bar is slightly see-through, with a blur and a soft shadow above it.

### The logo

A target roundel from the outside in: white, black, blue `#1c9ad6`, red `#d62839`, gold `#ffd400`.

The icon in the browser tab is the same roundel, without its outline, on a cobalt square with rounded corners. It is `src/web/public/favicon.svg`.

### Sizes for fingers

* On phones, fields and buttons are at least 44 px high. On screens 1024 px or wider, the fields are 42 px high.
* The **Day** and **Week** buttons are 38 px high, inside a 46 px switch.
* The **Book** button is 50 px high.
* On a 375 px phone the smallest week cell is 35 by 38 px, and each target bar is at least 5 px wide.

## 9. Screen widths

The mock-up was checked at 360, 375, 600, 840, 1024, 1280 and 1600 px, in light and dark. It had no overlaps, no text outside its box, no wrapped buttons and no sideways scroll.

| Width | Changes |
| --- | --- |
| Under 600 px (phones) | Your details in two rows. **Add these hours** is full width. A smaller logo and name. The grid card is wider, with less padding. The pairs of bars are in two rows. |
| Under 840 px | Day buttons show the day name over the date. The day view shows a red square instead of the word **Booked** over the count column. |
| 600 px and over | The Book button sits beside the chips. |
| 840 px and over | Day buttons show the name and date on one line. The day view shows the word **Booked** over the count column. |
| 1024 px and over | Your details on one line. The week key beside the dates, when there is room. |
| 1100 px and over | The "Add hours" card on one row. In the mock-up this starts at 1024 px, where a day such as "Wed 30" does not fit in its button. |

## 10. Pictures

All pictures use the owner's example week, unless the name says otherwise.

| Picture | Shows |
| --- | --- |
| `pictures/week-desktop.png` | Week view on a desktop, with the example picked |
| `pictures/week-desktop-dark.png` | The same, in dark mode |
| `pictures/week-phone-whole-page.png` | Week view on a phone, the whole page |
| `pictures/week-phone-dark.png` | Week view on a phone in dark mode, at the evening hours |
| `pictures/week-nothing-picked-desktop.png` | Week view before anything is picked |
| `pictures/day-desktop.png` | Day view of Tuesday 22, with the picked hours in gold |
| `pictures/day-desktop-dark.png` | The same, in dark mode |
| `pictures/day-phone-whole-page.png` | Day view on a phone, the whole page |
| `pictures/first-visit-desktop.png`, `first-visit-phone.png` | A first visit: empty details. The page starts on 1a, not on **Any** |
| `pictures/loading-desktop.png`, `loading-phone.png` | While the bookings load |
| `pictures/picktime-down-desktop.png`, `picktime-down-phone.png` | Picktime does not answer |
| `pictures/one-day-missing-desktop.png`, `one-day-missing-phone.png` | Wednesday did not load |
| `pictures/mixed-results-desktop.png`, `mixed-results-phone.png` | The pop-up with every kind of result |
| `pictures/over-3-hours-desktop.png`, `over-3-hours-phone.png` | The warning for more than 3 hours in a row |
| `pictures/missing-details-desktop.png` | Book pressed with no first name and no email |
| `pictures/missing-details-phone.png` | The same, on a phone |
| `pictures/booking-in-progress-desktop.png` | The pop-up while it books |
| `pictures/booked-desktop.png` | The pop-up when every hour is booked |
| `pictures/booked-phone.png` | The same, on a phone |
| `pictures/one-hour-taken-desktop.png` | The pop-up when one hour was taken first |
| `pictures/after-booking-desktop.png` | The page after **Done**, with the new bookings in red |

## 11. Choices made, and why

Each row is one decision, in the order it was made.

| # | Decision | Options shown | Chosen | Why |
| --- | --- | --- | --- | --- |
| 1 | Layout | Board, Lanes, Times first, Board + Times | Board + Times | The owner preferred it "by far". It was then made cleaner, with the details at the top and one Book press. |
| 2 | Week view | Numbers, Target bars, Days and times | Days and times, with target bars in the grid | Lets you book a week's worth at once, as in the owner's example. |
| 3 | What an hour shows | Target bars, How busy, Your target | Target bars | They show "exactly what target's free, exactly what isn't". The owner turned down How busy because "percentages don't really tell you anything useful", and Your target because it does not help a quick decision. |
| 4 | The key | Key on its own row, key beside the date | Beside the date, at the far right, on wide screens | The owner asked for a key to explain the pairs, then said the first one was too tight, and asked for it in line with the date. |
| 5 | The look | A cleaner restyle with Target blue, Ink or Teal | The cleaner layout, none of the colours | The first version "feels a little bit basic". The owner liked the cleaner layout, but not those colours. |
| 6 | Colour | Cobalt, Violet, Sky, Pine | Cobalt | The owner wanted more colour, in a modern, clean way. |
| 7 | Name | Nock Nock, Pick a Target, Bookseye, Gold Rush | Pick a Target | A play on words: you pick a target, and you pick a time. |
| 8 | Target bars on phones | One row of eight bars, two rows of two pairs | Two rows | In one row, each bar was about 1 px wide on a phone, so nobody could see which target was free. In two rows, each bar is at least 5 px wide. |
| 9 | The missing screens: first visit, loading, Picktime is down, one day missing, mixed results, and the 3-hour warning | One version of each | Approved as shown | The first design covered only the hours that go well, or are taken. |

The cleaner restyle in row 5 made these changes, which stay:

* Fewer frames: no grey band, no boxed buttons, no bordered cells.
* Two fonts instead of one.
* A light Book bar instead of a heavy black line.
* The app name in the top band instead of "Indoor targets".
