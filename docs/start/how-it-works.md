---
title: How it works
description: What the server sends for a modal, how a link and an address open it differently, and what server rendering covers.
---

# How it works

A modal is a page of your app, delivered with another page. This page explains
what travels between the server and the browser, which helps when something
does not open or close as you expect.

## One prop on a normal page

`inertia.modal()` does not replace Inertia's answer. It adds a `modal` prop to
the page behind it, with the component to show, its props and where to go on
close. `<ModalRoot />` reads that prop and draws the modal over the page.

## From a link

`<ModalLink>` asks for the modal alone. The page on screen is not swapped, so it
keeps what was typed and where it was scrolled. The browser keeps the address
of the page, so a reload shows it without the modal.

Closing makes no request and leaves the page as it was. The exception is a link with
[`history`](../modals/links.md#close-with-the-back-button), which restores the page.

## At its own address

When someone opens the modal's address (typed, shared or reloaded there), the
server also runs the handler of the page behind it, in the same request. Both
arrive together and the address stays the modal's. Closing visits the page
behind.

Only that route's **handler** runs, not its middleware. Protect the modal's
route as you protect the page behind it, and make sure that what the handler
expects in the `HttpContext` is also set on the modal's route.

A plain Inertia `<Link>` or `router.visit()` to the modal's address arrives in
the same way, and closing goes back to the page the visit came from.

## Validation errors

They use Inertia's own `errors`. A refused form comes back to the page it was
sent from, and the modal that is open stays, with what was typed. See
[Forms](../modals/forms.md).

## Server-side rendering

The client is safe to render on the server. If your app has an SSR entry
(`inertia/ssr.tsx` or `inertia/ssr.ts`), set the client up there too, with
the same `<ModalRoot />`, and `<ModalStackProvider>` in React or `.use(modal, …)` in Vue,
but without the stylesheet.
Without it, a page with a `<ModalLink>` fails to render.

For a modal opened at its own address, the HTML has the page behind it, and the modal
appears once the JavaScript starts. The modal's content is therefore not in the HTML that
a search engine or a link preview reads.
