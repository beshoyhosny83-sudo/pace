# Pace

An exam time trainer. You give it the questions and their marks; it turns them into a minute budget, then keeps you honest while you write.

Most revision tools ask what you know. Pace asks a different question: where did the minutes go.

## Run it

No build step, no dependencies, no server.

```bash
git clone <this repo>
cd pace
open index.html        # macOS
# or: xdg-open index.html   (Linux)
```

Or serve it if you prefer a real origin:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## How it works

1. **Budget.** Enter the exam and its total minutes, then each question with its marks. Pace splits the time by marks, not evenly, because a 30-mark essay is not worth the same as a 10-mark definition. The split is exact: the seconds always add up to the total, with the rounding remainder given to the questions that lost the most in rounding.
2. **Write.** One question at a time, with a countdown for that question and a bar for the whole paper. When a question's budget runs out the clock turns red and starts counting up, so you can see the debt as you create it.
3. **Read the report.** Every question gets planned, actual and drift. The biggest overrun is called out by name, because that is the question to fix next time, not the paper as a whole.

Everything stays in the browser. No account, no server, no analytics. The setup is kept in `localStorage` so the next session starts from the last exam.

Keyboard: `Space` moves to the next question, `P` pauses.

## Decisions

- **Marks, not question count.** Splitting time evenly is the most common way to lose a paper: the short questions get fat and the essay gets thin. Weighting by marks is the whole point of the tool.
- **Exact allocation.** Rounding to the nearest minute leaves stray seconds and makes the total lie. Pace floors each share and hands the remainder out by largest fractional part, so the budgets sum to the paper exactly.
- **The overtime counts up, it does not just stop.** A clock that freezes at zero hides the damage. Counting up makes the debt visible in the moment.
- **One screen per phase.** Setup, write, report. Nothing else on screen while the clock runs, because the tool is competing with the exam for attention.
- **Vanilla JavaScript, no framework.** Three files and no build step means it opens from a file, works offline, and will still run in five years.
- **Drift is the metric.** Not "time used" but "time used minus time planned", per question. That is the number that changes behaviour.

## AI use

Built with an AI assistant (Claude) writing code at the author's direction: the concept, the allocation rule, the report and the interface decisions were specified and reviewed by the author, and the code was drafted with the assistant and then tested in a browser. No generated code was taken without being read.

## Licence

MIT.
