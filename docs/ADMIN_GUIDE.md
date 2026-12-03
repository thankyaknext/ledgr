# Admin guide

For the owner or admin setting up ShopLedger for a shop.

## 1. First day
1. **Add your site** (Admin → Sites & geofence → Add site). Stand in the shop and tap **Use my current location**, or drag the pin onto the building. Choose a circle or a square and size it to cover the building and lot. A square's size is the distance from the pin to each side. Add each building as its own site, for example the lathe bay and the milling bay.
2. **Add machines** (Admin → Machines) in the right department. They appear in the log forms.
3. **Add lathe tools** (Admin → Tools): station, insert, edges per insert and expected life per edge.
4. **Invite people** (Admin → Users → Add person): choose a role and departments.
   - *Email invitation* sends a link to set a password.
   - *Temporary password* is for people without email access. Hand it over in person.
5. **Create work orders and parts** (Work orders → New work order → Add part). List the part's operations (e.g. `OP1, OP2`) to get a counter per operation. Supervisors can do this too.
6. For Turning, set up **inspection plans** per part number (Turning → Inspection → Inspection plans).

## 2. Roles
| Role | Can |
|---|---|
| Operator | Clock in/out; log and edit their own production; view orders and parts; request time corrections |
| Supervisor | All of the above, plus edit anyone's logs in their departments, review flagged time, correct time, approve first runs, acknowledge out-of-tolerance results, manage work orders and inspection plans |
| Admin | Everything, plus users, sites, machines, tools and settings |
| Owner | Everything, plus renaming the organization and granting the owner role |

Turning a person's **Active** switch off removes access at once, even if they are signed in.

## 3. Time clock
- Workers tap Clock in. Their phone shares its location once, and the server decides.
- **Who's in** shows everyone on the clock now.
- **Time review** lists flagged entries (with the evidence and a map link) and correction requests. "Looks fine" clears a flag. "Correct" edits times with a required reason. The originals are kept in the history.
- **Export:** Time review → Export timesheets, or My timesheet → CSV.
- **Computers and weak GPS:** shop desktops have no GPS, and phones inside the building can be imprecise. From a device on the shop Wi-Fi, open Settings → Clock-in verification and tap **Trust this connection**. After that, punches made on the shop network are accepted even when GPS is weak. If the internet provider changes the shop's address, tap it again; the page shows whether the current connection is trusted.
- **Stronger checks:** Settings → *Require the rotating entrance code*. Then open **Open entrance screen** on a tablet at the door (signed in as a supervisor). Workers type the 6-digit code or scan the QR code.
- Read *What this prevents / cannot fully prevent* in Settings. It sets honest expectations about fake-GPS apps.

## 4. Daily lathe checklist
- Before running a lathe, the operator opens **Turning → Daily checklist**, answers each check (spindle oil, hydraulic oil, coolant, way lube, conveyor, slides, lights) as OK, topped up/fixed, or problem, confirms they checked it themselves, and signs off. A problem needs a note.
- **Pieces can't be logged on a lathe until today's checklist is signed.** The pieces screen shows a "Do the checklist" button if it's missing.
- **A reported problem blocks the lathe.** The lathe shows as *Blocked* until a supervisor opens the checklist, taps **Clear to run** and writes what was done. Their name, the time and the note are recorded.
- Signed checklists can't be edited or deleted. The **daily sheet** on the same page shows every lathe for any day, like the paper sheet. Supervisors see "Daily lathe checks: X of Y done" on the dashboard, in red when a lathe is blocked by a reported problem.
- To change the list of checks, edit `features/turning/checklist.ts` (each signed record keeps the labels it was signed with).

### Lathe board
**Turning → Lathes** shows every lathe as a tile:
- **The circle:** filled green when today's checklist is signed, dashed when it isn't (tap it to do the checklist), red when a reported problem is blocking the lathe.
- **The status dropdown:** **Available**, **Crashed** or **Down for maintenance**. Anyone in Turning can mark a lathe Crashed or Down (a note is required). Only a supervisor can set it back to Available. Crashed and down lathes can't have pieces logged, and every change records who, when and the note.
- Add, rename or retire lathes under Admin → Machines (department Turning).

## 5. Edits and history
Production, time, setup and inspection changes are never silent. Edits need a reason, deletes are soft, and supervisors can open **History** on any log row to see who changed what, when, and the old and new values.

## 6. Settings worth knowing
- **Fence mode:** strict (default) or lenient.
- **Max GPS accuracy:** 100 m by default. Sites can override it.
- **Open-entry limit:** 16 h before a forgotten clock-out is flagged.
- **Inspection warn band:** 0.10 = amber within 10% of the tolerance band from a limit.
- **Departments:** turn off modules you don't use.
