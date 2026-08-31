# Morrow, in plain English

No technical background needed. This explains what Morrow is, what it does, and why it
might be useful.

**A note on scope:** this document describes the whole product as it exists today,
including a few pieces (signing in, cloud groundwork) that were built ahead of what the
Week 8 school assignment actually required. If you're evaluating strictly against that
assignment, the parts that matter are the document-reading and action-extraction features
below — the sign-in pieces are early groundwork for a later version, not something the
assignment asked for.

---

## The problem

Think about the documents that arrive in your life. An electricity bill. A job offer. A
notice that your internet subscription is about to renew. An invoice you sent that has
not been paid.

Each one contains something you have to *do*. Pay by a date. Reply within 48 hours.
Cancel before Thursday or be charged. Sign before the offer expires.

The trouble is that the important part is almost never at the top. It is one sentence
somewhere in the middle, surrounded by account numbers and boilerplate.

So one of three things happens. You read the whole document carefully, which takes time
you do not have. You skim it and hope. Or you file it away meaning to come back, and
then you do not.

The consequences are ordinary and annoying: a late fee, a disconnection, a subscription
you meant to cancel, a contract clause you did not notice until it mattered.

## What Morrow does

You give Morrow a document — paste the text or upload a file. Morrow reads it and tells
you what you need to do about it.

Not a summary of what the document says. The actual actions:

> **Pay electricity bill**
> NGN 38,400
> Due yesterday

> **Accept or decline the Northbridge offer**
> Due tomorrow

Each one lands in a single list, sorted by how soon it needs you. Overdue things first,
then today, then tomorrow, then the rest of the week.

When you have dealt with something, you mark it complete. If it is not relevant yet, you
snooze it and it comes back later.

## How it works

Morrow uses AI — the same kind of technology behind ChatGPT — to read your document and
pull out the obligations.

But it is used in a specific, bounded way. The AI reads the document and proposes a list
of things you might need to do. Morrow then checks that list before showing you anything.

Three checks matter:

**1. Everything must be in the right shape.** If the AI returns something Morrow cannot
make sense of — a date that is not really a date, a category that does not exist — Morrow
rejects it and asks the AI to try again. It does not guess. A deadline that is wrong is
more dangerous than a deadline that is missing, because you would trust it.

**2. Every claim needs a quote.** For each action, the AI must supply the exact sentence
from your document that justifies it. Morrow then *searches your document for that
sentence*. If it is not there, the quote is thrown away and you see "Evidence
unavailable" instead.

This matters more than it might sound. AI systems can produce confident, invented
answers — including invented quotes. Checking the quote against the real document means
the AI cannot manufacture its own proof.

**3. Morrow, not the AI, decides what is urgent.** The AI extracts the date. Morrow's own
code works out whether that date is overdue, today, or next week. That calculation is
ordinary arithmetic, not a judgement call, so there is no reason to let the AI make it.

You can always click "Why Morrow flagged this" on any action to see the quote it came
from. If Morrow got something wrong, you will see immediately, because the evidence is
right there.

## Asking questions

There is a chat, called Ask Morrow. You can ask things like:

- What needs my attention today?
- What payments do I have outstanding?
- What did Morrow find in my latest document?

It answers from *your* documents, not from general knowledge. Before answering it picks
out the relevant part of your workspace and works from that. The answer appears word by
word as it is generated, and you can stop it at any point — whatever it had written is
kept, not thrown away.

One thing it deliberately cannot do: change anything. It cannot mark an action complete,
snooze it, or create a reminder. It can only read. This is enforced by how the software is
built, not just by asking the AI nicely — so it can never tell you it has done something
it has not.

## Where your information lives

In your browser, on your device. There is no account and no sign-up.

When you ask Morrow to analyze a document, that text is sent to the AI service to be
processed, and the answer comes back. Morrow's own server keeps no copy of it.

The practical consequence: your workspace does not follow you to another device, and
clearing your browser data deletes it. You can export everything as a file from Settings.

## What it does not do

Being clear about this is part of the point.

- It does not read scanned documents or photos. If a PDF is a picture of a page rather
  than text, Morrow cannot read it, and it will tell you so.
- It cannot pay anything, send anything, or act on your behalf. It tells you what needs
  doing. You do it.
- It is not legal or financial advice. It is a careful reader, and careful readers are
  sometimes wrong. That is exactly why every action shows you the sentence it came from.
- It does not sync between your phone and your laptop.

## Why it might be useful

The honest version: Morrow is worth using if you regularly receive documents that
obligate you to something, and you do not have a reliable system for catching that.

If that is you, the loop is:

> Something arrives → Morrow reads it → Morrow tells you what matters → you act →
> Morrow remembers → something else arrives.

The value is not that Morrow is clever. It is that the thing you would have missed is now
in a list in front of you, with the sentence that put it there.
