# Kitchen app requirements

A web app hosted on GitHub Pages and opened from an icon on my phone's home screen. All data is stored in the browser only. No accounts and no server.

## Rules for every feature
- **No empty names.** A recipe title or an item name can't be empty or only spaces.
- **No duplicates.** No two recipes share a title, and no list holds two items with the same name. "rice" and "Rice" count as the same.
- **Every delete asks first**, such as "Delete Pancakes?". Cancel keeps it.

## 1. Recipes (add, edit, delete)
A recipe has a **title** (required) and optional **ingredients, steps and servings**.
- **Should work:** Add "Pancakes" with only a title. Edit it to add steps. Delete it and confirm. Each change still holds after reopening the app.
- **Wrong input:** Save a recipe with an empty title. The app refuses and says a title is needed.
- **Wrong input:** Servings of "lots", "0" or "-3" are refused with "Servings must be a number above 0." Empty is fine.

## 2. Pantry list
Each item has a **name** (required) and an optional **quantity**, such as "2 kg".
- **Should work:** Add "Rice, 2 kg". Edit it to "Rice, 1 kg". Add "Salt" with no quantity, then delete it.
- **Wrong input:** Add "rice" while "Rice" is listed. No second Rice; the app offers to update its quantity.

## 3. Shopping list
Items work like the pantry. Each item has a **Bought** button that moves it to the pantry.
- **Should work:** Add "Milk, 1 L" and tap Bought. Milk leaves the shopping list and the pantry shows "Milk, 1 L".
- **Wrong input:** Tap Bought on "milk, 1 L" while the pantry has "Milk, 2 L". The app asks before changing it to 1 L. Cancel changes nothing.

## 4. Search
One box searches recipe titles and pantry and shopping item names, ignoring capital letters.
- **Should work:** Search "RICE". It finds the recipe "Fried Rice" and the pantry item "Rice".
- **Wrong input:** A search with no match, or an empty box, shows "No results found".

## 5. Copy list
A **Copy list** button copies the shopping list as text: "Shopping list", then one line per item, such as "- Milk, 1 L" or "- Salt".
- **Should work:** With Milk and Salt listed, tap Copy list. The app says "Copied", and pasting gives that text.
- **Wrong input:** Copy an empty list. Nothing is copied, and the app says the list is empty.

## 6. Works offline
After one visit online, everything works with no connection, and data stays after closing the app.
- **Should work:** In airplane mode, open the app from the home screen and add a recipe. Reopen it, still offline, and the recipe is there.
- **Wrong input:** Open the app offline after a new version is published. The old version keeps working with no data lost.

## 7. AI assistant
I tell the assistant what I cooked, and Gemini works out what to take out of the pantry. Gemini reads the recipe and asks when something is missing, such as how many servings. **The app does all the math.** Every change shows on an approval screen, and nothing is saved until I tap Approve. The Gemini key and model (gemini-3.5-flash-lite unless I change it) are set in **Settings** and kept in this browser only, never in a file.
- **Should work:** "Pancakes" serves 4 with "4 eggs, 200 g flour", and the pantry has "Eggs, 6" and "Flour, 1 kg". I say "I made pancakes for 2". The approval screen shows "Eggs: 6 → 4" and "Flour: 1 kg → 900 g", and the pantry changes only after I tap Approve.
- **Wrong input:** With no key in Settings, the assistant says to add one, and nothing changes.

## 8. Scan pantry from a photo
A **Scan pantry** button on the Pantry tab takes or picks a photo of a shelf or fridge. The photo is made smaller before it goes to Gemini, and it's never saved. Gemini lists each food it sees with a name and an amount, marked as estimates. Every item shows on an approval screen, where I can untick it or fix its name and quantity. Nothing changes until I tap Approve. An item already in the pantry gets the scanned quantity.
- **Should work:** With "Rice, 2 kg" in the pantry, a photo of milk and rice shows "Milk ≈ 1 L (new)" and "Rice ≈ 1 kg (in the pantry: 2 kg)". After Approve, the pantry shows "Rice, 1 kg" and "Milk, 1 L".
- **Wrong input:** A photo with no food in it says so, and nothing changes.

## Not doing
- Accounts, sharing, syncing, payments

## Later
- Backup to a file and restore it
- Look up food in Open Food Facts
- Search recipe ingredients too
- Fill the shopping list from what's running low
- Dark mode

## Bugs
