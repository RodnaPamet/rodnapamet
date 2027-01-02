# When somebody's life or safety is in danger

For our team. This is for what may be a crime against the life or the safety of a person: violence against a child,
a picture of such violence, a threat to kill, a plan to do harm, somebody held against their will. The law obliges us to
tell the police what we know, promptly (Digital Services Act, Art. 18). Everything else goes the usual way:
[reports.md](reports.md). Why it works this way is in [ADR 0062](../adr/0062-sealed-for-the-police.md).

**One person answers for this.** Ivaylo names them before the archive opens, and somebody who stands in for them. Their
names and numbers are not in this public repository: they hang where our team sees them, and stand in the private files
of the project. Until somebody is named, the archive does not open to the public.

## 1. If somebody is in danger now, call 112 first

Everything else can wait for five minutes.

## 2. Seal it

On the page "Какво чака преглед" open "Запечатай нещо за полицията", or the same at the end of an opened review.

- It is gone at once for everybody: for visitors, for whoever brought it, and for us. Nobody can bring it back.
- The originals, and all that we know of the item and of who brought it, are kept for a year. The site itself cannot
  read them again.
- Write what you saw in two or three sentences. Do not describe more than the police need in order to understand why
  you are calling.
- **Do not save it, do not take a picture of it, do not send it to anybody**, also not to another one of us, and do not
  open it a second time to be sure. Having pictures of the
  sexual abuse of children is a crime in itself (НК, чл. 159). If you are not
  sure, seal it.
- Do not write to whoever brought it. They get no letter from us, and a question could warn them.

If what you have seen stands in a report and not in an item, do not answer the report. Go on with the next step.

## 3. Tell the person who answers for this

Call them. A letter to our shared mailbox goes out by itself, with the number of the item and nothing else. If you cannot
reach either of the two within an hour, do step 4 yourself.

## 4. Tell the police, on the same day

- In Bulgaria: the directorate for cybercrime of ГДБОП, through [cybercrime.bg](https://www.cybercrime.bg/). For
  pictures of children there is also the hotline of the centre for a safe internet, [safenet.bg](https://www.safenet.bg/).
- If the person seems to be in another country, say so. If nobody can tell in which, our own police are right, and they
  can ask Europol.

Say what you saw and where, the number of the item, when it was brought, and that we keep the original. Do not attach it.
They say how they want to get it.

Write down in the private files: the number of the item, when it was sealed, when and whom we told, and their number for the
case. Nothing about what was to be seen.

## 5. Give them the evidence

Only when they ask for it in writing, and only to them. Whoever looks after the server does this, with the key of the
owner of the database, which no running program has:

```
OWNER_DATABASE_URL=… pnpm worker sealed <number of the item> <new folder>
```

It writes the originals and `record.json` into the folder and prints nothing of what is in them. **Nobody opens the
files.** The folder lies on an encrypted disk, goes to the police in the way that they say, and is then deleted. What the
server knows of network addresses is with Google for 30 days, so tell the police of that limit at once.

If they need more than a year, they say so in writing. Whoever looks after the server then moves the last day:
`UPDATE item_seal SET keep_until = '…' WHERE item_id = '…'`, as the owner of the database.

## 6. Afterwards

- The account of whoever brought it: an admin suspends it only once the police agree.
- Talk to the one of us who has seen it. Offer them help, and do not ask them to look at anything for some days.
- If it was a mistake, the item stays gone. Say to whoever brought it that we removed it by mistake and ask them to
  bring it again. The seal ends when a year is over.
